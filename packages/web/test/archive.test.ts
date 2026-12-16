import { File } from "node:buffer";
import { crc32, deflateRawSync } from "node:zlib";
import { Hono } from "hono";
import { expect, it, vi } from "vitest";
import { CourseInputError, loadTunables } from "@synapse/core";
import { geometryCourse } from "../../core/test/fixtures/geometry/course.js";
import { selectFiles } from "../src/archive.js";
import { mountUpload } from "../src/upload.js";

interface Member {
  name: string;
  text?: string | Buffer;
  stored?: boolean;
  flags?: number;
  size?: number;
  crc?: number;
  mode?: number;
}

// Produce ZIP records in memory so invalid metadata is testable too.
function zip(...members: Member[]) {
  const chunks: Buffer[] = [];
  const directory: Buffer[] = [];
  let pos = 0;
  for (const m of members) {
    const path = Buffer.from(m.name);
    const bytes = Buffer.from(m.text ?? "");
    const data = m.stored ? bytes : deflateRawSync(bytes);
    const flags = m.flags ?? 0x800;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(m.stored ? 0 : 8, 8);
    local.writeUInt32LE(m.crc ?? crc32(bytes), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(m.size ?? bytes.length, 22);
    local.writeUInt16LE(path.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(0x0314, 4);
    local.copy(central, 6, 4);
    central.writeUInt16LE(m.mode ?? 0, 40);
    central.writeUInt32LE(pos, 42);
    directory.push(central, path);
    chunks.push(local, path, data);
    pos += local.length + path.length + data.length;
    if (flags & 8) {
      const descriptor = Buffer.alloc(16);
      descriptor.writeUInt32LE(0x08074b50);
      local.copy(descriptor, 4, 14, 26);
      local.fill(0, 14, 26);
      chunks.push(descriptor);
      pos += descriptor.length;
    }
  }
  const index = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(members.length, 8);
  end.writeUInt16LE(members.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(pos, 16);
  return Buffer.concat([...chunks, index, end]);
}

it("reserves plain names, disambiguates duplicate basenames and reports unsupported or empty files", async () => {
  const bundle = new File(
    [
      zip(
        { name: "week/" },
        { name: "week/notes.txt", text: "é", flags: 8 },
        { name: "other/notes.txt", text: "next", stored: true },
        { name: "__MACOSX/week/._notes.txt", text: "metadata" },
        { name: ".hidden/private.pdf", text: "metadata" },
        { name: "images/figure.png", text: "image" },
        { name: "empty.pdf" },
        { name: "nested.zip", text: zip({ name: "inner.txt", text: "ignore" }) },
      ),
    ],
    "course.ZIP",
  );
  const { selected, skipped } = await selectFiles([
    bundle,
    new File(["first"], "notes.txt"),
    new File([zip()], "empty.zip"),
  ]);
  expect(selected.map((f) => f.name)).toEqual(["notes (2).txt", "notes (3).txt", "notes.txt"]);
  expect(await Promise.all(selected.map((f) => f.text()))).toEqual(["é", "next", "first"]);
  expect(skipped).toEqual([
    "._notes.txt",
    "private.pdf",
    "figure.png",
    "empty.pdf",
    "nested.zip",
    "empty.zip",
  ]);
});

it("preserves folder uploads with duplicate names and reserves existing suffixes", async () => {
  const { selected } = await selectFiles([
    new File(["A"], "intro.txt"),
    new File(["B"], "Intro.txt"),
    new File(["C"], "intro (2).txt"),
  ]);
  expect(selected.map((f) => f.name)).toEqual(["intro.txt", "Intro (3).txt", "intro (2).txt"]);
});

it.each<Member>([
  { name: "../file.txt" },
  { name: "one/../../file.txt" },
  { name: "one\\..\\file.txt" },
  { name: "C:/file.txt" },
  { name: "/file.txt" },
  { name: "host\0.txt" },
  { name: "link.txt", mode: 0xa1ff },
  { name: "encrypted.txt", flags: 1 },
  { name: "corrupt.txt", text: "data", crc: 0 },
  { name: "oversized.txt", size: 0x7fffffff },
  { name: "false-size.txt", text: "a".repeat(65536), size: 1 },
])("rejects unsafe ZIP member $name", async (m) => {
  await expect(selectFiles([new File([zip(m)], "course.zip")])).rejects.toThrow(CourseInputError);
});

it("checks the local filename, end record and streamed size against the directory", async () => {
  const data = zip({ name: "file.txt", text: "ok", flags: 8 });
  const descriptor = Buffer.from(data);
  descriptor.writeUInt32LE(0, descriptor.indexOf(Buffer.from("PK\x07\x08")) + 12);
  const local = Buffer.from(data);
  local[30] = 0;
  for (const bytes of [descriptor, local, data.subarray(0, -1)]) {
    await expect(selectFiles([new File([bytes], "file.zip")])).rejects.toThrow(CourseInputError);
  }
});

// Real PDF decoding on synthetic text. Keep the page numbers needed by
// the offline geometry replay without storing any binary fixtures.
function pdf(pages: string[]) {
  const ids = pages.map((_, i) => 4 + 2 * i);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${ids.map((id) => id + " 0 R").join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (const [i, page] of pages.entries()) {
    const text = page.replace(/[^ -~]/g, " ").replace(/[()\\]/g, "\\$&");
    const stream = `BT /F 10 Tf 10 20 Td (${text}) Tj ET\n`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /Resources << /Font << /F 3 0 R >> >> /MediaBox [0 0 1000 100] /Contents ${ids[i]! + 1} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    );
  }
  let result = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = result.length;
    result += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, "0") + " 00000 n \n";
  });
  return (
    result +
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${result.length}\n%%EOF\n`
  );
}

it("uploads a ZIP and loose file together, decodes PDF and UTF-8, confirms and saves", async () => {
  const { files, llm, replyCount } = geometryCourse();
  const app = new Hono();
  const writer = { checkAvailable: async () => {}, save: vi.fn(async () => {}) };
  mountUpload(app, { writer, embedder: null }, llm, await loadTunables());
  const headers = { Origin: "http://localhost" };
  const send = (body: FormData) =>
    app.request("/api/upload/course", { method: "POST", headers, body });
  const data = new FormData();
  data.append(
    "files",
    new Blob([
      zip(
        { name: "a/b/L2.pdf", text: pdf(files.second.pages) },
        { name: "papers/Exam.txt", text: files.paper.pages.join("\f") },
        { name: "Outline.txt", text: files.outline.pages.join("\f") },
        { name: "skip.bmp", text: "never send this" },
      ),
    ]),
    "bundle.zip",
  );
  data.append("files", new Blob([pdf(files.first.pages)]), "L1.pdf");

  const broken = new FormData();
  broken.append("files", new Blob(["ready"]), "one.txt");
  broken.append("files", new Blob([zip({ name: "bad.pdf", crc: 123 })]), "bad.zip");
  expect(await (await send(broken)).text()).toContain("ZIP");
  expect(llm.requests).toHaveLength(0);

  const invalid = new FormData();
  invalid.append(
    "files",
    new Blob([zip({ name: "bad.txt", text: Buffer.from([0xff]) })]),
    "bad.zip",
  );
  expect(await (await send(invalid)).text()).toContain("UTF-8");
  expect(llm.requests).toHaveLength(0);

  const reader = (await send(data)).body!.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const event = JSON.parse(new TextDecoder().decode(value));
    expect(event.error).toBeUndefined();
    if (event.step === "read") expect(event.skipped).toEqual(["skip.bmp"]);
    if (event.review) {
      expect(event.choices.map((c: { fileName: string }) => c.fileName)).toEqual([
        "L2.pdf",
        "Exam.txt",
        "Outline.txt",
        "L1.pdf",
      ]);
      const response = await app.request("/api/upload/review/" + event.review, {
        method: "POST",
        headers,
        body: JSON.stringify(event.choices),
      });
      expect(response.status).toBe(204);
    }
  }
  expect(JSON.stringify(llm.requests)).not.toMatch(/never send this|skip.bmp/);
  expect(llm.requests).toHaveLength(replyCount);
  expect(writer.save).toHaveBeenCalledOnce();
});
