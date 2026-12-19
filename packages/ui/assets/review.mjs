/** The upload's review step (#121, ADR-0044, ADR-0064), shared by both apps.
 * Renders one review event into `rows` and returns its title and a reader for
 * the student's answer. The host supplies the event and sends the answer back.
 * Document names, gap messages and topics are untrusted: they are only ever
 * set as text. */
const kinds = {
  lecture: "Lecture",
  syllabus: "Syllabus",
  "past-paper": "Past paper",
  other: "Exclude",
  supervision: "Supervision (unsupported)",
  "mark-scheme": "Mark scheme (unsupported)",
};

// ADR-0044: ask about each past paper, with neither choice preselected (C30).
// A paper left unanswered is kept out of practice until the student chooses.
const reservations = {
  timed: "Save for timed conditions",
  practice: "Allow direct practice",
};

/**
 * @param rows the element that holds the review's fields; its children are replaced
 * @param event `{ choices, gaps }` to confirm how files were sorted, `{ topics }`
 *   to confirm an inferred syllabus, or `{ guesses, items }` to check the items
 *   the model guessed for past-paper parts it could not tag (#539)
 * @returns `{ title, read }`: `read()` gives the corrected choices, one item ID
 *   (or null for no item) per guess, or `true`
 */
export function renderReview(rows, event) {
  const doc = rows.ownerDocument;
  rows.replaceChildren();
  function addText(parent, tag, text) {
    const el = doc.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  let rowCount = 0;
  function reservationChoice(box, current) {
    const group = doc.createElement("fieldset");
    group.className = "reservation";
    addText(group, "legend", "Timed revision");
    const name = "reservation-" + rowCount;
    const radios = Object.entries(reservations).map(([value, label]) => {
      const radio = doc.createElement("input");
      radio.type = "radio";
      radio.name = name;
      radio.value = value;
      radio.checked = current === value;
      addText(group, "label", "").append(radio, " " + label);
      return radio;
    });
    addText(group, "p", "Not chosen yet: kept out of practice until you choose.").className =
      "quiet";
    box.append(group);
    return { group, value: () => radios.find((r) => r.checked)?.value ?? null };
  }
  function fileRow(file) {
    rowCount += 1;
    const box = doc.createElement("fieldset");
    rows.append(box);
    addText(box, "legend", file.fileName);
    const kind = doc.createElement("select");
    for (const [value, label] of Object.entries(kinds)) {
      const option = doc.createElement("option");
      option.value = value;
      option.textContent = label;
      kind.append(option);
    }
    kind.value = file.kind;
    addText(box, "label", "File type ").append(kind);
    const detail = addText(box, "label", "");
    const input = doc.createElement("input");
    input.type = "number";
    const reservation = reservationChoice(box, file.reservation ?? null);
    function update() {
      const paper = kind.value === "past-paper";
      const lecture = kind.value === "lecture";
      detail.hidden = !paper && !lecture;
      reservation.group.hidden = !paper;
      detail.textContent = paper ? "Exam year " : "Lecture number ";
      detail.append(input);
      input.required = paper;
      input.value = paper ? (file.year ?? "") : (file.number ?? "");
      kind.setCustomValidity(
        ["supervision", "mark-scheme"].includes(kind.value)
          ? "Exclude this file or correct its type."
          : "",
      );
    }
    update();
    kind.onchange = update;
    return () => ({
      fileName: file.fileName,
      kind: kind.value,
      year: kind.value === "past-paper" ? input.valueAsNumber : null,
      number: kind.value === "lecture" && input.value ? input.valueAsNumber : null,
      reservation: kind.value === "past-paper" ? reservation.value() : null,
    });
  }

  // #539: each guess starts on the model's item. The student keeps it, picks
  // another item, or picks no item, which leaves the part out of the marks.
  function guessRow(guess) {
    const box = doc.createElement("fieldset");
    rows.append(box);
    addText(box, "legend", guess.fileName + " " + guess.partId);
    addText(box, "p", guess.text);
    const item = doc.createElement("select");
    for (const { id, label } of [{ id: "", label: "No item fits" }, ...event.items]) {
      const option = doc.createElement("option");
      option.value = id;
      option.textContent = label;
      item.append(option);
    }
    item.value = guess.itemId;
    addText(box, "label", "Topic (guessed) ").append(item);
    return () => item.value || null;
  }

  if (event.guesses) {
    addText(
      rows,
      "p",
      "These exam parts matched no topic, so a topic was guessed for each. Check them.",
    );
    const answers = event.guesses.map(guessRow);
    return {
      title: "Check the guessed exam topics",
      read: () => answers.map((read) => read()),
    };
  }
  const edits = event.choices?.map(fileRow);
  if (event.topics)
    addText(rows, "p", "These topics come from your lectures. No online syllabus search was run.");
  for (const gap of event.gaps ?? []) addText(rows, "p", gap.message);
  for (const topic of event.topics ?? []) addText(rows, "p", topic);
  return {
    title: event.choices ? "Check how your files were sorted" : "Check the inferred syllabus",
    read: () => (edits ? edits.map((read) => read()) : true),
  };
}
