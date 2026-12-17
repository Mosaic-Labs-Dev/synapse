// The shared upload review step (#121): sorting corrections and timed-revision choices.
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
// @ts-expect-error The browser module ships without type declarations.
import { renderReview } from "../assets/review.mjs";

/* eslint-disable @typescript-eslint/no-explicit-any */
function setup(event: object) {
  const dom = new JSDOM(
    `<!doctype html><html lang="en"><body><form><div id="rows"></div></form></body></html>`,
  );
  const window = dom.window as any;
  const rows = window.document.getElementById("rows");
  const review = renderReview(rows, event);
  const boxes = () => [...rows.querySelectorAll(":scope > fieldset")] as any[];
  const change = (select: any, value: string) => {
    select.value = value;
    select.dispatchEvent(new window.Event("change"));
  };
  return { window, rows, review, boxes, change };
}

const choices = [
  { fileName: "L1.pdf", kind: "lecture", number: 1, year: null },
  { fileName: "2024.pdf", kind: "past-paper", number: null, year: 2024 },
  { fileName: "2025.pdf", kind: "past-paper", number: null, year: 2025 },
  { fileName: "notes.txt", kind: "other", number: null, year: null },
];

describe("file review", () => {
  it("returns the choices unchanged when confirmed as sorted, with no paper choice preselected", () => {
    const { review, rows } = setup({ choices, gaps: [] });
    expect(review.title).toBe("Check how your files were sorted");
    expect(rows.querySelectorAll('input[type="radio"]:checked')).toHaveLength(0);
    expect(review.read()).toEqual(choices.map((c) => ({ ...c, reservation: null })));
  });

  it("shows the timed-revision choice for past papers only, and keeps each paper's choice apart", () => {
    const { review, boxes } = setup({ choices, gaps: [] });
    const groups = boxes().map((box) => box.querySelector(".reservation"));
    expect(groups.map((g) => g.hidden)).toEqual([true, false, false, true]);
    groups[1].querySelector('input[value="timed"]').checked = true;
    groups[2].querySelector('input[value="practice"]').checked = true;
    const read = review.read();
    expect(read[1].reservation).toBe("timed");
    expect(read[2].reservation).toBe("practice");
    expect(groups[1].querySelector("legend").textContent).toBe("Timed revision");
  });

  it("applies corrections to type, year and lecture number, including to and from past paper", () => {
    const { review, boxes, change } = setup({ choices, gaps: [] });
    const [lecture, paper, , other] = boxes();
    // A paper reclassified as a lecture drops its year and any timed choice.
    paper.querySelector('input[value="timed"]').checked = true;
    change(paper.querySelector("select"), "lecture");
    paper.querySelector('input[type="number"]').value = "3";
    // A file reclassified as a paper gets the choice and needs a year.
    change(other.querySelector("select"), "past-paper");
    const year = other.querySelector('input[type="number"]');
    expect(year.required).toBe(true);
    expect(other.querySelector(".reservation").hidden).toBe(false);
    year.value = "2023";
    lecture.querySelector('input[type="number"]').value = "2";
    expect(review.read()).toEqual([
      { fileName: "L1.pdf", kind: "lecture", number: 2, year: null, reservation: null },
      { fileName: "2024.pdf", kind: "lecture", number: 3, year: null, reservation: null },
      { fileName: "2025.pdf", kind: "past-paper", number: null, year: 2025, reservation: null },
      { fileName: "notes.txt", kind: "past-paper", number: null, year: 2023, reservation: null },
    ]);
  });

  it("keeps a supplied choice, and flags unsupported kinds", () => {
    const { review, boxes, change } = setup({
      choices: [{ ...choices[1], reservation: "practice" }],
      gaps: [],
    });
    expect(review.read()[0].reservation).toBe("practice");
    const select = boxes()[0].querySelector("select");
    change(select, "mark-scheme");
    expect(select.validationMessage).toBe("Exclude this file or correct its type.");
  });

  it("shows file names, gaps and topics as text only", () => {
    const { rows, review } = setup({
      choices: [{ ...choices[0], fileName: "<b>L1</b>.pdf" }],
      gaps: [{ message: "<i>Lecture 2</i> is missing" }],
    });
    expect(rows.querySelector("b, i")).toBeNull();
    expect(rows.textContent).toContain("<b>L1</b>.pdf");
    expect(rows.textContent).toContain("<i>Lecture 2</i> is missing");
    expect(review.read()).toHaveLength(1);
    const syllabus = setup({ topics: ["Areas", "<script>x</script>"] });
    expect(syllabus.review.title).toBe("Check the inferred syllabus");
    expect(syllabus.rows.querySelector("script")).toBeNull();
    expect(syllabus.review.read()).toBe(true);
  });
});

describe("guessed tag review (#539)", () => {
  const event = {
    guesses: [
      { fileName: "2024.pdf", partId: "Q1(a)", text: "Find the <b>area</b>.", itemId: "area" },
      { fileName: "2024.pdf", partId: "Q2", text: "Find the volume.", itemId: "area" },
    ],
    items: [
      { id: "area", label: "Area of a rectangle" },
      { id: "volume", label: "Volume of a cuboid" },
    ],
  };

  it("starts each part on the guessed topic and returns the student's answers in order", () => {
    const { review, boxes, change } = setup(event);
    expect(review.title).toBe("Check the guessed exam topics");
    const selects = boxes().map((box) => box.querySelector("select"));
    expect(selects.map((s) => s.value)).toEqual(["area", "area"]);
    expect(review.read()).toEqual(["area", "area"]);
    change(selects[0], "");
    change(selects[1], "volume");
    expect(review.read()).toEqual([null, "volume"]);
  });

  it("labels each part as guessed and sets untrusted text as text only", () => {
    const { rows, boxes } = setup(event);
    expect(boxes()[0].querySelector("legend").textContent).toBe("2024.pdf Q1(a)");
    expect(boxes()[0].textContent).toContain("Topic (guessed)");
    expect(boxes()[0].textContent).toContain("No item fits");
    expect(rows.querySelector("b")).toBeNull();
    expect(boxes()[0].querySelector("p").textContent).toBe("Find the <b>area</b>.");
  });
});
