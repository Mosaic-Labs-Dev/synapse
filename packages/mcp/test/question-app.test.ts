// @vitest-environment jsdom
import { expect, it, vi } from "vitest";

declare const document: {
  body: { innerHTML: string; textContent: string };
  querySelector(selector: string): { textContent: string } | null;
};

const app = vi.hoisted(() => ({
  connect: vi.fn().mockResolvedValue(undefined),
  callServerTool: vi.fn(),
  ontoolinput: (_input: object) => {},
  ontoolresult: async (_result: object) => {},
}));
vi.mock("@modelcontextprotocol/ext-apps/app-with-deps", () => ({
  App: class {
    constructor() {
      return app;
    }
  },
}));

it("shows only the topic, last marked question and available progress", async () => {
  document.body.innerHTML = "<main></main>";
  await import("../src/question-app.js");
  app.ontoolinput({
    arguments: { previous: { question: "What is <b>area</b>?", answer: "private answer" } },
  });
  app.callServerTool.mockResolvedValueOnce({ structuredContent: { answered: 1 } });
  const brief = {
    structuredContent: { topic: "<img>Geometry", sourceQuote: "private passage" },
    content: [{ type: "text", text: "private passage" }],
  };
  await app.ontoolresult(brief);
  expect(app.callServerTool).toHaveBeenCalledWith({ name: "study_progress", arguments: {} });
  expect(document.querySelector("h2")?.textContent).toBe("<img>Geometry");
  expect(document.querySelector("blockquote")?.textContent).toBe("What is <b>area</b>?");
  expect(document.querySelector("footer")?.textContent).toBe("Questions answered: 1");
  expect(document.body.innerHTML).not.toContain("private");
  expect(document.querySelector("img,b,input,textarea,form")).toBeNull();

  app.ontoolinput({ arguments: { skipped: true } });
  app.callServerTool.mockRejectedValueOnce(new Error("declined"));
  await app.ontoolresult(brief);
  expect(document.querySelector("h2")?.textContent).toBe("<img>Geometry");
  expect(document.querySelector("blockquote")).toBeNull();
  expect(document.querySelector("footer")?.textContent).toBe("");

  await app.ontoolresult({ isError: true, content: brief.content });
  expect(document.body.textContent).toBe("Check the chat for the next step.");
});
