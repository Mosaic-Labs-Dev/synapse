"""Offline, synthetic controls for #360. Run from the repository root after npm ci."""

import io
import json
import subprocess

import fitz
import pypdfium2
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader, PdfWriter
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

# First column is the complete text drawn. Second differs in one meaningful detail.
PAIRS = [
    ("Rate = -5 m/s", "Rate = 5 m/s"),
    ("Mass = 2.5 kg", "Mass = 25 kg"),
    ("Change = −0.8 K", "Change = 0.8 K"),
    ("Limit = 0.03 A", "Limit = 003 A"),
    ("Bound x ≤ 7", "Bound x < 7"),
    ("Count = 36", "Count = 38"),
    ("Time = 8 ms", "Time = 8 s"),
    ("Force = 6 N", "Force = 9 N"),
]


def make_pdf():
    data = io.BytesIO()
    canvas = Canvas(data, pagesize=(540, 90), invariant=True)
    font = ImageFont.truetype("DejaVuSans.ttf", size=42)
    for index, (text, _) in enumerate(PAIRS):
        if index in (0, 4):
            canvas.drawString(12, 20, "Text divider")
            canvas.showPage()
        page = Image.new("RGB", (1080, 180), "white")
        ImageDraw.Draw(page).text((42, 55), text, font=font, fill="black")
        canvas.drawImage(ImageReader(page), 0, 0, width=540, height=90)
        canvas.showPage()
    canvas.save()
    return data.getvalue()


def ocr(image):
    png = io.BytesIO()
    image.save(png, "PNG")
    return subprocess.check_output(
        ["tesseract", "stdin", "stdout", "-l", "eng", "--psm", "7"],
        input=png.getvalue(),
    ).decode().strip()


def read_pages(pdf, subset, numbers):
    with fitz.open(stream=pdf, filetype="pdf") as full:
        first = [ocr(full[n - 1].get_pixmap(matrix=fitz.Matrix(2, 2)).pil_image())
                 for n in numbers]
    second = []
    with pypdfium2.PdfDocument(subset) as selected:
        for idx in range(len(selected)):
            page = selected[idx]
            bitmap = page.render(scale=2)
            second.append(ocr(bitmap.to_pil()))
            bitmap.close()
            page.close()
    return first, second


MATCH = """
import { quoteAppears } from './packages/core/src/extraction/lecture-items.ts'
import { readFileSync } from 'node:fs'
const { pairs, numbers, pages, readings } = JSON.parse(readFileSync(0, 'utf8'))
for (const [route, texts] of Object.entries(readings)) {
  const doc = { name: 'synthetic.pdf', pages: pages.slice() }
  numbers.forEach((n, i) => { doc.pages[n - 1] = texts[i] })
  const ids = predicate => numbers.filter((n, i) => predicate(n, i))
  const rejected = ids((n, i) => !quoteAppears(pairs[i][0], [n], doc))
  const accepted = ids((n, i) => quoteAppears(pairs[i][1], [n], doc))
  const wrongPage = ids((n, i) => quoteAppears(pairs[i][0], [1], doc))
  console.log(JSON.stringify({route, rejected, accepted, wrongPage}))
}
"""


def main():
    pdf = make_pdf()
    reader = PdfReader(io.BytesIO(pdf))
    pages = [p.extract_text().strip() for p in reader.pages]
    numbers = [n for n, text in enumerate(pages, 1) if not text]
    assert numbers == [2, 3, 4, 5, 7, 8, 9, 10]
    writer = PdfWriter()
    for n in numbers:
        writer.add_page(reader.pages[n - 1])
    selected = io.BytesIO()
    writer.write(selected)
    first, second = read_pages(pdf, selected.getvalue(), numbers)
    references = [a for a, _ in PAIRS]
    assert len(first) == len(second) == len(references)
    for n, ref, a, b in zip(numbers, references, first, second, strict=True):
        print(n, repr(ref), repr(a), repr(b), flush=True)
    readings = {"empty": [""] * len(numbers), "reference": references,
                "full": first, "subset": second}
    payload = dict(pairs=PAIRS, numbers=numbers, pages=pages, readings=readings)
    subprocess.run(["node", "--import", "tsx", "--input-type=module", "-e", MATCH],
                   input=json.dumps(payload), text=True, check=True)


if __name__ == "__main__":
    main()
