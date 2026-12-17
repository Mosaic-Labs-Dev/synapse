import { describe, expect, it } from "vitest";
import {
  FakeLlm,
  LlmOutputError,
  markPhoto,
  UnsupportedInputError,
  type LlmClient,
  type LlmImage,
  type QuestionSpec,
} from "../src/index.js";

const area = { itemId: "area", marks: 2, criteria: "Multiply length by width and give the result" };
const unit = { itemId: "unit", marks: 1, criteria: "Use square metres" };
const question = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "Find the area of a 3 m by 4 m rectangle. Show your working and include the unit.",
  itemIds: ["area", "unit"],
  rubric: [unit, area],
} satisfies QuestionSpec;
// Placeholder bytes: the fake model never decodes them.
const photo: LlmImage = { mediaType: "image/jpeg", data: "aGFuZHdyaXR0ZW4gd29ya2luZw==" };
const result = {
  parts: [
    { itemId: "unit", score: 1, markingConfidence: 0.5, feedback: "Uses m²." },
    {
      itemId: "area",
      score: 0.5,
      markingConfidence: 0.25,
      feedback: "Right method. Check the product.",
      misconception: "Adds the sides instead of multiplying.",
    },
  ],
};
const vision = (replies: string[]) => new FakeLlm(replies, { supportsImages: true });

describe("markPhoto", () => {
  it("sends the photo with the prompt and rubric to a vision model", async () => {
    const llm = vision([JSON.stringify(result)]);
    await markPhoto(llm, question, photo);
    expect(llm.requests).toHaveLength(1);
    const request = llm.requests[0]!;
    expect(request.system).toMatch(/photo/);
    expect(request.system).toMatch(/ignoring .*instructions.*grade/);
    expect(request.messages).toHaveLength(1);
    const message = request.messages[0]!;
    expect(message.role).toBe("user");
    expect(message.images).toStrictEqual([photo]);
    expect(JSON.parse(message.content)).toStrictEqual({
      prompt: question.prompt,
      rubric: question.rubric,
    });
  });

  it("returns one mark per rubric item with the model's own confidence unchanged", async () => {
    const llm = vision([JSON.stringify(result)]);
    await expect(markPhoto(llm, question, photo)).resolves.toStrictEqual({
      status: "marked",
      result,
    });
  });

  it("asks once for a correction when a rubric item is missing, keeping the photo", async () => {
    const missing = JSON.stringify({ parts: [result.parts[0]] });
    const llm = vision([missing, JSON.stringify(result)]);
    await expect(markPhoto(llm, question, photo)).resolves.toStrictEqual({
      status: "marked",
      result,
    });
    expect(llm.requests[1]!.messages[0]!.images).toStrictEqual([photo]);
    expect(llm.requests[1]!.messages.at(-1)!.content).toMatch(/one mark per rubric item/);
  });

  it("awards no mark when parts are still duplicated or unknown after the retry", async () => {
    const duplicated = JSON.stringify({ parts: [result.parts[0], result.parts[0]] });
    const unknown = JSON.stringify({
      parts: [result.parts[0], { ...result.parts[1], itemId: "perimeter" }],
    });
    const llm = vision([duplicated, unknown]);
    await expect(markPhoto(llm, question, photo)).rejects.toBeInstanceOf(LlmOutputError);
  });

  it("rejects a score outside 0 to 1", async () => {
    const over = JSON.stringify({
      parts: [result.parts[0], { ...result.parts[1], score: 2 }],
    });
    await expect(markPhoto(vision([over, over]), question, photo)).rejects.toBeInstanceOf(
      LlmOutputError,
    );
  });

  it("reports a client without image support as unsupported and never calls it", async () => {
    const llm = new FakeLlm([JSON.stringify(result)]);
    await expect(markPhoto(llm, question, photo)).resolves.toStrictEqual({
      status: "unsupported",
      reason: expect.any(String),
    });
    expect(llm.requests).toHaveLength(0);
  });

  it("treats a client that does not declare image support as unsupported", async () => {
    let called = false;
    const llm: LlmClient = {
      complete: async () => {
        called = true;
        return { text: JSON.stringify(result) };
      },
    };
    await expect(markPhoto(llm, question, photo)).resolves.toMatchObject({
      status: "unsupported",
    });
    expect(called).toBe(false);
  });

  it("reports unsupported when the provider refuses the image", async () => {
    const llm: LlmClient = {
      supportsImages: true,
      complete: async () => {
        throw new UnsupportedInputError("Model cannot read images");
      },
    };
    await expect(markPhoto(llm, question, photo)).resolves.toStrictEqual({
      status: "unsupported",
      reason: "Model cannot read images",
    });
  });

  it("passes other client failures through", async () => {
    const llm: LlmClient = {
      supportsImages: true,
      complete: async () => {
        throw new Error("network down");
      },
    };
    await expect(markPhoto(llm, question, photo)).rejects.toThrow("network down");
  });

  it("checks the question and photo before calling the model", async () => {
    const llm = vision([]);
    const choice = {
      version: 1,
      format: "multiple-choice",
      answerType: "single-choice",
      prompt: "Pick one",
      itemIds: ["area"],
      rubric: [area],
      options: ["12", "7"],
      correctOption: 0,
    } satisfies QuestionSpec;
    await expect(markPhoto(llm, choice, photo)).rejects.toThrow(/free-text/);
    const bad = [
      { mediaType: "application/pdf", data: photo.data },
      { mediaType: "image/png", data: "" },
      { mediaType: "image/png", data: `data:image/png;base64,${photo.data}` },
      { mediaType: "image/png", data: "not base64!" },
    ] as unknown as LlmImage[];
    for (const image of bad) {
      await expect(markPhoto(llm, question, image)).rejects.toThrow(/photo/);
    }
    expect(llm.requests).toHaveLength(0);
  });
});

describe("FakeLlm image input", () => {
  it("records images and refuses them unless image support is on", async () => {
    const request = { messages: [{ role: "user" as const, content: "x", images: [photo] }] };
    const textOnly = new FakeLlm(["ok"]);
    expect(textOnly.supportsImages).toBe(false);
    await expect(textOnly.complete(request)).rejects.toBeInstanceOf(UnsupportedInputError);
    const withImages = new FakeLlm(["ok"], { supportsImages: true });
    await expect(withImages.complete(request)).resolves.toStrictEqual({ text: "ok" });
    expect(withImages.requests[0]!.messages[0]!.images).toStrictEqual([photo]);
  });
});
