(function () {
  const archiveItems = Array.isArray(window.ARCHIVE_ITEMS) ? window.ARCHIVE_ITEMS : [];
  const state = {
    activeTag: "all",
    query: ""
  };

  const gallery = document.querySelector("#gallery");
  const emptyState = document.querySelector("#empty-state");
  const galleryCount = document.querySelector("#gallery-count");
  const searchInput = document.querySelector("#search-input");
  const tagFilters = document.querySelector("#tag-filters");
  const pieceCount = document.querySelector("#piece-count");
  const tagCount = document.querySelector("#tag-count");
  const latestDate = document.querySelector("#latest-date");
  const musicToggle = document.querySelector("#music-toggle");
  const musicLabel = document.querySelector("#music-label");
  const motionToggle = document.querySelector("#motion-toggle");
  const lightbox = document.querySelector("#lightbox");
  const lightboxStage = document.querySelector("#lightbox-stage");
  const lightboxTitle = document.querySelector("#lightbox-title");
  const lightboxDate = document.querySelector("#lightbox-date");
  const lightboxDescription = document.querySelector("#lightbox-description");
  const lightboxTags = document.querySelector("#lightbox-tags");
  const lightboxClose = document.querySelector("#lightbox-close");

  let audioContext;
  let masterGain;
  let filterNode;
  let activeOscillators = [];
  let chordTimer;
  let isMusicPlaying = false;

  function getTags() {
    return Array.from(
      new Set(archiveItems.flatMap((item) => Array.isArray(item.tags) ? item.tags : []))
    ).sort((a, b) => a.localeCompare(b));
  }

  function normalize(value) {
    return String(value || "").toLowerCase();
  }

  function itemMatches(item) {
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const searchText = [
      item.title,
      item.date,
      item.description,
      tags.join(" ")
    ].map(normalize).join(" ");

    const tagMatch = state.activeTag === "all" || tags.includes(state.activeTag);
    const queryMatch = !state.query || searchText.includes(state.query);
    return tagMatch && queryMatch;
  }

  function renderStats() {
    const tags = getTags();
    const dates = archiveItems.map((item) => item.date).filter(Boolean);
    pieceCount.textContent = archiveItems.length;
    tagCount.textContent = tags.length;
    latestDate.textContent = dates[0] || "Soon";
  }

  function renderFilters() {
    tagFilters.replaceChildren();
    const tags = ["all", ...getTags()];

    tags.forEach((tag) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tag-filter";
      button.textContent = tag === "all" ? "All" : tag;
      button.classList.toggle("is-active", tag === state.activeTag);
      button.addEventListener("click", () => {
        state.activeTag = tag;
        renderFilters();
        renderGallery();
      });
      tagFilters.append(button);
    });
  }

  function renderGallery() {
    const matches = archiveItems.filter(itemMatches);
    gallery.replaceChildren();
    emptyState.hidden = matches.length > 0;
    galleryCount.textContent = matches.length === 1 ? "1 piece" : `${matches.length} pieces`;

    matches.forEach((item) => {
      gallery.append(createCard(item));
    });
  }

  function createCard(item) {
    const card = document.createElement("article");
    card.className = "art-card";

    const preview = document.createElement("button");
    preview.type = "button";
    preview.className = "art-preview";
    preview.setAttribute("aria-label", `Open ${item.title}`);
    preview.append(createMedia(item, false));
    preview.addEventListener("click", () => openLightbox(item));

    const meta = document.createElement("div");
    meta.className = "art-meta";

    const line = document.createElement("div");
    line.className = "meta-line";
    line.append(createText("span", item.type || "image"));
    line.append(createText("span", item.date || "undated"));

    const title = createText("h3", item.title || "Untitled");
    const description = createText("p", item.description || "");
    const tagList = createTagList(item.tags);

    meta.append(line, title, description, tagList);
    card.append(preview, meta);
    return card;
  }

  function createMedia(item, fullSize) {
    const frame = document.createElement("div");
    frame.className = "media-frame";

    if (item.type === "video" && item.file) {
      const video = document.createElement("video");
      video.src = item.file;
      video.controls = fullSize;
      video.muted = !fullSize;
      video.loop = !fullSize;
      video.playsInline = true;
      video.preload = "metadata";
      frame.append(video);
      return frame;
    }

    if (item.type === "note" || !item.file) {
      frame.classList.add("is-note");
      frame.append(createText("p", item.description || item.title || "Archive note"));
      return frame;
    }

    const image = document.createElement("img");
    image.src = item.file;
    image.alt = item.alt || item.title || "Archived artwork";
    image.loading = fullSize ? "eager" : "lazy";
    image.addEventListener("error", () => {
      frame.classList.add("missing-media");
      frame.replaceChildren(createText("span", "Missing file"));
    });
    frame.append(image);
    return frame;
  }

  function createTagList(tags) {
    const list = document.createElement("div");
    list.className = "tag-list";
    (Array.isArray(tags) ? tags : []).forEach((tag) => {
      const pill = createText("span", tag);
      pill.className = "tag-pill";
      list.append(pill);
    });
    return list;
  }

  function createText(tagName, text) {
    const element = document.createElement(tagName);
    element.textContent = text;
    return element;
  }

  function openLightbox(item) {
    lightboxStage.replaceChildren(createMedia(item, true));
    lightboxTitle.textContent = item.title || "Untitled";
    lightboxDate.textContent = item.date || "Undated";
    lightboxDescription.textContent = item.description || "";
    lightboxTags.replaceChildren(...Array.from(createTagList(item.tags).children));
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
    lightboxClose.focus();
  }

  function closeLightbox() {
    lightbox.hidden = true;
    lightboxStage.replaceChildren();
    document.body.style.overflow = "";
  }

  function setupSearch() {
    searchInput.addEventListener("input", (event) => {
      state.query = normalize(event.target.value).trim();
      renderGallery();
    });
  }

  function setupLightbox() {
    lightboxClose.addEventListener("click", closeLightbox);
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) {
        closeLightbox();
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !lightbox.hidden) {
        closeLightbox();
      }
    });
  }

  function setupMotion() {
    const motionPaused = localStorage.getItem("archive-motion") === "paused";
    document.body.classList.toggle("motion-paused", motionPaused);
    motionToggle.setAttribute("aria-pressed", String(!motionPaused));

    motionToggle.addEventListener("click", () => {
      const shouldPause = !document.body.classList.contains("motion-paused");
      document.body.classList.toggle("motion-paused", shouldPause);
      motionToggle.setAttribute("aria-pressed", String(!shouldPause));
      localStorage.setItem("archive-motion", shouldPause ? "paused" : "playing");
    });
  }

  function setupMusic() {
    musicToggle.addEventListener("click", async () => {
      if (isMusicPlaying) {
        stopMusic();
        return;
      }

      await startMusic();
    });
  }

  async function startMusic() {
    if (!audioContext) {
      audioContext = new AudioContext();
      masterGain = audioContext.createGain();
      filterNode = audioContext.createBiquadFilter();
      filterNode.type = "lowpass";
      filterNode.frequency.value = 820;
      filterNode.Q.value = 0.7;
      filterNode.connect(masterGain);
      masterGain.connect(audioContext.destination);
    }

    await audioContext.resume();
    masterGain.gain.cancelScheduledValues(audioContext.currentTime);
    masterGain.gain.setValueAtTime(0.0001, audioContext.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(0.07, audioContext.currentTime + 2.2);

    isMusicPlaying = true;
    musicToggle.setAttribute("aria-pressed", "true");
    musicLabel.textContent = "Playing";
    playChord();
    chordTimer = window.setInterval(playChord, 9000);
  }

  function stopMusic() {
    if (!audioContext || !masterGain) {
      return;
    }

    window.clearInterval(chordTimer);
    masterGain.gain.cancelScheduledValues(audioContext.currentTime);
    masterGain.gain.setTargetAtTime(0.0001, audioContext.currentTime, 0.6);
    activeOscillators.forEach(({ oscillator }) => {
      oscillator.stop(audioContext.currentTime + 1.4);
    });
    activeOscillators = [];
    isMusicPlaying = false;
    musicToggle.setAttribute("aria-pressed", "false");
    musicLabel.textContent = "Music";
  }

  function playChord() {
    if (!audioContext || !filterNode) {
      return;
    }

    const chords = [
      [110, 164.81, 220, 329.63],
      [98, 146.83, 196, 293.66],
      [123.47, 185, 246.94, 369.99],
      [82.41, 164.81, 246.94, 329.63]
    ];
    const chord = chords[Math.floor(Math.random() * chords.length)];

    activeOscillators.forEach(({ oscillator, gain }) => {
      gain.gain.setTargetAtTime(0.0001, audioContext.currentTime, 0.8);
      oscillator.stop(audioContext.currentTime + 1.8);
    });

    activeOscillators = chord.map((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = index % 2 === 0 ? "sine" : "triangle";
      oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
      oscillator.detune.setValueAtTime((Math.random() - 0.5) * 8, audioContext.currentTime);
      gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.042 / (index + 1), audioContext.currentTime + 2.4);
      oscillator.connect(gain);
      gain.connect(filterNode);
      oscillator.start();
      return { oscillator, gain };
    });
  }

  renderStats();
  renderFilters();
  renderGallery();
  setupSearch();
  setupLightbox();
  setupMotion();
  setupMusic();
})();
