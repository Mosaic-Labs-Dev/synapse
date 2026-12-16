import { html } from "hono/html";

/** Same first-course contract as the development uploader (ADR-0085). */
export function uploadPanel() {
  return html`
    <section class="sheet" id="upload" aria-label="Add course material" hidden>
      <form id="course">
        <fieldset id="selection">
          <label id="drop"
            >drop content
            <input class="picker" type="file" multiple accept=".pdf,.txt" id="files" />
          </label>
          <ul class="quiet" id="files-listed" aria-live="polite"></ul>
          <label class="folder quiet"
            >Choose a folder
            <input class="picker" type="file" webkitdirectory multiple id="folder" />
          </label>
          <div class="quiet" id="approval" hidden>
            <p>
              Next sends PDF and text file names and contents to your model, including subfolders.
              Charges may apply. Other files are skipped.
            </p>
            <p>
              Vanilla does not search online for a syllabus. Check any inferred outline. Comparing
              lectures may download a local model. A saved course cannot be replaced here.
            </p>
            <button type="submit" class="next" aria-label="Next · Sort files">Next</button>
          </div>
        </fieldset>
      </form>
      <p role="status" id="progress" class="quiet"></p>
      <form id="walkthrough" hidden autocomplete="off">
        <label for="sample-answer">Example · How many bits are in one byte?</label>
        <div class="entry" id="sample-entry">
          <textarea
            id="sample-answer"
            rows="1"
            placeholder="Try an answer"
            enterkeyhint="next"
          ></textarea>
        </div>
        <p id="sample-result" role="status" hidden></p>
        <p id="sample-guide" class="quiet" hidden>
          Open the logo to guide your next activity. Press Enter to queue your request.
        </p>
        <button type="submit" class="next" id="sample-next">Next</button>
      </form>
      <ul class="quiet" id="notices"></ul>
      <form id="review" hidden>
        <h2 tabindex="-1" id="review-title"></h2>
        <div id="rows"></div>
        <div class="actions">
          <button type="button" id="cancel">Cancel</button>
          <button class="next" type="submit" aria-label="Next · Confirm and continue">Next</button>
        </div>
      </form>
      <a href="/" class="quiet" hidden id="recover">Reopen Vanilla</a>
      <a href="/" class="next" hidden id="refresh">Next</a>
      ${client}
    </section>
  `;
}

// Static script only. Show untrusted document names and model output as text.
const client = html`<script type="module">
  const get = (id) => document.getElementById(id);
  const progress = get("progress");
  const notices = get("notices");
  const review = get("review");
  // This optional example never submits to a host. Reviews interrupt it,
  // and a completed or failed upload discards it without recording a mark.
  const sample = get("walkthrough");
  const field = get("sample-answer");
  const result = get("sample-result");
  function pauseSample() {
    field.dispatchEvent(new Event("vanilla:pause"));
    sample.hidden = true;
  }
  function showSample() {
    sample.hidden = false;
    if (result.hidden) field.focus();
  }
  function resetSample() {
    pauseSample();
    field.value = "";
    field.style.height = "";
    result.textContent = "";
    result.hidden = get("sample-guide").hidden = true;
    get("sample-entry").hidden = get("sample-next").hidden = false;
  }
  sample.onsubmit = (e) => {
    e.preventDefault();
    if (sample.hidden || !result.hidden) return;
    if (!field.value.trim()) return field.focus();
    field.dispatchEvent(new Event("vanilla:pause"));
    const correct = /^(8|eight)(\\s+bits?)?[.!]?$/i.test(field.value.trim());
    result.textContent = correct ? "✓" : "One byte contains 8 bits.";
    get("sample-entry").hidden = get("sample-next").hidden = true;
    result.hidden = get("sample-guide").hidden = false;
  };
  field.onkeydown = (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.repeat) return;
    event.preventDefault();
    sample.requestSubmit();
  };

  const labels = {
    read: "Reading your files…",
    classify: "Sorting files…",
    syllabus: "Checking for a syllabus…",
    items: "Reading the lectures…",
    merge: "Checking for repeated ideas…",
    links: "Finding prerequisites…",
    validate: "Checking the outline and prerequisites…",
    papers: "Checking past papers…",
    save: "Saving your course…",
  };
  const kinds = {
    lecture: "Lecture",
    syllabus: "Syllabus",
    "past-paper": "Past paper",
    other: "Exclude",
    supervision: "Supervision (unsupported)",
    "mark-scheme": "Mark scheme (unsupported)",
  };

  function addText(parent, tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  function fileRow(file) {
    const box = document.createElement("fieldset");
    get("rows").append(box);
    addText(box, "legend", file.fileName);
    const kind = document.createElement("select");
    for (const [value, label] of Object.entries(kinds)) kind.add(new Option(label, value));
    kind.value = file.kind;
    addText(box, "label", "File type ").append(kind);
    const detail = addText(box, "label", "");
    const input = document.createElement("input");
    input.type = "number";
    function update() {
      const paper = kind.value === "past-paper";
      const lecture = kind.value === "lecture";
      detail.hidden = !paper && !lecture;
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
    });
  }

  async function confirmReview(event) {
    pauseSample();
    get("rows").replaceChildren();
    get("review-title").textContent = event.choices
      ? "Check how your files were sorted"
      : "Check the inferred syllabus";
    const edits = event.choices?.map(fileRow);
    if (event.topics)
      addText(
        get("rows"),
        "p",
        "These topics come from your lectures. No online syllabus search was run.",
      );
    for (const gap of event.gaps ?? []) addText(get("rows"), "p", gap.message);
    for (const topic of event.topics ?? []) addText(get("rows"), "p", topic);
    progress.textContent = "";
    review.hidden = false;
    get("review-title").focus();
    const answer = await new Promise((resolve) => {
      review.onsubmit = (e) => {
        e.preventDefault();
        resolve(edits ? edits.map((read) => read()) : true);
      };
      get("cancel").onclick = () => resolve(null);
    });
    review.hidden = true;
    progress.textContent = "Sending your choice…";
    const reply = await fetch("/api/upload/review/" + event.review, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(answer),
    });
    if (!reply.ok) throw new Error("Review expired");
    if (answer !== null) showSample();
  }

  for (const [id, other] of [
    ["folder", "files"],
    ["files", "folder"],
  ]) {
    get(id).onchange = () => {
      get(other).value = "";
      const files = get(id).files;
      const list = get("files-listed");
      list.replaceChildren();
      for (const file of files) {
        const li = addText(list, "li", "");
        addText(
          li,
          "b",
          /\\.pdf$/i.test(file.name) ? "PDF" : /\\.txt$/i.test(file.name) ? "TXT" : "Skip",
        );
        addText(li, "span", file.name);
      }
      get("recover").hidden = true;
      get("approval").hidden = !files.length;
      progress.textContent = "";
      notices.replaceChildren();
    };
  }
  const drop = get("drop");
  drop.ondragover = (event) => {
    event.preventDefault();
    drop.classList.add("drag");
  };
  drop.ondragleave = () => drop.classList.remove("drag");
  drop.ondrop = (event) => {
    event.preventDefault();
    drop.classList.remove("drag");
    if (get("selection").disabled || !event.dataTransfer.files.length) return;
    get("files").files = event.dataTransfer.files;
    get("files").onchange();
  };
  get("course").onsubmit = async (e) => {
    e.preventDefault();
    if (get("selection").disabled) return;
    notices.replaceChildren();
    const files = get("files").files.length ? get("files").files : get("folder").files;
    if (!files.length) {
      progress.textContent = "Choose files or a folder first.";
      return;
    }
    get("recover").hidden = true;
    const data = new FormData();
    for (const file of files) data.append("files", file, file.name);
    get("selection").disabled = true;
    get("course").hidden = true;
    progress.textContent = "Uploading…";
    showSample();
    const controller = new AbortController();
    try {
      const reply = await fetch("/api/upload/course", {
        method: "POST",
        body: data,
        signal: controller.signal,
      });
      if (!reply.ok) {
        if (reply.status === 409) get("recover").hidden = false;
        progress.textContent = await reply.text();
        return;
      }
      const lines = reply.body.pipeThrough(new TextDecoderStream());
      let buffer = "";
      for await (const chunk of lines) {
        buffer += chunk;
        const events = buffer.split("\\n");
        buffer = events.pop();
        for (const line of events) {
          const event = JSON.parse(line);
          if (event.step) progress.textContent = labels[event.step];
          for (const name of event.skipped ?? []) addText(notices, "li", "Skipped " + name);
          if (event.review) await confirmReview(event);
          if (event.error) {
            progress.textContent = event.error;
            return;
          }
          if (event.done) {
            // Expose the next step only after all sample state is gone.
            resetSample();
            for (const message of event.warnings) addText(notices, "li", message);
            progress.textContent = event.warnings.length
              ? "Some material was missed. Check the gaps above before continuing."
              : "Your course is saved.";
            get("refresh").hidden = false;
            get("refresh").focus();
            return;
          }
        }
      }
      throw new Error("Interrupted");
    } catch {
      controller.abort();
      get("recover").hidden = false;
      progress.textContent =
        "Connection interrupted. Reopen to check whether the course was saved.";
    } finally {
      if (!sample.hidden) resetSample();
      review.hidden = true;
      get("selection").disabled = !get("refresh").hidden;
      get("course").hidden = !get("refresh").hidden;
      if (get("refresh").hidden) get("files").focus();
    }
  };
</script>`;
