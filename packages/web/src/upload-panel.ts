import { html } from "hono/html";

/** Development form for the local web adapter. Shared onboarding is #121. */
export function uploadPanel(ready: boolean) {
  return html`<section aria-labelledby="upload-title">
    <h2 id="upload-title">Add course material</h2>
    <p>Choose lectures, a syllabus and past papers as text-based PDFs or UTF-8 text files.</p>
    ${
      ready
        ? html`
            <p>
              Your configured model will receive names and text from every PDF and text file you
              select, including files in subfolders. Other file types are skipped. Calls may cost
              money. The first run also downloads a local embedding model. A saved course cannot be
              replaced here.
            </p>
            <p>
              This development app does not search online for a syllabus. If you omit it, check the
              outline inferred from your lectures before saving.
            </p>
            <form id="course">
              <fieldset id="selection">
                <legend>Select your material</legend>
                <label>Files <input type="file" multiple accept=".pdf,.txt" id="files" /></label>
                <label
                  >Or a folder <input type="file" webkitdirectory multiple id="folder"
                /></label>
                <button>Sort files</button>
              </fieldset>
            </form>
            <p role="status" id="progress"></p>
            <ul id="notices"></ul>
            <form id="review" hidden>
              <h3 tabindex="-1" id="review-title"></h3>
              <div id="rows"></div>
              <button>Confirm and continue</button>
              <button type="button" id="cancel">Cancel</button>
            </form>
            <a href="/" hidden id="refresh">View updated status</a>
            <noscript>Enable JavaScript to review files and see progress.</noscript>
            ${client}
          `
        : html`<p>Configure a language model and restart the local app to upload a course.</p>`
    }
  </section>`;
}

// Static script only. Show untrusted document names and model output as text.
const client = html`<script type="module">
  const get = (id) => document.getElementById(id);
  const progress = get("progress");
  const notices = get("notices");
  const review = get("review");
  const labels = {
    read: "Reading your files…",
    classify: "Sorting files…",
    syllabus: "Checking for a syllabus…",
    items: "Reading the lectures…",
    merge: "Checking for repeated ideas…",
    links: "Finding prerequisites…",
    validate: "Checking prerequisites…",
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
    progress.textContent = "Waiting for your confirmation.";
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
  }

  for (const [id, other] of [
    ["folder", "files"],
    ["files", "folder"],
  ]) {
    get(id).onchange = () => {
      get(other).value = "";
    };
  }
  get("course").onsubmit = async (e) => {
    e.preventDefault();
    notices.replaceChildren();
    const files = get("files").files.length ? get("files").files : get("folder").files;
    if (!files.length) {
      progress.textContent = "Choose files or a folder first.";
      return;
    }
    const data = new FormData();
    for (const file of files) data.append("files", file, file.name);
    get("selection").disabled = true;
    progress.textContent = "Uploading…";
    const controller = new AbortController();
    try {
      const reply = await fetch("/api/upload/course", {
        method: "POST",
        body: data,
        signal: controller.signal,
      });
      if (!reply.ok) {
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
            for (const message of event.warnings) addText(notices, "li", message);
            progress.textContent = event.warnings.length
              ? "Course saved with coverage gaps. Review the flagged entries in dev.json before using the map."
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
      progress.textContent = "Connection interrupted. Check the server status before trying again.";
    } finally {
      review.hidden = true;
      get("selection").disabled = !get("refresh").hidden;
    }
  };
</script>`;
