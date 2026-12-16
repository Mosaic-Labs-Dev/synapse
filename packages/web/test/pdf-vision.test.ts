import { Hono } from "hono";
import { type initialCourse, loadTunables } from "@synapse/core";
import { mountUpload } from "../src/upload.js";
import { afterEach, expect, it, vi } from "vitest";
import { OpenAiLlm } from "../src/llm-openai.js";
import { pdfDocument } from "../src/pdf.js";

// Two synthetic pages, the first with selectable text and the second with
// vector ink only. Exercise the real decoder and its buffer ownership.
function fixture() {
  const stream = (s: string) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
  function page(id: number) {
    return `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200]
      /Resources << /Font << /F 7 0 R >> >> /Contents ${id} 0 R >>`;
  }
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    page(5),
    page(6),
    stream("BT /F 12 Tf 10 50 Td (A label) Tj ET 10 25 m 40 25 l S"),
    stream("10 20 m 30 40 l S"),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let data = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = data.length;
    data += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset.toString().padStart(10, "0") + " 00000 n \n";
  });
  const start = data.length;
  data += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join("")}`;
  data += `trailer\n<< /Root 1 0 R /Size ${objects.length + 1} >>\nstartxref\n${start}\n%%EOF`;
  return new TextEncoder().encode(data);
}

const first = { page: 1, kind: "visual", notes: "A horizontal segment." };
const second = { page: 2, kind: "visual", notes: "A rising line." };

function transport(pages: unknown[], status = "completed") {
  const text = JSON.stringify({ pages });
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({
      object: "response",
      status,
      output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text }] }],
    }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

it("keeps local decoding as the default and aligns opt-in notes without losing text", async () => {
  const fetch = transport([first, second]);
  await expect(pdfDocument("local.pdf", fixture())).resolves.toEqual({
    name: "local.pdf",
    pages: ["A label", ""],
  });
  expect(fetch).not.toHaveBeenCalled();
  const llm = new OpenAiLlm("test-key", "test-model");
  const doc = await pdfDocument("local.pdf", fixture(), llm);
  expect(doc.pages).toEqual([
    "A label\n[Model transcription]\nA horizontal segment.",
    "[Model transcription]\nA rising line.",
  ]);
  expect(fetch).toHaveBeenCalledOnce();
  const body = String(fetch.mock.calls[0]![1].body);
  expect(body).not.toContain("local.pdf");
  expect(JSON.parse(body)).toMatchObject({
    model: "test-model",
    store: false,
    instructions: expect.stringContaining("no selectable text: [2]"),
    input: [
      {
        role: "user",
        content: [
          {
            type: "input_file",
            filename: "document.pdf",
            file_data: "data:application/pdf;base64," + Buffer.from(fixture()).toString("base64"),
          },
          { type: "input_text" },
        ],
      },
    ],
    text: { format: { type: "json_schema", strict: true } },
  });
});

it("also disables response object storage for study requests", async () => {
  const fetch = transport([]);
  await new OpenAiLlm("test-key", "test-model").complete({
    messages: [{ role: "user", content: "test" }],
  });
  expect(JSON.parse(String(fetch.mock.calls[0]![1].body))).toMatchObject({ store: false });
});

it.each([
  { pages: [first] },
  { pages: [second, first] },
  { pages: [first, first] },
  { pages: [first, { ...second, kind: "unclear" }] },
  { pages: [first, { ...second, notes: "  " }] },
  { pages: [first, { ...second, kind: "text", notes: "" }] },
  { pages: [first, second], status: "incomplete" },
])("rejects partial, mismatched or unreadable page results ($#)", async ({ pages, status }) => {
  transport(pages, status);
  await expect(pdfDocument("local.pdf", fixture(), new OpenAiLlm("test-key"))).rejects.toThrow(
    /Could not read every PDF page/,
  );
});

it("fails explicitly for unsupported providers and sanitizes provider errors", async () => {
  const complete = vi.fn();
  await expect(pdfDocument("local.pdf", fixture(), { complete })).rejects.toThrow(/OpenAI/);
  const readPdf = vi.fn().mockRejectedValue(new Error("Private file"));
  await expect(pdfDocument("local.pdf", fixture(), { complete, readPdf })).rejects.toThrow(
    /^Could not read every PDF page\..*split long or large PDFs, or turn off visual reading\.$/,
  );
  expect(complete).not.toHaveBeenCalled();
});

it("reuses only validated page readings for the same selection, bytes and permission after failure", async () => {
  const app = new Hono();
  const readPdf = vi.fn().mockResolvedValue({ text: JSON.stringify({ pages: [first, second] }) });
  const complete = vi.fn().mockRejectedValue(new Error("Transport failure"));
  const writer: ReturnType<typeof initialCourse> = {
    checkAvailable: async () => {},
    save: vi.fn(),
  };
  mountUpload(app, { writer, embedder: null }, { complete, readPdf }, await loadTunables());
  async function attempt(selection: string, vision = true, changed = false) {
    const data = new FormData();
    data.set("selection", selection);
    data.set("automatic", "yes");
    if (vision) data.set("vision", "yes");
    data.append("files", new Blob([new Uint8Array(fixture()), changed ? "\n" : ""]), "diagram.pdf");
    const reply = await app.request("/api/upload/course", {
      method: "POST",
      headers: { Origin: "http://localhost" },
      body: data,
    });
    expect(await reply.text()).toContain("Could not finish");
  }
  await attempt("A");
  await attempt("A");
  expect(readPdf).toHaveBeenCalledOnce();
  await attempt("A", true, true);
  expect(readPdf).toHaveBeenCalledTimes(2);
  await attempt("B");
  expect(readPdf).toHaveBeenCalledTimes(3);
  await attempt("B", false);
  expect(readPdf).toHaveBeenCalledTimes(3);
  expect(JSON.stringify(complete.mock.calls.at(-1))).not.toContain("A rising line");
  await attempt("B");
  expect(readPdf).toHaveBeenCalledTimes(4);
  expect(writer.save).not.toHaveBeenCalled();
});
