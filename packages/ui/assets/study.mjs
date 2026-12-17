/** Let an adapter attach a local brand, feedback handler, sound player or dictation.
 * Only trusted static markup goes in the template. Drafts are textarea values. */
export function mountStudyMenu(root, options = {}) {
  const doc = root.ownerDocument;
  const tools = doc.createElement("div");
  tools.className = "study-tools";
  tools.innerHTML = `
    <button type="button" class="study-logo" aria-expanded="false">
      <span class="study-mark" aria-hidden="true"></span>
    </button>
    <div class="study-panel" role="group" aria-label="Feedback and sound" hidden>
      <div class="study-composer">
        <div class="study-entry entry">
          <textarea rows="1" enterkeyhint="send" aria-label="Feedback for this screen" placeholder="What would you like to change?"></textarea>
          <button type="button" class="study-send" aria-label="Apply feedback">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7"/></svg>
          </button>
        </div>
      </div>
      <button type="button" role="switch" aria-label="Sound" class="study-sound" aria-checked="false">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 10v4m5-9v14m5-17v20m5-16v12m5-8v4"/>
          <path class="study-silent" d="M2 2l20 20"/>
        </svg><span>Sound off</span>
      </button>
    </div>`;
  const logo = tools.querySelector(".study-logo");
  const name = options.productName?.trim();
  logo.querySelector(".study-mark").textContent = name || "Settings";
  logo.setAttribute("aria-label", name ? name + " settings and feedback" : "Settings and feedback");

  // Keep the text until every requested local layer is available.
  root.removeAttribute("data-artwork");
  let disposed = false;
  async function loadArtwork() {
    const art = options.artwork;
    if (!art?.symbol) return false;
    try {
      const layers = await Promise.all(
        [art.symbol, art.wordmark].map(async (source) => {
          if (!source) return "none";
          const url = new globalThis.URL(source, doc.baseURI);
          if (
            !url.href.startsWith("data:image/") &&
            !(url.origin === doc.location.origin && ["http:", "https:"].includes(url.protocol))
          ) {
            throw new Error("Expected a local image");
          }
          const image = doc.createElement("img");
          image.src = url.href;
          await image.decode();
          return "url(" + JSON.stringify(image.src) + ")";
        }),
      );
      if (disposed) return false;
      root.style.setProperty("--study-symbol", layers[0]);
      root.style.setProperty("--study-name", layers[1]);
      root.setAttribute("data-artwork", "");
      return true;
    } catch {
      return false;
    }
  }
  const artworkReady = loadArtwork();
  const panel = tools.querySelector(".study-panel");
  const field = panel.querySelector("textarea");
  const sound = panel.querySelector(".study-sound");
  const send = panel.querySelector(".study-send");
  send.hidden = !options.onFeedback;
  field.parentElement.hidden = send.hidden;
  sound.hidden = !options.onSoundChange;
  tools.querySelector(".study-composer").hidden = send.hidden;
  root.prepend(tools);
  options.decorateInput?.(field);
  function resize() {
    send.disabled = !field.value.trim();
    field.style.height = "auto";
    if (field.scrollHeight) field.style.height = field.scrollHeight + "px";
  }
  function setSound(enabled) {
    sound.setAttribute("aria-checked", String(Boolean(enabled)));
    sound.querySelector("span").textContent = enabled ? "Sound on" : "Sound off";
  }
  function close(restoreFocus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    logo.setAttribute("aria-expanded", "false");
    options.onClose?.();
    if (restoreFocus) logo.focus({ preventScroll: true });
  }
  function open() {
    if (tools.hidden || !panel.hidden) return;
    options.onOpen?.();
    if (options.getDraft) field.value = options.getDraft() ?? "";
    panel.hidden = false;
    logo.setAttribute("aria-expanded", "true");
    resize();
    (send.hidden ? sound : field).focus({ preventScroll: true });
  }
  function submit() {
    const text = field.value.trim();
    if (!text || !options.onFeedback) return;
    close(true);
    field.value = "";
    options.onDraft?.("");
    options.onFeedback(text);
  }
  function outside(event) {
    if (!tools.contains(event.target)) close();
  }
  function keys(event) {
    if (panel.hidden || event.isComposing || event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.target === field && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }
  logo.onclick = () => (panel.hidden ? open() : close(true));
  sound.onclick = () => {
    const enabled = sound.getAttribute("aria-checked") !== "true";
    setSound(enabled);
    options.onSoundChange?.(enabled);
  };
  field.oninput = () => {
    resize();
    options.onDraft?.(field.value);
  };
  send.onclick = submit;
  setSound(options.soundOn);
  function setWelcome(welcome) {
    if (welcome) close();
    tools.hidden = Boolean(welcome);
  }
  setWelcome(options.welcome);
  doc.addEventListener("pointerdown", outside, true);
  doc.addEventListener("focusin", outside, true);
  tools.addEventListener("keydown", keys);
  return {
    tools,
    artworkReady,
    logo,
    field,
    panel,
    sound,
    send,
    open,
    close,
    setWelcome,
    setSound,
    destroy() {
      disposed = true;
      if (root.hasAttribute("data-artwork")) {
        root.removeAttribute("data-artwork");
        root.style.removeProperty("--study-symbol");
        root.style.removeProperty("--study-name");
      }
      close();
      tools.removeEventListener("keydown", keys);
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("focusin", outside, true);
      tools.remove();
    },
  };
}

/** The answer area for the standalone app (#180): typed text and an optional
 * photo of working. Dictation is not included yet (see the README).
 * The photo stays in the page as a File handed to `onSubmit`; this module
 * never uploads, stores or sends it anywhere. Only trusted static markup goes
 * in the template. */
/** Shown wherever dictation is offered (ADR-0150): the browser's own speech
 * service may send audio to the browser's maker. */
export const DICTATION_NOTE =
  "Dictation uses your browser's speech service, which may send audio to its maker.";

/**
 * Adds a microphone button to `field` that uses the browser's built-in speech
 * recognition (ADR-0150, #180). Returns null where the browser has none: no
 * button is shown. Listening starts only on a tap and stops on a second tap.
 * Recognised words are inserted at the caret and an input event is fired, so
 * the student can correct them before sending.
 */
export function addDictation(field, options = {}) {
  const doc = field.ownerDocument;
  const view = doc.defaultView;
  const Speech = view?.SpeechRecognition ?? view?.webkitSpeechRecognition;
  if (!Speech) return null;
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "study-mic";
  button.setAttribute("aria-label", "Dictate your answer");
  button.setAttribute("aria-pressed", "false");
  button.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 10.5a7 7 0 0 0 14 0M12 17.5V22M9 22h6"/></svg>';
  let rec = null;
  function stop() {
    if (!rec) return;
    const current = rec;
    rec = null;
    current.onresult = current.onend = current.onerror = null;
    button.setAttribute("aria-pressed", "false");
    try {
      current.abort();
    } catch {
      /* The browser may already have stopped. */
    }
  }
  function fail() {
    stop();
    options.onError?.("Dictation stopped. Type your answer instead.");
    field.focus({ preventScroll: true });
  }
  button.onclick = () => {
    if (rec) return stop();
    if (field.readOnly || field.disabled) return;
    try {
      rec = new Speech();
      rec.lang = doc.documentElement.lang || "en";
      rec.interimResults = false;
      rec.onresult = (event) => {
        const words = event.results?.[0]?.[0]?.transcript ?? "";
        if (words) {
          field.setRangeText(words, field.selectionStart, field.selectionEnd, "end");
          field.dispatchEvent(new view.Event("input", { bubbles: true }));
        }
        stop();
        field.focus({ preventScroll: true });
      };
      rec.onerror = fail;
      rec.onend = stop;
      button.setAttribute("aria-pressed", "true");
      rec.start();
    } catch {
      fail();
    }
  };
  return { button, stop };
}

export function mountAnswerInput(root, options = {}) {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  const area = doc.createElement("div");
  area.className = "study-answer-input";
  area.innerHTML = `
    <div class="study-entry entry">
      <textarea rows="1" enterkeyhint="send"></textarea>
      <button type="button" class="study-photo" aria-label="Add a photo of your working">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>
      </button>
      <input type="file" accept="image/*" capture="environment" hidden tabindex="-1" aria-hidden="true">
    </div>
    <figure class="study-photo-preview" hidden>
      <img alt="Your photo of your working">
      <figcaption>
        <button type="button" class="study-photo-replace">Replace photo</button>
        <button type="button" class="study-photo-remove">Remove photo</button>
      </figcaption>
    </figure>
    <p class="study-dictation-note" hidden></p>`;
  const field = area.querySelector("textarea");
  const photoButton = area.querySelector(".study-photo");
  const picker = area.querySelector('input[type="file"]');
  const preview = area.querySelector(".study-photo-preview");
  const image = preview.querySelector("img");
  if (options.labelledBy) field.setAttribute("aria-labelledby", options.labelledBy);
  else field.setAttribute("aria-label", options.label || "Your answer");
  if (options.inputMode) field.setAttribute("inputmode", options.inputMode);
  photoButton.hidden = options.photo === false;
  // Dictation only where the browser offers speech recognition (ADR-0150).
  const note = area.querySelector(".study-dictation-note");
  const dictation =
    options.dictation === false
      ? null
      : addDictation(field, {
          onError: (message) => {
            note.textContent = message;
          },
        });
  if (dictation) {
    field.after(dictation.button);
    note.textContent = DICTATION_NOTE;
    note.hidden = false;
  }
  root.append(area);

  let photo = null;
  let previewUrl = null;
  function release() {
    if (previewUrl && view?.URL?.revokeObjectURL) view.URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  function setPhoto(file) {
    release();
    photo = file ?? null;
    if (photo && view?.URL?.createObjectURL) previewUrl = view.URL.createObjectURL(photo);
    if (previewUrl) image.src = previewUrl;
    else image.removeAttribute("src");
    preview.hidden = !photo;
    photoButton.setAttribute(
      "aria-label",
      photo ? "Replace the photo of your working" : "Add a photo of your working",
    );
    options.onPhotoChange?.(photo);
  }
  function choose() {
    picker.value = "";
    picker.click();
  }
  function resize() {
    field.style.height = "auto";
    if (field.scrollHeight) field.style.height = field.scrollHeight + "px";
  }
  function submit() {
    const text = field.value.trim();
    if (!text && !photo) return false;
    options.onSubmit?.({ text, photo });
    return true;
  }
  function clear() {
    field.value = "";
    resize();
    setPhoto(null);
  }

  photoButton.onclick = choose;
  preview.querySelector(".study-photo-replace").onclick = choose;
  preview.querySelector(".study-photo-remove").onclick = () => {
    setPhoto(null);
    photoButton.focus({ preventScroll: true });
  };
  picker.onchange = () => {
    const file = picker.files?.[0];
    if (!file) return;
    // Only images: the picker's accept list is a hint that a user can override.
    if (!/^image\//.test(file.type)) {
      options.onReject?.(file);
      return;
    }
    setPhoto(file);
  };
  field.oninput = resize;
  field.onkeydown = (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    submit();
  };

  return {
    area,
    field,
    photoButton,
    micButton: dictation?.button ?? null,
    picker,
    preview,
    submit,
    clear,
    setPhoto,
    get photo() {
      return photo;
    },
    focus() {
      field.focus({ preventScroll: true });
    },
    destroy() {
      dictation?.stop();
      release();
      area.remove();
    },
  };
}
