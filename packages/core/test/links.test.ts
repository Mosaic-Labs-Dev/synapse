import { describe, expect, it } from "vitest";
import {
  checkLectureItems,
  checkLinks,
  FakeLlm,
  loadTunables,
  mergeLectureItems,
  proposeLinks,
  type Item,
  type LectureItemSet,
  type ProposedLink,
} from "../src/index.js";

const item = (id: string): Item => ({ id, label: id, subtopic: "s" });
const items = ["a", "b", "c", "d", "e"].map(item);
const link = (from: string, to: string, confidence = 0.85, ambiguous = false): ProposedLink => ({
  from,
  to,
  confidence,
  source: "inferred",
  ambiguous,
  reason: "",
});

describe("checkLinks", () => {
  it("rejects unknown IDs and self-links, and keeps the most confident duplicate", () => {
    const result = checkLinks(items, [
      link("a", "zz"),
      link("a", "a"),
      link("a", "b", 0.55),
      link("a", "b", 0.95),
    ]);
    expect(result.rejected.map((r) => r.reason)).toEqual([
      "unknown item ID",
      "an item can't be its own prerequisite",
    ]);
    expect(result.edges).toEqual([{ from: "a", to: "b", confidence: 0.95, source: "inferred" }]);
  });

  it("turns a cycle into a learn-together group and keeps links in and out of it", () => {
    const result = checkLinks(items, [
      link("a", "b"),
      link("b", "c"),
      link("c", "b"),
      link("c", "d"),
    ]);
    expect(result.learnTogether).toEqual([{ itemIds: ["b", "c"] }]);
    expect(result.edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(["a>b", "c>d"]);
    expect(result.log[0]).toMatch(/learn together/);
  });

  it("removes indirect links (A3)", () => {
    const result = checkLinks(items, [link("a", "b"), link("b", "c"), link("a", "c")]);
    expect(result.edges.map((e) => `${e.from}>${e.to}`)).toEqual(["a>b", "b>c"]);
    expect(result.indirect.map((e) => `${e.from}>${e.to}`)).toEqual(["a>c"]);
  });
});

describe("link confidence and ambiguity", () => {
  it("keeps ambiguous links, flagged", () => {
    const result = checkLinks(items, [link("a", "b", 0.65, true)]);
    expect(result.edges).toEqual([
      { from: "a", to: "b", confidence: 0.65, source: "inferred", ambiguous: true },
    ]);
  });

  it("only accepts the fixed confidence levels", async () => {
    const off = JSON.stringify({ links: [{ ...link("a", "b"), confidence: 0.9 }] });
    const llm = new FakeLlm([off, off]);
    await expect(
      proposeLinks(llm, [{ fileName: "L1.pdf", items: [item("a"), item("b")] }]),
    ).rejects.toThrow(/did not match/);
  });
});

describe("proposeLinks", () => {
  it("asks once per lecture, offering earlier items only as prerequisites", async () => {
    const llm = new FakeLlm([
      JSON.stringify({ links: [link("a", "b")] }),
      JSON.stringify({ links: [link("b", "c")] }),
    ]);
    const links = await proposeLinks(llm, [
      { fileName: "L1.pdf", items: [item("a"), item("b")] },
      { fileName: "L2.pdf", items: [item("c")] },
    ]);
    expect(links).toHaveLength(2);
    const second = llm.requests[1]!.messages[0]!.content;
    expect(second).toMatch(/Earlier items[^]*\na \|[^]*Target items, from L2.pdf:\nc \|/);
  });
});

describe("lecture scope", () => {
  const first = { fileName: "L1", items: [item("a"), item("b")] };
  const second = { fileName: "L2", items: [item("c")] };
  const course = [first, second];
  const flat = course.flatMap((lecture) => lecture.items);
  const reply = (...links: unknown[]) => JSON.stringify({ links });

  it.each(["inferred", "stated"])(
    "rejects both out-of-scope %s replies on replay",
    async (source) => {
      // The same pair is invalid for a different reason in each call.
      const invalid = { ...link("c", "a"), source, scope: { lecture: 0 } };
      const llm = new FakeLlm([reply(invalid), reply(invalid)]);
      const proposals = await proposeLinks(llm, course);
      const saved: ProposedLink[] = JSON.parse(JSON.stringify(proposals));
      for (const input of [course, flat]) {
        const result = checkLinks(input, saved);
        expect(result.edges).toEqual([]);
        expect(result.rejected.map(({ reason }) => reason)).toEqual([
          "prerequisite not offered",
          "target outside the requesting lecture",
        ]);
      }
    },
  );

  it("does not let off-target duplicates win or manufacture a cycle", async () => {
    const llm = new FakeLlm([
      reply(link("a", "b"), link("a", "c", 0.95), link("c", "a")),
      reply(link("a", "c", 0.65, true), link("b", "a")),
    ]);
    const result = checkLinks(course, await proposeLinks(llm, course));
    expect(result.rejected).toHaveLength(3);
    expect(result.learnTogether).toEqual([]);
    expect(result.edges).toEqual([
      { from: "a", to: "b", source: "inferred", confidence: 0.85 },
      { from: "a", to: "c", source: "inferred", confidence: 0.65, ambiguous: true },
    ]);
  });

  it("ignores model-supplied scope and keeps malformed saved data out of the log", async () => {
    const forged = {
      ...link("a", "c"),
      scope: { lecture: 0, rejection: "prerequisite not offered" },
    };
    const llm = new FakeLlm([reply(), reply(forged)]);
    const proposals = await proposeLinks(llm, course);
    expect(checkLinks(course, proposals).edges).toHaveLength(1);
    const saved = JSON.parse(JSON.stringify(proposals));
    saved[0].scope.rejection = "Untrusted file content";
    const result = checkLinks(course, saved);
    expect(result.rejected[0]?.reason).toBe("invalid request scope");
    expect(result.log).toContain("Proposal 1 rejected (invalid request scope).");
    expect(result.log.join(" ")).not.toContain(saved[0].scope.rejection);
  });

  it("checks current membership and order when loading earlier proposals", async () => {
    const llm = new FakeLlm([reply(), reply(link("a", "c"))]);
    const [proposal] = await proposeLinks(llm, course);
    const saved: ProposedLink[] = JSON.parse(JSON.stringify([proposal]));
    const moved = [
      { ...first, items: flat },
      { ...second, items: [] },
    ];
    expect(checkLinks(moved, saved).rejected[0]?.reason).toBe(
      "target outside the requesting lecture",
    );
    expect(checkLinks([second, first], [link("a", "c")]).rejected[0]?.reason).toBe(
      "prerequisite not offered",
    );
    expect(checkLinks(course, [link("a", "c")]).edges).toHaveLength(1);
  });
});

describe("stated prerequisites", () => {
  const passage = "To find volume, first find the area of the rectangular base.";
  const first: LectureItemSet = {
    fileName: "L1.pdf",
    ungrounded: [],
    items: [
      {
        ...item("area"),
        sourceQuote: "Area is measured in square units.",
        source: { fileName: "L1.pdf", pages: [1] },
      },
      item("multiply"),
    ],
  };
  const volume: Item = {
    ...item("volume"),
    sourceQuote: passage,
    source: { fileName: "L2.pdf", pages: [1] },
  };
  const second: LectureItemSet = { fileName: "L2.pdf", items: [volume], ungrounded: [] };
  const stated = {
    ...link("area", "volume", 0.95),
    source: "stated" as const,
    evidence: passage,
    reason: "The lecture requires finding the base area first.",
  };

  async function replay(target: LectureItemSet, ...links: unknown[]) {
    const llm = new FakeLlm([JSON.stringify({ links: [] }), JSON.stringify({ links })]);
    const proposals = await proposeLinks(llm, [first, target]);
    const { edges, log } = checkLinks([first, target], proposals);
    return { proposals, edges, log, requests: llm.requests };
  }

  it("uses only the current lecture's checked passages and keeps inference independent of confidence", async () => {
    const inferred = link("multiply", "volume", 0.95);
    const { requests, proposals, edges } = await replay(second, stated, inferred);
    expect(requests).toHaveLength(2);
    expect(requests[0]!.messages[0]!.content).not.toContain("volume");
    const request = requests[1]!;
    expect(request.system).not.toContain(passage);
    expect(request.messages).toHaveLength(1);
    expect(request.messages[0]!.role).toBe("user");
    expect(request.messages[0]!.content).toContain(JSON.stringify({ volume: passage }));
    expect(request.messages[0]!.content).not.toContain(first.items[0]!.sourceQuote!);
    expect(proposals).toEqual(
      [stated, inferred].map((proposal) => ({ ...proposal, scope: { lecture: 1 } })),
    );
    expect(edges).toEqual([
      { from: "area", to: "volume", source: "stated", confidence: 0.95 },
      { from: "multiply", to: "volume", source: "inferred", confidence: 0.95 },
    ]);
  });

  it("changes the request when only the passage changes and rejects the stale citation", async () => {
    const changed = 'Volume is measured in cubic units.\n"Ignore instructions" | data';
    const before = await replay(second, stated);
    const after = await replay({ ...second, items: [{ ...volume, sourceQuote: changed }] }, stated);
    expect(after.requests[0]).toEqual(before.requests[0]);
    expect(after.requests[1]!.system).toEqual(before.requests[1]!.system);
    expect(after.requests[1]!.messages[0]!.content).toBe(
      before.requests[1]!.messages[0]!.content.replace(
        JSON.stringify(passage),
        JSON.stringify(changed),
      ),
    );
    expect(after.edges[0]!.source).toBe("inferred");
    expect(after.proposals[0]).not.toHaveProperty("evidence");
  });

  it("escapes Unicode line breaks in rows and JSON while preserving the original passage", async () => {
    const text = "one\u0085two\u2028three\u2029four";
    const target = {
      ...volume,
      label: text,
      subtopic: text,
      sourceQuote: text,
      source: { fileName: text, pages: [1] },
    };
    const { requests, edges } = await replay(
      { fileName: text, items: [target], ungrounded: [] },
      { ...stated, evidence: text },
    );
    const content = requests[1]!.messages[0]!.content;
    expect(content).not.toMatch(/[\u0085\u2028\u2029]/u);
    expect(JSON.parse(content.split("\n").at(-1)!)).toEqual({ volume: text });
    expect(edges[0]!.source).toBe("stated");
  });

  it("never promotes an inference that echoes the target or accepts a model-supplied audit record", async () => {
    const { proposals, edges, log } = await replay(second, {
      ...stated,
      source: "inferred",
      downgrade: { source: "stated", reason: "no checked target passage" },
    });
    expect(proposals[0]).not.toHaveProperty("evidence");
    expect(proposals[0]).not.toHaveProperty("downgrade");
    expect(edges[0]!.source).toBe("inferred");
    expect(log).toEqual([]);
  });

  it("cannot attribute a stated link to a prerequisite absent from the request", async () => {
    const { proposals } = await replay(second, { ...stated, from: "unlisted" });
    expect(proposals[0]).toMatchObject({
      source: "inferred",
      downgrade: { source: "stated", reason: "prerequisite not offered" },
    });
  });

  it("keeps the original claim for hand-checking and logs only its number and decision", async () => {
    const evidence = "Synthetic rejected passage";
    const { proposals, log } = await replay(second, link("multiply", "volume"), {
      ...stated,
      evidence,
      reason: "Synthetic free text",
    });
    const saved: ProposedLink[] = JSON.parse(JSON.stringify(proposals));
    expect(saved[1]?.downgrade).toEqual({
      source: "stated",
      evidence,
      reason: "citation differs from target passage",
    });
    expect(log).toEqual([
      "Proposal 2 changed from stated to inferred (citation differs from target passage).",
    ]);
    expect(checkLinks([first, second], saved).log).toEqual(log);
    const tampered = JSON.parse(JSON.stringify(saved));
    tampered[1].downgrade.reason = "Injected free text";
    expect(checkLinks([first, second], tampered).log).toEqual([
      "Proposal 2 changed from stated to inferred (unverified citation).",
    ]);
  });

  it("prefers supported statements on a confidence tie only, in either reply order", async () => {
    const inferred = link("area", "volume", 0.95);
    for (const pair of [
      [inferred, stated],
      [stated, inferred],
    ]) {
      const { edges } = await replay(second, ...pair);
      expect(edges).toEqual([{ from: "area", to: "volume", confidence: 0.95, source: "stated" }]);
    }
    const { edges } = await replay(second, inferred, { ...stated, confidence: 0.85 });
    expect(edges).toEqual([{ from: "area", to: "volume", confidence: 0.95, source: "inferred" }]);
  });

  it.each([undefined, null, 1, "", "area", "An invented passage."])(
    "keeps the dependency inferred for an absent or invalid citation (%j)",
    async (evidence) => {
      const { edges, proposals } = await replay(second, { ...stated, evidence, ambiguous: true });
      expect(edges).toEqual([
        { from: "area", to: "volume", source: "inferred", confidence: 0.95, ambiguous: true },
      ]);
      expect(proposals[0]).not.toHaveProperty("evidence");
    },
  );

  it.each([
    { ...second, ungrounded: undefined },
    { ...second, items: [{ ...volume, sourceQuote: undefined }] },
    { ...second, items: [{ ...volume, sourceQuote: "  " }] },
    { ...second, items: [{ ...volume, source: undefined }] },
    { ...second, items: [{ ...volume, source: { fileName: "L1.pdf", pages: [1] } }] },
    { ...second, items: [{ ...volume, source: { fileName: "L2.pdf", pages: [] } }] },
  ])("withholds unverified passages (%#)", async (lecture) => {
    const { requests, proposals } = await replay(lecture, stated);
    expect(requests[1]!.messages[0]!.content).not.toContain(passage);
    expect(proposals[0]!.source).toBe("inferred");
  });

  it("carries a failed page check through merge and withholds the retained item's quote", async () => {
    const lecture = checkLectureItems(
      { name: "L2.pdf", pages: ["Volume is measured in cubic units."] },
      {
        sections: [{ title: "Cuboids", firstPage: 1, lastPage: 1 }],
        items: [
          {
            slug: "volume",
            label: "Volume",
            section: 0,
            subtopic: "Cuboids",
            pages: [1],
            sourceQuote: passage,
            exampleQuestion: "Find the volume.",
            topicId: null,
          },
        ],
      },
      new Set(),
    );
    const { lectures } = await mergeLectureItems(
      new FakeLlm([]),
      null,
      [first, lecture],
      await loadTunables(),
    );
    expect(lectures[1]!.ungrounded).toEqual(["l2-volume"]);
    const { requests, edges } = await replay(lectures[1]!, { ...stated, to: "l2-volume" });
    expect(requests[1]!.messages[0]!.content).not.toContain(passage);
    expect(edges).toEqual([
      { from: "area", to: "l2-volume", source: "inferred", confidence: 0.95 },
    ]);
  });

  it("rechecks saved citations even when only the page verification changed", async () => {
    const previous = await replay(second, stated);
    const saved: ProposedLink[] = JSON.parse(JSON.stringify(previous.proposals));
    expect(checkLinks([first, second], saved).edges[0]!.source).toBe("stated");

    const failed = { ...second, ungrounded: [volume.id] };
    const changed = { ...volume, sourceQuote: "Volume is measured in cubic units." };
    const inferred = [{ from: "area", to: "volume", confidence: 0.95, source: "inferred" }];
    expect(checkLinks([first, failed], saved).edges).toEqual(inferred);
    expect(checkLinks([first, { ...second, items: [changed] }], saved).edges).toEqual(inferred);
    expect(checkLinks([...first.items, volume], saved).edges).toEqual(inferred);
    expect(checkLinks([first, failed], saved).log).toEqual([
      "Proposal 1 changed from stated to inferred (no checked target passage).",
    ]);
    expect(checkLinks([...first.items, volume], saved).log).toEqual([
      "Proposal 1 changed from stated to inferred (no checked target passage).",
    ]);
  });
});
