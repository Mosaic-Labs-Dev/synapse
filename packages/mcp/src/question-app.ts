import { App } from "@modelcontextprotocol/ext-apps/app-with-deps";
import { questionHtml, questionProgress, stateHtml } from "@synapse/ui";

// Keep browser globals local so DOM fetch types do not replace Node’s in server tests.
declare const document: {
  querySelector(selector: "main"): {
    innerHTML: string;
    textContent: string;
    firstElementChild: {
      isConnected: boolean;
      querySelector(selector: "footer"): { textContent: string };
    };
  };
};

const app = new App({ name: "Synapse", version: "0.0.0" });
const root = document.querySelector("main");
const failure = stateHtml({ kind: "error", reason: "connection" });
let markedQuestion: string | undefined;

// ADR-0143 supplies the wording only on the following turn, after marking.
app.ontoolinput = ({ arguments: args }) => {
  const previous = args?.previous;
  markedQuestion =
    previous &&
    typeof previous === "object" &&
    "question" in previous &&
    typeof previous.question === "string"
      ? previous.question
      : undefined;
};

app.ontoolresult = async ({ structuredContent, isError }) => {
  const topic =
    structuredContent && typeof structuredContent === "object" && "topic" in structuredContent
      ? structuredContent.topic
      : undefined;
  if (isError || typeof topic !== "string") {
    root.textContent = "Check the chat for the next step.";
    return;
  }
  const view = { topic, markedQuestion, instruction: "Read the question and reply in chat." };
  root.innerHTML = questionHtml(view);
  const section = root.firstElementChild;
  try {
    const result = await app.callServerTool({ name: "study_progress", arguments: {} });
    const progress = result.structuredContent;
    const answered =
      progress && typeof progress === "object" && "answered" in progress
        ? progress.answered
        : undefined;
    if (!result.isError && typeof answered === "number" && section.isConnected) {
      section.querySelector("footer").textContent = questionProgress(answered);
    }
  } catch {
    // Hosts can decline tool calls. The question remains usable in chat.
  }
};
app.connect().catch(() => {
  root.innerHTML = failure;
});
