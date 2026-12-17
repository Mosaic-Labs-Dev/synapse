import { describe, expect, it } from "vitest";
import { pdfDocument } from "../src/pdf.js";

// A two-page PDF. Page 1 has text; page 2 is blank, as a scanned page is to a
// text reader, unless `secondHasText`.
function twoPagePdf(secondHasText = false): Uint8Array {
  const text = "BT /F1 24 Tf 72 100 Td (Hello) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 5 0 R /Resources << /Font << /F1 6 0 R >> >> >>",
    secondHasText
      ? "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 5 0 R /Resources << /Font << /F1 6 0 R >> >> >>"
      : "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

describe("pdfDocument", () => {
  it("renders pages without text to PNG images and leaves text pages as text", async () => {
    const doc = await pdfDocument("scan.pdf", twoPagePdf());
    expect(doc.pages[0]).toContain("Hello");
    expect(doc.pages[1]!.trim()).toBe("");
    expect(doc.pageImages?.[0]).toBeNull();
    const image = doc.pageImages?.[1];
    expect(image?.mediaType).toBe("image/png");
    // PNG signature.
    expect(Buffer.from(image!.data, "base64").subarray(0, 4).toString("hex")).toBe("89504e47");
  });

  it("adds no images when every page has text", async () => {
    const doc = await pdfDocument("notes.pdf", twoPagePdf(true));
    expect(doc.pages).toEqual(["Hello", "Hello"]);
    expect(doc.pageImages).toBeUndefined();
  });
});
