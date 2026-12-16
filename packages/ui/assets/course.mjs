/** Host supplies local media and the request functions. No browser storage or model access. */
export function mountCourse(root, host) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const get = (id) => root.querySelector("#" + id);
  const settings = get("settings");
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
  let screen;
  let mode = "load";
  let token;
  let busy = false;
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
      settings.open = false;
      focus(settings.querySelector("summary"));
    }
  }

  for (const img of root.querySelectorAll("img")) {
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
    mic.setAttribute("aria-pressed", "false");
    field.after(mic);
    listen(field, "keydown", enter);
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
  listen(settings, "toggle", () => {
    stopListening();
    if (settings.open) {
      resize(note);
      focus(note);
    }
  });
  function dismiss(event) {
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
    get("intro").value = "";
    show("upload");
    focus(get("files"));
  }
  function clearComparison() {
    answer.value = "";
    get("comparison").hidden = true;
    for (const id of ["attempt", "citation", "quote"]) get(id).replaceChildren();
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
  function finish(text) {
    clearComparison();
    question.textContent = text;
    mode = "end";
    next.hidden = true;
    get("response").hidden = true;
    if (!settings.open) focus(question);
  }
  function explain(text) {
    message.textContent = text;
    if (!settings.open) focus(question);
  }

  async function advance() {
    if (busy || mode === "end") return;
    stopListening();
    const comparing = mode === "write";
    if (comparing && !answer.value.trim()) {
      message.textContent = "Try an answer first.";
      focus(answer);
      return;
    }
    busy = true;
    next.disabled = true;
    answer.readOnly = true;
    message.textContent = comparing ? "Opening the passage…" : "Opening your course…";
    try {
      const result = await (comparing ? host.compare(token, answer.value) : host.next(token));
      if (events.signal.aborted) return;
      message.textContent = "";
      if (result.changed) {
        mode = "end";
        next.hidden = true;
        get("restart").hidden = false;
        explain(
          comparing
            ? "Course changed. Copy your answer before reopening."
            : "Course changed. Reopen to continue.",
        );
        return;
      }
      win.scrollTo(0, 0);
      if (comparing) {
        get("response").hidden = true;
        get("comparison").hidden = false;
        get("attempt").textContent = answer.value;
        get("citation").textContent =
          result.fileName +
          " · " +
          (result.pages.length === 1 ? "p. " : "pp. ") +
          result.pages.join(", ");
        display(get("quote"), result.quote, result.parts);
        mode = "read";
        if (!settings.open) get("quote").focus();
      } else if (result.done) {
        finish(token ? "That’s the last example." : "No examples with a source passage yet.");
        if (token) {
          next.hidden = false;
          next.textContent = "Review again";
          token = undefined;
          mode = "load";
        }
      } else {
        token = result.token;
        display(question, result.prompt, result.parts);
        next.textContent = "Next";
        clearComparison();
        get("response").hidden = false;
        message.textContent = "Ungraded self-check";
        mode = "write";
        resize(answer);
        answer.readOnly = false;
        if (!settings.open) focus(answer);
      }
    } catch {
      message.textContent = "Couldn’t open the course. Try again.";
      if (comparing && !settings.open) focus(answer);
    } finally {
      next.disabled = false;
      answer.readOnly = mode === "end";
      busy = false;
    }
  }

  const refresh = get("refresh");
  if (refresh)
    listen(refresh, "click", (event) => {
      if (refresh.getAttribute("href") !== "/") return;
      event.preventDefault();
      show("examples");
      get("response").hidden = true;
      advance();
    });
  listen(next, "click", advance);
  listen(get("continue"), "click", startUpload);
  if (root.dataset.course === "new" || root.dataset.course === "offline") {
    show("welcome");
    play(false);
    const introduce = () => {
      if (screen !== get("welcome")) return;
      if (root.dataset.course === "offline") {
        show("examples");
        finish("Configure a model to add your course.");
        return;
      }
      show("about");
      resize(get("intro"));
      focus(get("intro"));
    };
    listen(screen, "click", introduce);
    listen(screen, "animationend", introduce);
    timer = win.setTimeout(
      introduce,
      win.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1550 : 2700,
    );
  } else {
    show("examples");
    get("response").hidden = true;
    if (root.dataset.course === "saved") advance();
    else finish("Couldn’t open your saved course. Check local storage.");
  }
  return () => {
    events.abort();
    win.clearTimeout(timer);
    stopListening();
    wanted = false;
    audio.pause();
  };
}
