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
