import { Activity, courseText, generateActivity, type ActivityRequest } from "./activity.js";
import { PracticeConflict, type PracticeStore } from "./db/practice-store.js";
import type { FsrsState } from "./learner/types.js";
import type { LlmClient } from "./llm/llm.js";
import type { Item } from "./map/types.js";
import { reviewFsrs } from "./model/fsrs.js";
import { startingAbility, updateAbility } from "./model/irt.js";
import type { QuestionSpec } from "./queue/types.js";
import type { Tunables } from "./tunables/tunables.js";

type Sourced = Item & { sourceQuote: string };
type History = ReturnType<PracticeStore["history"]>;
type Pending = NonNullable<ReturnType<PracticeStore["pending"]>>;
export type LessonContext = { kind: Activity["kind"]; itemId: string };

function saved(raw: string) {
  return Activity.parse(JSON.parse(raw));
}

// Keep provider input small. Include the preferred item, the previous topic and
// an alternative so "more like that" and "move on" are both meaningful.
function candidates(
  items: Sourced[],
  history: History,
  tunables: Tunables,
  instruction: string,
  lesson?: LessonContext,
) {
  const prior = startingAbility(tunables);
  const state = new Map(
    items.map((item) => [
      item.id,
      {
        item,
        visits: 0,
        ability: prior,
        lastScore: undefined as number | undefined,
        card: undefined as FsrsState | undefined,
        recall: undefined as Extract<Activity, { kind: "memory" }> | undefined,
      },
    ]),
  );
  // Rebuild the entire trailing run. Deferring just the most recent card
  // lets two overdue partial recalls alternate forever, even across restarts.
  const deferred = new Set<string>();
  for (const row of history) {
    const current = state.get(row.itemId);
    if (!current) throw new PracticeConflict();
    current.ability = updateAbility(current.ability, row.question, row.score, tunables);
    current.visits++;
    current.lastScore = row.score;
    // Replay only explicitly tagged recall. No rating for a partial answer,
    // a choice, a request to change topic, or reading a worked solution.
    const activity = row.activity ? saved(row.activity) : undefined;
    if (activity?.kind === "memory" && row.score > 0 && row.score < 1) {
      deferred.add(row.itemId);
      continue;
    }
    deferred.clear();
    if (activity?.kind === "memory") {
      current.recall = activity;
      current.card = reviewFsrs(
        current.card,
        row.score === 1 ? "good" : "again",
        new Date(row.reviewedAt),
        tunables,
      );
    }
  }
  const last = history.at(-1);
  const lastKind = last?.activity ? saved(last.activity).kind : "worded";
  const now = Date.now();
  function memory({ item, card }: { item: Sourced; card: FsrsState | undefined }) {
    if (deferred.has(item.id)) return "waiting";
    if (!card) return "untagged";
    return Date.parse(card.due) <= now ? "due" : "waiting";
  }
  // Validate the full historical set above. Only provider-eligible material
  // can participate in any position of the shortlist, including redirects.
  const ordered = [...state.values()]
    .filter(
      ({ item }) =>
        courseText.safeParse(item.label).success && courseText.safeParse(item.sourceQuote).success,
    )
    .sort(
      (a, b) =>
        Number(memory(b) === "due") - Number(memory(a) === "due") ||
        a.visits - b.visits ||
        a.ability.mean - b.ability.mean,
    );
  if (!ordered.length) return undefined;
  const priorId = lesson?.itemId ?? last?.itemId;
  const previous = ordered.find(({ item }) => item.id === priorId);
  const first = ordered[0]!;
  const current = previous ?? first;
  const alternative =
    ordered.find(({ item }) => item.topicId !== current.item.topicId) ??
    ordered.find((entry) => entry !== current);
  // A named topic may be anywhere in a large course. Match the learner's
  // words against local labels before sharing any additional passage.
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const wanted = new Set(words(instruction));
  let best = 0;
  let named: typeof first | undefined;
  if (wanted.size)
    for (const candidate of ordered) {
      const labels = new Set(words(candidate.item.label + " " + (candidate.item.subtopic ?? "")));
      const matches = [...labels].filter((word) => wanted.has(word)).length;
      if (matches > best) {
        best = matches;
        named = candidate;
      }
    }
  const choices = [
    ...new Set([first, current, ...(alternative ? [alternative] : []), ...(named ? [named] : [])]),
  ];
  const targets: ActivityRequest["targets"] = choices.map(
    ({ item, visits, card, lastScore }, key) => ({
      key,
      label: item.label,
      passage: item.sourceQuote,
      visits,
      ...(lastScore !== undefined ? { lastScore } : {}),
      memory: memory({ item, card }),
    }),
  );
  const kind = lesson?.kind ?? lastKind;
  return {
    choices,
    targets,
    ...(previous ? { previous: { kind, target: choices.indexOf(previous) } } : {}),
  };
}

function visible(pending: Pending) {
  const { token, spec } = pending;
  const details = pending.activity ? saved(pending.activity) : undefined;
  return {
    token,
    kind: details?.kind ?? "worded",
    prompt: spec.prompt,
    ...(details && "visual" in details && details.visual ? { visual: details.visual } : {}),
    ...(spec.format === "multiple-choice" ? { options: spec.options } : {}),
  };
}

export async function nextActivity(
  store: PracticeStore,
  llm: LlmClient,
  items: Sourced[],
  tunables: Tunables,
  verify: () => Promise<void>,
  instruction: string,
  lesson?: LessonContext,
) {
  await verify();
  const pending = store.pending();
  if (pending) return { view: visible(pending), usedInstruction: false };
  const history = store.history();
  const selection = candidates(items, history, tunables, instruction, lesson);
  if (!selection) return { view: { done: true as const }, usedInstruction: false };
  const { choices, targets, previous } = selection;
  // Re-present the very same stored card when it falls due. A different
  // question on the topic would not test recall of the tagged fact.
  const due =
    !instruction && !lesson && targets[0]?.memory === "due" ? choices[0]?.recall : undefined;
  const activity = due
    ? { ...due, target: 0 }
    : await generateActivity(llm, {
        // Only direct replay can use an existing card. A generated memory
        // prompt could test a different fact from the same course item.
        targets: targets.map((t) => (t.memory === "due" ? { ...t, memory: "waiting" } : t)),
        instruction,
        turn: history.length,
        ...(previous ? { previous } : {}),
      });
  await verify();
  const selected = choices[activity.target];
  if (!selected) throw new PracticeConflict();
  const { item, ability } = selected;
  if (!("criteria" in activity)) {
    if (store.pending() || store.history().length !== history.length) throw new PracticeConflict();
    return {
      view: {
        kind: activity.kind,
        prompt: activity.prompt,
        ...("visual" in activity && activity.visual ? { visual: activity.visual } : {}),
      },
      lesson: { kind: activity.kind, itemId: item.id },
      usedInstruction: true,
    };
  }
  const content = {
    version: 1 as const,
    prompt: activity.prompt,
    itemIds: [item.id],
    rubric: [{ itemId: item.id, marks: activity.marks, criteria: activity.criteria }],
  };
  const spec: QuestionSpec =
    activity.kind === "choice"
      ? {
          ...content,
          format: "multiple-choice",
          answerType: "single-choice",
          options: activity.options,
          correctOption: activity.correctOption,
        }
      : { ...content, format: "free-text", answerType: "text" };
  const model = {
    id: item.id,
    format: spec.format,
    difficulty: activity.difficulty,
    ...(spec.format === "multiple-choice" ? { options: spec.options } : {}),
  };
  for (const score of [0, 1]) updateAbility(ability, model, score, tunables);
  const current = store.publish(
    spec,
    activity.difficulty,
    history.length,
    JSON.stringify(activity),
  );
  return { view: visible(current), usedInstruction: true };
}
