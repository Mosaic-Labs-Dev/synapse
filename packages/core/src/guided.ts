import {
  type Activity,
  activityText,
  courseText,
  generateActivity,
  guidance,
  readActivity,
  recentLimit,
  type ActivityRequest,
} from "./activity.js";
import { PracticeConflict, type PracticeStore } from "./db/practice-store.js";
import { studyOrder } from "./guided-order.js";
import type { FsrsState } from "./learner/types.js";
import type { LlmClient } from "./llm/llm.js";
import { studyTree, type StudyLeaf } from "./map/study-tree.js";
import type { CourseMap, Item } from "./map/types.js";
import { reviewFsrs } from "./model/fsrs.js";
import { startingAbility, updateAbility } from "./model/irt.js";
import { unambiguousRecalls } from "./recall.js";
import type { QuestionSpec } from "./queue/types.js";
import type { Tunables } from "./tunables/tunables.js";

type Sourced = Item & { sourceQuote: string };
type History = ReturnType<PracticeStore["history"]>;
type Pending = NonNullable<ReturnType<PracticeStore["pending"]>>;
type Study = NonNullable<ActivityRequest["study"]>;
type Recent = Study["recent"][number];
export type LessonContext = {
  kind: Activity["kind"];
  itemId: string;
  turns?: Array<Recent & { itemId?: string }>;
};
type StudyInput = { map: CourseMap; profile: string | undefined };

function studyInfo(input: StudyInput, history: History) {
  const tree = studyTree(input.map, history);
  const labels = new Map(input.map.items.map((item) => [item.id, item.label]));
  function describe(id: string) {
    const label = labels.get(id);
    return label && courseText.safeParse(label).success
      ? [{ label, lastScore: tree.get(id)?.lastScore ?? null }]
      : [];
  }
  function group(leaf: StudyLeaf) {
    const groups = new Map<string | number, string[]>();
    for (const edge of leaf.prerequisites) {
      if (edge.ambiguous) continue;
      // A group is a disjunction. Unnamed requirements stand alone.
      const key = edge.anyOfGroup ?? groups.size;
      groups.set(key, [...(groups.get(key) ?? []), edge.from]);
    }
    return [...groups.values()];
  }
  const ready = new Set<string>();
  for (const [id, leaf] of tree) {
    if (group(leaf).every((ids) => ids.some((pre) => tree.get(pre)?.lastScore === 1)))
      ready.add(id);
  }
  return {
    ready,
    details(item: Sourced) {
      const leaf = tree.get(item.id)!;
      return {
        ...(item.visualQuote && courseText.safeParse(item.visualQuote).success
          ? { visualEvidence: item.visualQuote }
          : {}),
        branch: leaf.ancestors.filter(
          (node) =>
            (item.topicPath || node.label !== item.topicId) &&
            courseText.safeParse(node.label).success,
        ),
        prerequisites: group(leaf)
          .map((ids) => ids.flatMap(describe))
          .filter((g) => g.length),
        related: leaf.learnTogether.flatMap(describe),
        ...(item.paperStyle?.length ? { paperStyle: item.paperStyle } : {}),
      };
    },
  };
}

function context(
  history: History,
  items: Sourced[],
  profile: string | undefined,
  instruction: string,
  lesson: LessonContext | undefined,
  previous: ActivityRequest["previous"],
  targets: ActivityRequest["targets"],
  candidateIds: string[],
): Study {
  const last = history.at(-1);
  const before = history.at(-2);
  // One direct intervention per miss. If it didn't stick, make room for
  // another idea before trying that item again. No invented observations.
  const missed = last && last.score < 1 && (before?.itemId !== last.itemId || before.score === 1);
  const first = targets[0]!;
  const plan = instruction
    ? "choose"
    : lesson
      ? "check"
      : missed && previous
        ? "reteach"
        : first.visits === 0
          ? "introduce"
          : first.recall
            ? "recall"
            : "choose";

  // Once the next target is fixed, other passages and their recent work
  // cannot change the choice. Never expand the window to find older matches.
  const focus =
    plan === "choose"
      ? undefined
      : plan === "check" || plan === "reteach"
        ? previous?.target
        : first.key;
  const relevant = new Set(focus === undefined ? candidateIds : [candidateIds[focus]]);
  // Older lessons have no reliable item link after a redirect. Count them
  // against the window but never forward them with a guessed attribution.
  const recent: Array<Recent & { itemId?: string }> = [];
  for (const row of history.slice(-recentLimit)) {
    if (!row.activity) continue;
    const record = readActivity(row.activity);
    if (record.lessons) recent.push(...record.lessons);
    recent.push({
      itemId: row.itemId,
      kind: record.attempt.kind,
      prompt: record.attempt.prompt,
      score: row.score,
      ...(row.correction && activityText.safeParse(row.correction).success
        ? { correction: row.correction }
        : {}),
      ...(record.instruction ? { instruction: record.instruction } : {}),
    });
  }
  if (lesson?.turns) recent.push(...lesson.turns);
  return {
    recent: recent
      .slice(-recentLimit)
      .flatMap(({ itemId, ...turn }) => (itemId && relevant.has(itemId) ? [turn] : [])),
    total: items.length,
    tested: new Set(history.map((h) => h.itemId)).size,
    plan,
    ...(profile && guidance.safeParse(profile).success ? { profile } : {}),
  };
}

function saved(raw: string) {
  return readActivity(raw).attempt;
}

// Keep provider input small. Include the preferred item, the previous topic and
// an alternative so "more like that" and "move on" are both meaningful.
function candidates(
  items: Sourced[],
  history: History,
  tunables: Tunables,
  instruction: string,
  lesson?: LessonContext,
  study?: StudyInput,
) {
  const info = study && studyInfo(study, history);
  const prior = startingAbility(tunables);
  const state = new Map(
    items.map((item) => [
      item.id,
      {
        item,
        visits: 0,
        lastVisit: 0,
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
  for (const [index, row] of history.entries()) {
    const current = state.get(row.itemId);
    if (!current) throw new PracticeConflict();
    current.ability = updateAbility(current.ability, row.question, row.score, tunables);
    current.visits++;
    current.lastVisit = index + 1;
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
  const ordered = [...state.values()].filter(
    ({ item }) =>
      courseText.safeParse(item.label).success && courseText.safeParse(item.sourceQuote).success,
  );
  if (!ordered.length) return undefined;
  const fresh = info && studyOrder(history, ordered.length, info.ready, deferred);
  ordered.sort((a, b) => {
    const dueA = memory(a) === "due";
    const dueB = memory(b) === "due";
    if (dueA !== dueB) return dueA ? -1 : 1;
    if (fresh && !dueA) return fresh(a, b);
    return (
      a.visits - b.visits ||
      (info ? Number(info.ready.has(b.item.id)) - Number(info.ready.has(a.item.id)) : 0) ||
      a.ability.mean - b.ability.mean
    );
  });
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
      const labels = new Set(
        words(
          [candidate.item.label, candidate.item.subtopic, ...(candidate.item.topicPath ?? [])].join(
            " ",
          ),
        ),
      );
      const matches = [...labels].filter((word) => wanted.has(word)).length;
      if (matches > best) {
        best = matches;
        named = candidate;
      }
    }
  const choices = [
    ...new Set([first, current, ...(alternative ? [alternative] : []), ...(named ? [named] : [])]),
  ];
  const recalls = study && !lesson ? unambiguousRecalls(study.map.items) : undefined;
  const targets: ActivityRequest["targets"] = choices.map(
    ({ item, visits, card, lastScore, ability }, key) => ({
      ...(study && visits
        ? { estimate: { mean: ability.mean, uncertainty: ability.uncertainty } }
        : {}),
      ...(recalls?.has(item.id) && lastScore === 1 && memory({ item, card }) === "untagged"
        ? { recall: recalls.get(item.id) }
        : {}),
      key,
      ...(info?.details(item) ?? {}),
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
  continuation?: string,
  study?: StudyInput,
) {
  await verify();
  const { pending, lesson, history } = store.resume(continuation, !!study);
  if (lesson && !items.some((item) => item.id === lesson.itemId)) throw new PracticeConflict();
  if (pending) return { view: visible(pending), usedInstruction: false };
  if (lesson && !continuation)
    return { view: lesson.view, continuation: lesson.continuation, usedInstruction: false };
  const selection = candidates(items, history, tunables, instruction, lesson, study);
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
        ...(study
          ? {
              study: context(
                history,
                items,
                study.profile,
                instruction,
                lesson,
                previous,
                targets,
                choices.map(({ item }) => item.id),
              ),
            }
          : {}),
        ...(previous ? { previous } : {}),
      });
  await verify();
  const selected = choices[activity.target];
  if (!selected) throw new PracticeConflict();
  const { item, ability } = selected;
  if (!("criteria" in activity)) {
    const savedLesson = store.publishLesson(
      activity,
      item.id,
      history.length,
      lesson,
      instruction,
      !!study,
    );
    return {
      view: savedLesson.view,
      continuation: savedLesson.continuation,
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
    JSON.stringify(
      study && (instruction || lesson?.turns)
        ? {
            attempt: activity,
            ...(instruction ? { instruction } : {}),
            ...(lesson?.turns ? { lessons: lesson.turns } : {}),
          }
        : activity,
    ),
    continuation,
  );
  return { view: visible(current), usedInstruction: true };
}
