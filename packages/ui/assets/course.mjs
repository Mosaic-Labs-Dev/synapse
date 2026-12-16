import { showFigure } from "./figure.mjs";
/** Host supplies local media and the request functions. No browser storage or model access. */
export function mountCourse(root, host) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const get = (id) => root.querySelector("#" + id);
  const settings = get("settings");
  const welcome = get("welcome");
  const examples = get("examples");
  const sound = get("sound");
  const note = get("note");
  const answer = get("answer");
  const question = get("question");
  const next = get("next");
  const message = get("message");
  const notice = get("notice");
  const { audio } = host;
  const events = new win.AbortController();
  const listen = (element, type, fn) =>
    element.addEventListener(type, fn, { signal: events.signal });
  const working = mountWorking(get, listen, win);
  let screen;
  let current = { mode: "load" };
  let renderedVisual;
  let queued = "";
  let startedAt;
  let stopSpeech;
  let timer;

  function resize(field) {
    field.style.height = "auto";
    field.style.height = field.scrollHeight + "px";
  }
  function focus(element) {
    element.focus({ preventScroll: true });
  }
  function stopListening() {
    stopSpeech?.();
    notice.textContent = "";
  }
  function show(name) {
    stopListening();
    if (screen) screen.hidden = true;
    screen = get(name);
    screen.classList.add("reveal");
    screen.hidden = false;
    settings.hidden = name === "welcome";
    settings.open = false;
    win.scrollTo(0, 0);
  }
  function enter(event) {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.repeat) return;
    event.preventDefault();
    if (event.target === get("intro")) {
      play(false);
      startUpload();
    } else if (event.target === answer) advance();
    else if (event.target === note) {
      queued = note.value.trim();
      note.value = "";
      note.placeholder = queued ? "Request queued for next activity" : "What should we do next?";
      if (root.dataset.tour === "request") advanceGuide();
      else settings.open = false;
      focus(settings.querySelector("summary"));
    }
  }

  for (const img of root.querySelectorAll("img.logo")) {
    img.onerror = () => {
      const label = doc.createElement("span");
      label.textContent = img.alt;
      img.replaceWith(label);
    };
    img.src = host.logo;
  }

  // Never start cloud dictation or download a language pack. Only an explicit tap
  // can request a local microphone. Keyboard input remains available throughout.
  for (const field of root.querySelectorAll("textarea")) {
    const mic = doc.createElement("button");
    mic.type = "button";
    mic.className = "mic";
    mic.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 10.5a7 7 0 0 0 14 0M12 17.5V22M9 22h6"/></svg>';
    mic.setAttribute("aria-label", "Dictate on this device");
    mic.title = "Dictate on this device";
    mic.setAttribute("aria-pressed", "false");
    field.after(mic);
    listen(field, "keydown", enter);
    listen(field, "vanilla:pause", () => {
      if (mic.getAttribute("aria-pressed") === "true") stopListening();
    });
    listen(field, "input", () => {
      stopListening();
      resize(field);
    });
    listen(mic, "click", () => {
      const wasActive = mic.getAttribute("aria-pressed") === "true";
      stopListening();
      if (wasActive || field.readOnly) return;
      const Speech = win.SpeechRecognition ?? win.webkitSpeechRecognition;
      const unavailable = () => {
        stopListening();
        notice.textContent = "Local dictation unavailable. Try your keyboard microphone.";
        focus(field);
      };
      try {
        if (!Speech) return unavailable();
        const rec = new Speech();
        if (!("processLocally" in rec)) return unavailable();
        rec.processLocally = true;
        if (!rec.processLocally) return unavailable();
        const end = () => {
          rec.onresult = rec.onend = rec.onerror = null;
          mic.setAttribute("aria-pressed", "false");
          stopSpeech = undefined;
          try {
            rec.abort();
          } catch {
            /* The browser may already have stopped. */
          }
        };
        stopSpeech = end;
        rec.onend = end;
        rec.onerror = unavailable;
        rec.onresult = (event) => {
          const words = event.results[0][0].transcript;
          field.setRangeText(words, field.selectionStart, field.selectionEnd, "end");
          end();
          resize(field);
          focus(field);
        };
        mic.setAttribute("aria-pressed", "true");
        rec.start();
      } catch {
        unavailable();
      }
    });
  }
  listen(win, "resize", () => {
    for (const field of root.querySelectorAll("textarea")) if (field.clientWidth) resize(field);
  });
  listen(win, "pagehide", stopListening);
  // The guide borrows the actual controls. It can never extend an upload,
  // open the keyboard on its own or spend a request.
  let previewing = false;
  const guide = get("upload-guide");
  let advanceGuide;
  if (guide) {
    const suggestions = [...guide.querySelectorAll(".examples button")];
    const proceed = get("guide-next");
    let suggested;
    let stage;
    let timeout;
    function pause() {
      win.clearTimeout(timeout);
    }
    function hideGuide() {
      pause();
      delete root.dataset.tour;
      guide.hidden = true;
      if (previewing && !note.parentElement.contains(doc.activeElement)) settings.open = false;
      previewing = false;
    }
    function spotlight() {
      pause();
      if (!stage || get("waiting").hidden) return hideGuide();
      guide.hidden = false;
      root.dataset.tour = stage;
      get("request-tip").hidden = stage !== "request";
      get("sound-tip").hidden = stage !== "sound";
      previewing = true;
      settings.open = true;
      reflectSound();
      if (
        !guide.contains(doc.activeElement) &&
        !settings.contains(doc.activeElement) &&
        !win.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        // Three opening beats for the request and its examples, two for sound.
        timeout = win.setTimeout(advanceGuide, stage === "request" ? 8100 : 5400);
      }
    }
    advanceGuide = () => {
      if (guide.hidden) return;
      stage = stage === "request" ? "sound" : undefined;
      spotlight();
    };
    listen(guide, "vanilla:preview", ({ detail }) => {
      stage = detail.reset ? "request" : undefined;
      if (detail.active) spotlight();
      else hideGuide();
    });
    listen(proceed, "click", advanceGuide);
    listen(guide, "focusin", pause);
    listen(settings, "focusin", pause);
    listen(settings, "pointerdown", pause);
    listen(win, "pagehide", pause);
    listen(doc, "keydown", (event) => {
      if (!guide.hidden && event.key === "Escape" && !event.isComposing) {
        stage = undefined;
        hideGuide();
      }
    });
    for (const button of suggestions) {
      listen(button, "click", () => {
        if (guide.hidden || get("waiting").hidden) return;
        pause();
        stopListening();
        settings.open = true;
        if (!note.value || suggested === note.value) {
          suggested = button.textContent.trim();
          note.value = suggested;
        }
        resize(note);
        focus(note);
      });
    }
    listen(note, "input", () => {
      suggested = undefined;
      pause();
    });
    events.signal.addEventListener("abort", hideGuide);
  }
  listen(settings, "toggle", () => {
    stopListening();
    if (settings.open) {
      resize(note);
      if (!previewing) focus(note);
    } else if (previewing && guide && !guide.hidden) {
      advanceGuide();
    } else previewing = false;
  });
  function dismiss(event) {
    if (guide && !guide.hidden) {
      if (
        event.type === "pointerdown" &&
        !settings.contains(event.target) &&
        !guide.contains(event.target)
      )
        advanceGuide();
      return;
    }
    if (settings.open && !settings.contains(event.target)) settings.open = false;
  }
  listen(doc, "pointerdown", dismiss);
  listen(doc, "focusin", dismiss);
  listen(settings, "keydown", (event) => {
    if (event.key === "Escape" && !event.isComposing) {
      event.preventDefault();
      settings.open = false;
      focus(settings.querySelector("summary"));
    }
  });

  function reflectSound() {
    sound.setAttribute("aria-checked", String(!audio.paused));
    sound.querySelector("span").textContent = audio.paused ? "Sound off" : "Sound on";
  }
  // Keep a deliberate mute across a return to the course in this tab.
  let wanted = host.soundEnabled?.() ?? true;
  async function play(explicit) {
    if (!wanted || !audio.paused) return;
    try {
      await audio.play();
      if (!wanted) audio.pause();
    } catch {
      if (explicit) notice.textContent = "Sound unavailable.";
    }
    reflectSound();
  }
  audio.loop = true;
  listen(audio, "play", reflectSound);
  listen(audio, "pause", reflectSound);
  listen(sound, "click", () => {
    notice.textContent = "";
    wanted = audio.paused;
    host.setSoundEnabled?.(wanted);
    if (wanted) play(true);
    else audio.pause();
  });
  listen(root, "click", (event) => {
    if (!sound.contains(event.target) && !event.target.closest(".mic")) play(false);
  });

  function startUpload() {
    show("upload");
    focus(get("files"));
  }
  function display(element, text, parts) {
    if (!parts) {
      element.textContent = text;
      return;
    }
    element.replaceChildren(
      ...parts.map((part) => {
        if (typeof part === "string") return part;
        // Only renderMaths output comes from this trusted host slot. Surrounding
        // prose, filenames and the learner's own attempt are always text nodes.
        const fragment = doc.createElement("template");
        fragment.innerHTML = part.maths;
        return fragment.content;
      }),
    );
  }
  function renderChoices() {
    const choices = get("choices");
    choices.hidden = !current.options;
    choices.replaceChildren();
    if (!current.options) return;
    for (const [index, text] of current.options.entries()) {
      const row = doc.createElement("label");
      const option = doc.createElement("input");
      option.type = "radio";
      option.name = "choice";
      option.value = String(index);
      option.checked = current.draft === option.value;
      option.disabled = current.mode !== "write" || current.busy || current.changed;
      const label = doc.createElement("span");
      display(label, text, current.optionParts?.[index]);
      if (option.checked && current.result)
        row.className = current.result.score === 1 ? "right" : "wrong";
      row.append(option, label);
      choices.append(row);
    }
  }

  listen(get("choices"), "keydown", (event) => {
    if (event.key === "Enter" && !event.repeat && !event.isComposing) {
      event.preventDefault();
      advance();
    }
  });

  function render() {
    const { mode, prompt, parts, result, draft, busy, changed, status, options } = current;
    const writing = mode === "write";
    display(question, prompt ?? "", parts);
    const figure = get("illustration");
    if (renderedVisual !== current.visual) {
      renderedVisual = current.visual;
      figure.hidden = !current.visual;
      showFigure(figure, current.visual, current.kind === "video");
    }
    get("response").hidden = !writing || !!options;
    working.show(current);
    renderChoices();
    answer.value = draft ?? "";
    answer.placeholder = current.kind === "drawing" ? "Describe your drawing" : "";
    answer.readOnly = !!busy || !!changed;
    get("comparison").hidden = !result;
    get("attempt").textContent = result && !options ? draft : "";
    get("mark-result").hidden = !result;
    const verdict = get("verdict");
    const correct = result?.score === 1;
    verdict.classList.toggle("correct", correct);
    verdict.textContent = result ? (correct ? "✓" : result.score > 0 ? "Partly correct" : "✗") : "";
    verdict.setAttribute(
      "aria-label",
      correct ? "Correct" : result?.score > 0 ? "Partly correct" : "Incorrect",
    );
    display(get("feedback"), result?.feedback ?? "", result?.parts);
    message.textContent = status ?? "";
    get("restart").hidden = !changed;
    next.hidden = !!changed || mode === "end";
    next.disabled = !!busy;
    if (writing && !changed) {
      if (!options) resize(answer);
      startedAt = win.performance.now();
    }
    if (settings.open) return;
    if (writing && !changed)
      focus(
        options
          ? (get("choices").querySelector("input:checked") ?? get("choices").querySelector("input"))
          : answer,
      );
    else if (result && !changed) {
      const mark = get("mark-result");
      focus(mark);
      mark.scrollIntoView({ block: "nearest" });
    } else focus(question);
    if (status) message.scrollIntoView({ block: "nearest" });
  }

  function finish(prompt) {
    Object.assign(current, {
      mode: "end",
      prompt,
      status: "",
      result: undefined,
      parts: undefined,
      visual: undefined,
      options: undefined,
    });
    render();
  }

  async function advance() {
    if (current.busy || current.changed || current.mode === "end") return;
    stopListening();
    const submitting = current.mode === "write";
    if (submitting) {
      const selected = get("choices").querySelector("input:checked");
      current.draft = current.options ? (selected?.value ?? "") : answer.value;
      if (!current.draft.trim()) {
        message.textContent = current.options ? "Choose an answer." : "Try an answer first.";
        focus(current.options ? get("choices").querySelector("input") : answer);
        return;
      }
      if (startedAt !== undefined) current.elapsed += win.performance.now() - startedAt;
      startedAt = undefined;
      if (current.submitted?.answer !== current.draft)
        current.submitted = { answer: current.draft, elapsed: current.elapsed };
    }
    current.busy = next.disabled = answer.readOnly = true;
    // Keep the prompt and working in place through marking and retries. Only
    // reveal the whole page again when a new activity actually arrives.
    if (!submitting) examples.classList.remove("reveal");
    for (const radio of get("choices").querySelectorAll("input")) radio.disabled = true;
    message.classList.add("spinning");
    message.textContent = submitting ? "Checking…" : "Preparing…";
    const instruction = queued;
    try {
      const result = submitting
        ? await host.mark(current.token, current.draft, current.submitted.elapsed)
        : await host.activity(instruction, current.continuation);
      if (events.signal.aborted) return;
      current.status = "";
      if (result.recovery) {
        current.status = result.recovery;
      } else if (result.changed) {
        current.changed = true;
        current.status = "Course changed. Reopen to continue.";
      } else if (submitting) {
        current.result = result;
        current.mode = "read";
      } else {
        working.forget(current);
        win.scrollTo(0, 0);
        examples.classList.add("reveal");
        if (result.usedInstruction && instruction === queued) {
          queued = "";
          note.placeholder = "What should we do next?";
        }
        if (result.done) {
          current = { mode: "end", prompt: "No questions available yet." };
        } else {
          current = { ...result, mode: result.token ? "write" : "teach", draft: "", elapsed: 0 };
        }
      }
    } catch {
      current.status = submitting
        ? "Couldn’t check your answer. Try again."
        : "Couldn’t prepare this activity. Try again.";
    } finally {
      message.classList.remove("spinning");
      current.busy = false;
      if (!events.signal.aborted) render();
    }
  }

  function study(fromUpload = false) {
    show("examples");
    get("response").hidden = true;
    if (!host.activity) {
      finish("Connect a model to study this course.");
      return;
    }
    if (host.demo || fromUpload) advance();
    else {
      current = {
        mode: "consent",
        prompt:
          "Next shares your profile, course excerpts, requests, answers and recent progress with your AI provider.",
      };
      render();
    }
  }
  const refresh = get("refresh");
  if (refresh)
    listen(refresh, "click", (event) => {
      if (refresh.getAttribute("href") !== "/") return;
      event.preventDefault();
      study(true);
    });
  listen(next, "click", advance);
  for (const target of [question, get("mark-result")]) {
    listen(target, "keydown", (event) => {
      if (event.key !== "Enter" || event.repeat || event.isComposing || event.shiftKey) return;
      if (current.mode !== "read" && current.mode !== "teach") return;
      event.preventDefault();
      advance();
    });
  }
  listen(get("continue"), "click", startUpload);
  if (root.dataset.course === "new" || root.dataset.course === "offline") {
    show("welcome");
    focus(welcome);
    play(false);
    const introduce = () => {
      if (screen !== welcome) return;
      win.clearTimeout(timer);
      if (root.dataset.course === "offline") {
        show("examples");
        finish("Configure a model to add your course.");
        return;
      }
      show("about");
      resize(get("intro"));
      focus(get("intro"));
    };
    listen(welcome, "click", introduce);
    listen(welcome, "keydown", (event) => {
      if (event.isComposing || event.repeat || !["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      play(false);
      introduce();
    });
    listen(welcome, "animationend", introduce);
    timer = win.setTimeout(
      introduce,
      win.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1550 : 2700,
    );
  } else if (root.dataset.course === "saved") {
    study();
  } else {
    show("examples");
    finish("Couldn’t open your saved course. Check local storage.");
  }
  return () => {
    events.abort();
    working.reset();
    win.clearTimeout(timer);
    stopListening();
    wanted = false;
    audio.pause();
  };
}

// Working belongs to one presentation. Neither host calls nor answer timing
// depend on opening a tool, drawing a stroke or waiting for a photo to decode.
function mountWorking(get, listen, win) {
  const sheets = new Map();
  const pen = get("pen");
  const camera = get("camera");
  const sketch = get("sketch");
  const paper = get("paper");
  const preview = get("preview");
  const remove = get("remove-photo");
  const pickers = paper.querySelectorAll("input");
  let session;
  let sheet;
  let stroke;

  function display() {
    const writing = session.mode === "write";
    const drawing = writing ? sheet?.drawing : sheet?.ink.hasChildNodes();
    const photo = writing ? sheet?.paper : sheet?.photo || sheet?.pending;
    pen.setAttribute("aria-expanded", String(!!drawing));
    camera.setAttribute("aria-expanded", String(!!photo));
    get("working").hidden = !drawing && !photo;
    get("drawing").hidden = !drawing;
    paper.hidden = !photo;
    get("clear-sketch").hidden = !sheet?.ink.hasChildNodes();
    for (const input of pickers) input.parentElement.hidden = !writing;
    remove.hidden = !sheet?.photo && !sheet?.pending;
    get("choose-photo").textContent = sheet?.photo ? "Replace photo" : "Choose photo";
    get("photo-status").textContent = sheet?.status ?? "";
    preview.hidden = !sheet?.photo;
    preview.setAttribute("aria-pressed", String(!!sheet?.large));
    if (sheet?.photo) {
      if (preview.firstChild !== sheet.photo) preview.replaceChildren(sheet.photo);
    } else preview.replaceChildren();
  }

  function show(next) {
    stroke = undefined;
    session = next;
    if (session.mode === "write" && !sheets.has(session)) {
      const ink = sketch.ownerDocument.createElementNS(sketch.namespaceURI, "g");
      sheets.set(session, { ink });
    }
    sheet = sheets.get(session);
    if (sheet) sketch.replaceChildren(sheet.ink);
    else sketch.replaceChildren();
    display();
  }
  for (const [button, tool] of [
    [pen, "drawing"],
    [camera, "paper"],
  ]) {
    listen(button, "click", () => {
      sheet[tool] = !sheet[tool];
      display();
    });
  }

  // SVG coordinates stay in the same frame when the page rotates or resizes.
  function point(event) {
    const p = sketch.createSVGPoint();
    p.x = event.clientX;
    p.y = event.clientY;
    return p.matrixTransform(sketch.getScreenCTM().inverse());
  }
  listen(sketch, "pointerdown", (event) => {
    if (session.mode !== "write" || stroke || event.button !== 0) return;
    sketch.setPointerCapture(event.pointerId);
    const line = sketch.ownerDocument.createElementNS(sketch.namespaceURI, "polyline");
    // A round zero-length segment also leaves a mark for a single tap.
    line.points.appendItem(point(event));
    line.points.appendItem(point(event));
    sheet.ink.append(line);
    stroke = { line, id: event.pointerId };
    get("clear-sketch").hidden = false;
  });
  listen(sketch, "pointermove", (event) => {
    if (stroke?.id === event.pointerId) stroke.line.points.appendItem(point(event));
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    listen(sketch, type, (event) => {
      if (stroke?.id === event.pointerId) stroke = undefined;
    });
  }
  listen(get("clear-sketch"), "click", () => {
    stroke = undefined;
    sheet.ink.replaceChildren();
    display();
    (session.mode === "write" ? pen : get("next")).focus();
  });

  function release(image) {
    if (!image?.src) return;
    win.URL.revokeObjectURL(image.src);
    image.removeAttribute("src");
  }
  function clearPhoto(target) {
    release(target.pending);
    release(target.photo);
    target.pending = target.photo = undefined;
    target.large = false;
    target.status = "";
  }
  async function choose(input) {
    const file = input.files[0];
    input.value = "";
    if (!file || !sheet || session.mode !== "write") return;
    // Keep the last good preview until its replacement has decoded. A late
    // completion must never reinstate a removed photo or touch the other mode.
    const target = sheet;
    release(target.pending);
    const image = new win.Image();
    image.alt = "Your paper working";
    image.draggable = false;
    target.pending = image;
    target.status = "Opening photo…";
    display();
    try {
      if (!file.type.startsWith("image/") || file.type === "image/svg+xml") {
        throw new Error("Expected a photo");
      }
      image.src = win.URL.createObjectURL(file);
      await image.decode();
      if (target.pending !== image) return;
      release(target.photo);
      target.photo = image;
      target.large = false;
      target.status = "";
    } catch {
      if (target.pending !== image) return;
      release(image);
      target.status = "Couldn’t open this photo. Try a different image.";
    }
    target.pending = undefined;
    if (target === sheet) display();
  }
  for (const input of pickers) listen(input, "change", () => choose(input));
  listen(preview, "click", () => {
    sheet.large = !sheet.large;
    display();
  });
  listen(remove, "click", () => {
    clearPhoto(sheet);
    display();
    (session.mode === "write" ? camera : get("next")).focus();
  });

  function forget(target) {
    const old = sheets.get(target);
    if (!old) return;
    clearPhoto(old);
    old.ink.replaceChildren();
    sheets.delete(target);
  }
  function reset() {
    for (const target of sheets.keys()) forget(target);
    if (session) show(session);
  }
  listen(win, "pagehide", reset);
  return { show, forget, reset };
}
