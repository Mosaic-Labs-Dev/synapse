import { html } from "hono/html";

/** Automatic first course (proposed ADR-0140). */
export function uploadPanel() {
  return html`
    <section class="sheet" id="upload" aria-label="Add course material" hidden>
      <form id="course">
        <fieldset id="selection">
          <label id="drop"
            >drop content
            <input class="picker" type="file" multiple accept=".pdf,.txt,.zip" id="files" />
          </label>
          <ul class="quiet" id="files-listed" aria-live="polite"></ul>
          <details class="quiet" id="selection-list" hidden>
            <summary id="file-count"></summary>
            <ul id="file-names" tabindex="0" aria-label="All selected files"></ul>
          </details>
          <label class="folder quiet"
            >Choose a folder
            <input class="picker" type="file" webkitdirectory multiple id="folder" />
          </label>
          <div class="quiet" id="approval" hidden>
            <label id="vision-choice" hidden>
              <input type="checkbox" id="vision" />
              <span
                >Read scans and diagrams. Send full PDFs to OpenAI.
                <span class="quiet">(optional)</span></span
              >
            </label>
            <button
              type="submit"
              class="next"
              aria-label="Next · Sort files and start studying"
              aria-description="Your AI provider receives file names, text, your introduction and study activity. Vanilla does not search online for a syllabus."
            >
              Next
            </button>
          </div>
        </fieldset>
      </form>
      <section id="waiting" hidden aria-labelledby="while">
        <p id="while" class="quiet">Building your knowledge graph…</p>
        <div id="upload-guide" hidden>
          <div id="request-tip">
            <h2 class="heading">Guide your tutor.</h2>
            <p>Tap the logo, tell the AI what you’d like next and press Enter.</p>
            <div class="examples">
              <button type="button">Start with a worked example.</button>
              <button type="button">I know the basics. Test me.</button>
            </div>
          </div>
          <div id="sound-tip" hidden>
            <h2 class="heading">Background music</h2>
            <p>Tap Sound to switch it on or off.</p>
          </div>
          <button type="button" class="next" id="guide-next">Next</button>
        </div>
        <div id="outline" hidden>
          <h2 class="heading">A first look at your course</h2>
          <p id="overview"></p>
        </div>
      </section>
      <p id="stopped" class="heading" tabindex="-1" hidden></p>
      <p role="status" id="progress" class="quiet"></p>
      <details class="quiet" id="details" hidden>
        <summary>Upload details</summary>
        <ul id="notices" tabindex="0"></ul>
      </details>
      <div id="retry-actions" hidden>
        <button type="button" class="quiet" id="change-files">Change files</button>
        <button type="submit" form="course" class="next" id="retry">Retry</button>
      </div>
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
  const waiting = get("waiting");
  const guide = get("upload-guide");
  const outline = get("outline");
  const stopped = get("stopped");
  const actions = get("retry-actions");
  let selection;
  let topics = [];
  function preparing(active, reset = false) {
    const changed = waiting.hidden === active;
    waiting.hidden = !active;
    progress.classList.toggle("spinning", active);
    if (changed)
      guide.dispatchEvent(new CustomEvent("vanilla:preview", { detail: { active, reset } }));
    outline.hidden = !active || !topics.length;
    if (!outline.hidden) {
      const shown = topics.slice(0, 3);
      if (shown.length < topics.length) shown.push(topics.length - shown.length + " more");
      get("overview").textContent = new Intl.ListFormat("en").format(shown);
    }
  }
  const notices = get("notices");
  const details = get("details");
  const labels = {
    read: "Reading your files…",
    classify: "Sorting files…",
    syllabus: "Checking for a syllabus…",
    items: "Finding key ideas…",
    merge: "Checking for repeated ideas…",
    links: "Finding prerequisites…",
    validate: "Checking connections…",
    infer: "Organising topics…",
    papers: "Checking past papers…",
    save: "Saving your course…",
  };
  const phases = {
    read: "reading your files",
    classify: "sorting your files",
    syllabus: "reading the syllabus",
    items: "finding key ideas",
    merge: "comparing topics",
    links: "finding prerequisites",
    validate: "checking connections",
    infer: "organising topics",
    papers: "reading past papers",
    save: "saving your course",
  };
  function addText(parent, tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  for (const [id, other] of [
    ["folder", "files"],
    ["files", "folder"],
  ]) {
    get(id).onchange = () => {
      get(other).value = "";
      selection = crypto.randomUUID();
      const files = get(id).files;
      const list = get("files-listed");
      list.replaceChildren();
      const all = get("selection-list");
      all.hidden = !files.length;
      all.open = false;
      get("file-count").textContent =
        files.length + (files.length === 1 ? " file selected" : " files selected");
      get("file-names").replaceChildren();
      for (const file of Array.from(files).slice(0, 3)) {
        const li = addText(list, "li", "");
        addText(
          li,
          "b",
          /\\.pdf$/i.test(file.name)
            ? "PDF"
            : /\\.txt$/i.test(file.name)
              ? "TXT"
              : /\\.zip$/i.test(file.name)
                ? "ZIP"
                : "Skip",
        );
        addText(li, "span", file.name).title = file.name;
      }
      all.ontoggle = () => {
        if (!all.open || get("file-names").childElementCount) return;
        const rows = document.createDocumentFragment();
        for (const file of files) addText(rows, "li", file.webkitRelativePath || file.name);
        get("file-names").append(rows);
      };
      get("recover").hidden = true;
      get("approval").hidden = !files.length;
      get("vision").checked = false;
      get("vision-choice").hidden = !Array.from(files).some((file) =>
        /\\.(pdf|zip)$/i.test(file.name),
      );
      progress.textContent = "";
      notices.replaceChildren();
      details.hidden = true;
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
  get("change-files").onclick = () => {
    actions.hidden = stopped.hidden = details.hidden = get("recover").hidden = true;
    progress.textContent = "";
    get("course").hidden = false;
    get("files").focus();
  };
  get("course").onsubmit = async (e) => {
    e.preventDefault();
    if (get("selection").disabled) return;
    const resuming = !actions.hidden;
    actions.hidden = stopped.hidden = true;
    let phase = "read";
    notices.replaceChildren();
    details.hidden = true;
    details.open = false;
    const files = get("files").files.length ? get("files").files : get("folder").files;
    if (!files.length) {
      progress.textContent = "Choose files or a folder first.";
      return;
    }
    get("recover").hidden = true;
    const data = new FormData();
    data.set("automatic", "yes");
    data.set("selection", selection);
    const profile = get("intro").value.trim();
    if (profile) data.set("profile", profile);
    if (get("vision").checked) data.set("vision", "yes");
    for (const file of files) data.append("files", file, file.name);
    get("selection").disabled = true;
    get("course").hidden = true;
    topics = [];
    get("overview").textContent = "";
    preparing(true, !resuming);
    progress.textContent = resuming ? "Resuming…" : "Uploading…";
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
          if (event.step && Object.hasOwn(labels, event.step)) {
            phase = event.step;
            progress.textContent = labels[phase];
          }
          if (event.progress && labels[event.progress]) {
            progress.textContent =
              labels[event.progress] + " " + event.completed + " of " + event.total;
          }
          if (event.overview?.length) {
            topics = event.overview;
            preparing(true);
          }
          for (const name of event.skipped ?? []) addText(notices, "li", "Skipped " + name);
          if (event.unreadable) addText(notices, "li", "Couldn’t read " + event.unreadable);
          if (event.review) throw new Error("Reopen Vanilla to update the uploader.");
          if (event.error) {
            preparing(false);
            progress.textContent = event.error;
            return;
          }
          if (event.done) {
            preparing(false);
            get("intro").value = "";
            for (const message of event.warnings) addText(notices, "li", message);
            const hasNotes = notices.childElementCount > 0;
            details.hidden = !hasNotes;
            progress.textContent = event.unchecked
              ? event.unchecked === 1
                ? "One page has no matching study material."
                : event.unchecked + " pages have no matching study material."
              : "Your course is ready.";
            const next = get("refresh");
            next.hidden = false;
            const editing =
              !!get("note").value.trim() ||
              get("note").parentElement.contains(document.activeElement);
            // The learner requested study on submit. Don't interrupt an
            // unfinished request or hide skipped material.
            if (!editing && !hasNotes) next.click();
            else if (!editing) next.focus();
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
      preparing(false);
      details.hidden = !notices.childElementCount;
      get("selection").disabled = !get("refresh").hidden;
      if (get("refresh").hidden) {
        stopped.textContent = "Paused while " + phases[phase] + ".";
        stopped.hidden = actions.hidden = false;
        if (!get("settings").contains(document.activeElement)) stopped.focus();
      }
    }
  };
</script>`;
