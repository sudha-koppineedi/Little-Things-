(() => {
  "use strict";

  const STORAGE_KEY = "little-things-notes-v1";
  const COLORS = [
    { name: "Pastel Pink", value: "#F6C9CE" },
    { name: "Lavender", value: "#D9C9F2" },
    { name: "Sage Mint", value: "#CBE5D2" },
    { name: "Butter Yellow", value: "#F7E5A9" },
    { name: "Baby Blue", value: "#C9DFEF" }
  ];
  const MIN_WIDTH = 220;
  const MIN_HEIGHT = 180;
  const canvas = document.getElementById("canvas");
  const frame = document.getElementById("canvas-frame");
  const status = document.getElementById("storage-status");
  const notes = new Map();
  let nextZ = 1;
  let activeNoteId = null;
  let saveTimer = 0;

  function isColour(value) {
    return COLORS.some((colour) => colour.value === value);
  }

  function createId() {
    return window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `note-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function showStorageError() {
    status.textContent = "Your browser couldn't save changes. Check that site storage is available.";
  }

  function readStoredNotes() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new TypeError("Saved notes must be a list.");
      return parsed.filter((note) =>
        note &&
        typeof note.id === "string" &&
        typeof note.title === "string" &&
        typeof note.content === "string" &&
        isColour(note.color)
      ).map((note, index) => ({
        id: note.id,
        title: note.title,
        content: note.content,
        color: note.color,
        format: ["normal", "bold", "italic"].includes(note.format) ? note.format : "normal",
        x: Number.isFinite(note.x) ? Math.max(0, note.x) : 32 + (index % 4) * 250,
        y: Number.isFinite(note.y) ? Math.max(0, note.y) : 32 + Math.floor(index / 4) * 220,
        width: Number.isFinite(note.width) ? Math.max(MIN_WIDTH, note.width) : 240,
        height: Number.isFinite(note.height) ? Math.max(MIN_HEIGHT, note.height) : 220,
        z: Number.isFinite(note.z) ? Math.max(1, note.z) : index + 1
      }));
    } catch (error) {
      status.textContent = error instanceof SyntaxError
        ? "Saved notes couldn't be read, so a fresh canvas is ready."
        : "Your browser couldn't read saved notes. Check that site storage is available.";
      return [];
    }
  }

  function saveNotes() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(notes.values())));
        status.textContent = "";
      } catch {
        showStorageError();
      }
    }, 120);
  }

  function updateCanvasSize() {
    let right = frame.clientWidth;
    let bottom = frame.clientHeight;
    for (const note of notes.values()) {
      right = Math.max(right, note.x + note.width + 80);
      bottom = Math.max(bottom, note.y + note.height + 80);
    }
    canvas.style.width = `${right}px`;
    canvas.style.height = `${bottom}px`;
  }

  function setActive(note, element) {
    if (activeNoteId !== note.id) {
      canvas.querySelectorAll(".note.is-active").forEach((item) => item.classList.remove("is-active"));
      activeNoteId = note.id;
      element.classList.add("is-active");
    }
    note.z = ++nextZ;
    element.style.zIndex = String(note.z);
    saveNotes();
  }

  function makeSwatch(colour, note) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "note-colour";
    button.style.backgroundColor = colour.value;
    button.setAttribute("aria-label", colour.name);
    button.setAttribute("aria-pressed", String(note.color === colour.value));
    button.addEventListener("click", () => {
      note.color = colour.value;
      const card = canvas.querySelector(`[data-note-id="${CSS.escape(note.id)}"]`);
      card.style.backgroundColor = note.color;
      card.querySelectorAll(".note-colour").forEach((swatch) => {
        swatch.setAttribute("aria-pressed", String(swatch.getAttribute("aria-label") === colour.name));
      });
      saveNotes();
    });
    return button;
  }

  function renderNote(note) {
    const card = document.createElement("article");
    card.className = "note";
    card.dataset.noteId = note.id;
    card.style.cssText = `left:${note.x}px;top:${note.y}px;width:${note.width}px;height:${note.height}px;z-index:${note.z};background-color:${note.color}`;

    const grip = document.createElement("div");
    grip.className = "note-grip";
    grip.setAttribute("aria-label", "Drag note");
    const gripMark = document.createElement("span");
    gripMark.className = "grip-mark";
    gripMark.setAttribute("aria-hidden", "true");
    gripMark.textContent = "•••";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete-note";
    remove.setAttribute("aria-label", "Delete note");
    remove.title = "Delete note";
    remove.textContent = "×";
    grip.append(gripMark, remove);

    const title = document.createElement("input");
    title.className = "note-title";
    title.type = "text";
    title.placeholder = "A little title";
    title.setAttribute("aria-label", "Note title");
    title.value = note.title;
    title.maxLength = 500;

    const content = document.createElement("div");
    content.className = "note-content";
    content.contentEditable = "plaintext-only";
    content.setAttribute("role", "textbox");
    content.setAttribute("aria-label", "Note content");
    content.setAttribute("aria-multiline", "true");
    content.textContent = note.content;
    applyFormat(note, content);

    const controls = document.createElement("div");
    controls.className = "note-controls";
    const palette = document.createElement("div");
    palette.className = "note-palette";
    palette.setAttribute("role", "group");
    palette.setAttribute("aria-label", "Change note colour");
    COLORS.forEach((colour) => palette.appendChild(makeSwatch(colour, note)));

    const formats = document.createElement("div");
    formats.className = "format-options";
    formats.setAttribute("role", "group");
    formats.setAttribute("aria-label", "Content formatting");
    [
      { key: "normal", label: "Normal" },
      { key: "bold", label: "Bold" },
      { key: "italic", label: "Italic" }
    ].forEach(({ key, label }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "format-button";
      button.textContent = label;
      button.setAttribute("aria-pressed", String(note.format === key));
      button.addEventListener("click", () => {
        note.format = key;
        applyFormat(note, content);
        formats.querySelectorAll(".format-button").forEach((formatButton) => {
          formatButton.setAttribute("aria-pressed", String(formatButton.textContent.toLowerCase() === key));
        });
        setActive(note, card);
      });
      formats.appendChild(button);
    });
    controls.append(palette, formats);

    const resize = document.createElement("button");
    resize.type = "button";
    resize.className = "resize-handle";
    resize.setAttribute("aria-label", "Resize note");
    resize.title = "Resize note";
    card.append(grip, title, content, controls, resize);
    canvas.appendChild(card);

    title.addEventListener("input", () => {
      note.title = title.value;
      saveNotes();
    });
    content.addEventListener("input", () => {
      note.content = content.textContent || "";
      saveNotes();
    });
    remove.addEventListener("click", () => {
      notes.delete(note.id);
      card.remove();
      if (activeNoteId === note.id) activeNoteId = null;
      updateCanvasSize();
      saveNotes();
    });
    card.addEventListener("pointerdown", () => setActive(note, card));

    grip.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button")) return;
      event.preventDefault();
      setActive(note, card);
      beginPointerTransform(event, note, card, "move");
    });
    resize.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      setActive(note, card);
      beginPointerTransform(event, note, card, "resize");
    });
  }

  function applyFormat(note, content) {
    content.style.fontWeight = note.format === "bold" ? "700" : "400";
    content.style.fontStyle = note.format === "italic" ? "italic" : "normal";
  }

  function beginPointerTransform(event, note, card, mode) {
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = note.x;
    const startTop = note.y;
    const startWidth = note.width;
    const startHeight = note.height;
    const scale = Number.parseFloat(window.getComputedStyle(canvas).zoom) || 1;

    function move(moveEvent) {
      const dx = (moveEvent.clientX - startX) / scale;
      const dy = (moveEvent.clientY - startY) / scale;
      if (mode === "move") {
        note.x = Math.max(0, startLeft + dx);
        note.y = Math.max(0, startTop + dy);
        card.style.left = `${note.x}px`;
        card.style.top = `${note.y}px`;
      } else {
        note.width = Math.max(MIN_WIDTH, startWidth + dx);
        note.height = Math.max(MIN_HEIGHT, startHeight + dy);
        card.style.width = `${note.width}px`;
        card.style.height = `${note.height}px`;
      }
      updateCanvasSize();
    }

    function finish() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      saveNotes();
    }

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish, { once: true });
    window.addEventListener("pointercancel", finish, { once: true });
  }

  function findNewNotePosition() {
    const width = 250;
    const height = 225;
    const gap = 18;
    for (let row = 0; row < 1000; row += 1) {
      for (let column = 0; column < 1000; column += 1) {
        const x = 32 + column * (width + gap);
        const y = 30 + row * (height + gap);
        const hasOverlap = Array.from(notes.values()).some((note) =>
          x < note.x + note.width && x + width > note.x &&
          y < note.y + note.height && y + height > note.y
        );
        if (!hasOverlap) return { x, y };
      }
    }
    return { x: 32, y: 30 };
  }

  document.getElementById("add-note").addEventListener("click", () => {
    const position = findNewNotePosition();
    const selectedColour = document.querySelector('input[name="new-note-colour"]:checked');
    const note = {
      id: createId(),
      title: "",
      content: "",
      color: selectedColour && isColour(selectedColour.value) ? selectedColour.value : COLORS[0].value,
      format: "normal",
      ...position,
      width: 250,
      height: 225,
      z: ++nextZ
    };
    notes.set(note.id, note);
    renderNote(note);
    const card = canvas.querySelector(`[data-note-id="${CSS.escape(note.id)}"]`);
    setActive(note, card);
    updateCanvasSize();
    saveNotes();
    frame.scrollTo({ left: Math.max(0, note.x - 24), top: Math.max(0, note.y - 24), behavior: "smooth" });
    card.querySelector(".note-title").focus({ preventScroll: true });
  });

  readStoredNotes().forEach((note) => {
    notes.set(note.id, note);
    nextZ = Math.max(nextZ, note.z);
    renderNote(note);
  });
  updateCanvasSize();

  window.addEventListener("resize", updateCanvasSize);
})();
