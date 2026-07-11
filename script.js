(function () {
  const archiveItems = Array.isArray(window.ARCHIVE_ITEMS) ? window.ARCHIVE_ITEMS : [];
  const state = {
    activeTag: "all",
    query: ""
  };

  const gallery = document.querySelector("#gallery");
  const emptyState = document.querySelector("#empty-state");
  const searchInput = document.querySelector("#search-input");
  const tagFilters = document.querySelector("#tag-filters");
  const musicToggle = document.querySelector("#music-toggle");
  const musicLabel = document.querySelector("#music-label");
  const lightbox = document.querySelector("#lightbox");
  const lightboxStage = document.querySelector("#lightbox-stage");
  const lightboxTitle = document.querySelector("#lightbox-title");
  const lightboxDescription = document.querySelector("#lightbox-description");
  const lightboxClose = document.querySelector("#lightbox-close");

  let audioContext;
  let masterGain;
  let filterNode;
  let delayNode;
  let delayGain;
  let backgroundAudio;
  let activeSources = [];
  let chordTimer;
  let usingGeneratedMusic = false;
  let isMusicPlaying = false;
  const musicFile = "";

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

  function renderFilters() {
    tagFilters.replaceChildren();
    const archiveTags = getTags();

    if (archiveTags.length === 0) {
      tagFilters.hidden = true;
      return;
    }

    tagFilters.hidden = false;
    const tags = ["all", ...archiveTags];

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
    const matches = archiveItems.filter(itemMatches).filter((item) => item.type !== "note");
    gallery.replaceChildren();
    emptyState.hidden = matches.length > 0;

    matches.forEach((item) => {
      gallery.append(createEntry(item));
    });
  }

  function createEntry(item) {
    const entry = document.createElement("article");
    entry.className = "art-entry";

    const preview = document.createElement("button");
    preview.type = "button";
    preview.className = "art-preview";
    preview.setAttribute("aria-label", `Open ${item.title || "artwork"}`);
    preview.append(createMedia(item, false));
    preview.addEventListener("click", () => openLightbox(item));

    const caption = document.createElement("div");
    caption.className = "art-caption";
    caption.append(createText("h3", item.title || "Untitled"));

    if (item.description) {
      caption.append(createText("p", item.description));
    }

    if (Array.isArray(item.tags) && item.tags.length > 0) {
      const tags = document.createElement("div");
      tags.className = "art-tags";
      item.tags.forEach((tag) => tags.append(createText("span", tag)));
      caption.append(tags);
    }

    entry.append(preview, caption);
    return entry;
  }

  function createMedia(item, fullSize) {
    if (item.type === "video" && item.file) {
      const video = document.createElement("video");
      video.src = item.file;
      video.controls = fullSize;
      video.muted = !fullSize;
      video.loop = !fullSize;
      video.playsInline = true;
      video.preload = "metadata";
      return video;
    }

    const image = document.createElement("img");
    image.src = item.file || "";
    image.alt = item.alt || item.title || "Archived artwork";
    image.loading = fullSize ? "eager" : "lazy";
    image.addEventListener("error", () => {
      image.alt = "Missing artwork file";
      image.replaceWith(createText("p", "Missing artwork file"));
    });
    return image;
  }

  function createText(tagName, text) {
    const element = document.createElement(tagName);
    element.textContent = text;
    return element;
  }

  function openLightbox(item) {
    lightboxStage.replaceChildren(createMedia(item, true));
    lightboxTitle.textContent = item.title || "Untitled";
    lightboxDescription.textContent = item.description || "";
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

  function setupMusic() {
    if (!musicToggle) {
      return;
    }

    musicToggle.addEventListener("click", async () => {
      if (isMusicPlaying) {
        stopMusic();
        return;
      }

      await startMusic();
    });
  }

  async function startMusic() {
    setMusicState(true, "Starting...");

    if (musicFile) {
      try {
        if (!backgroundAudio) {
          backgroundAudio = new Audio(musicFile);
          backgroundAudio.loop = true;
          backgroundAudio.volume = 0.45;
        }

        await backgroundAudio.play();
        usingGeneratedMusic = false;
        setMusicState(true, "Music On");
        return;
      } catch (error) {
        backgroundAudio = null;
      }
    }

    const generatedStarted = await startGeneratedMusic();
    if (!generatedStarted) {
      setMusicState(false, "No Music");
      return;
    }

    usingGeneratedMusic = true;
    setMusicState(true, "Music On");
  }

  async function startGeneratedMusic() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;

    if (!AudioContextConstructor) {
      return false;
    }

    if (!audioContext) {
      audioContext = new AudioContextConstructor();
      masterGain = audioContext.createGain();
      filterNode = audioContext.createBiquadFilter();
      delayNode = audioContext.createDelay(8);
      delayGain = audioContext.createGain();

      filterNode.type = "lowpass";
      filterNode.frequency.value = 950;
      filterNode.Q.value = 0.6;
      delayNode.delayTime.value = 1.6;
      delayGain.gain.value = 0.22;
      masterGain.gain.value = 0.0001;

      filterNode.connect(delayNode);
      delayNode.connect(delayGain);
      delayGain.connect(filterNode);
      filterNode.connect(masterGain);
      masterGain.connect(audioContext.destination);
    }

    await audioContext.resume();
    masterGain.gain.cancelScheduledValues(audioContext.currentTime);
    masterGain.gain.setValueAtTime(0.0001, audioContext.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(0.18, audioContext.currentTime + 1.2);
    playChord();
    chordTimer = window.setInterval(playChord, 7000);
    return true;
  }

  function stopMusic() {
    if (backgroundAudio) {
      backgroundAudio.pause();
    }

    if (usingGeneratedMusic && audioContext && masterGain) {
      window.clearInterval(chordTimer);
      masterGain.gain.cancelScheduledValues(audioContext.currentTime);
      masterGain.gain.setTargetAtTime(0.0001, audioContext.currentTime, 0.4);
      activeSources.forEach(({ oscillator }) => {
        try {
          oscillator.stop(audioContext.currentTime + 0.8);
        } catch (error) {
          return;
        }
      });
      activeSources = [];
    }

    setMusicState(false, "Music");
  }

  function setMusicState(playing, label) {
    isMusicPlaying = playing;
    musicToggle.setAttribute("aria-pressed", String(playing));
    musicLabel.textContent = label;
  }

  function playChord() {
    if (!audioContext || !filterNode) {
      return;
    }

    const chords = [
      [110, 164.81, 220],
      [98, 146.83, 196],
      [123.47, 185, 246.94],
      [82.41, 164.81, 246.94]
    ];
    const chord = chords[Math.floor(Math.random() * chords.length)];

    activeSources.forEach(({ oscillator, gain }) => {
      gain.gain.setTargetAtTime(0.0001, audioContext.currentTime, 0.45);
      try {
        oscillator.stop(audioContext.currentTime + 1);
      } catch (error) {
        return;
      }
    });

    activeSources = chord.map((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = index === 0 ? "sine" : "triangle";
      oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
      oscillator.detune.setValueAtTime((Math.random() - 0.5) * 7, audioContext.currentTime);
      gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.09 / (index + 1), audioContext.currentTime + 1.4);
      oscillator.connect(gain);
      gain.connect(filterNode);
      oscillator.start();
      return { oscillator, gain };
    });
  }

  renderFilters();
  renderGallery();
  setupSearch();
  setupLightbox();
  setupMusic();
})();
