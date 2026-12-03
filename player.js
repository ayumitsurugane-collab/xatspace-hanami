(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const tracks = (window.xatPlaylist || []).filter((track) => track?.title);
  if (!tracks.length) return;

  const controls = byId('player-controls');
  const trackList = byId('track-list');
  const art = byId('mini-art');
  const title = byId('track-title');
  const artist = byId('track-artist');
  const audio = byId('playlist-audio');
  const play = byId('play');
  const progress = byId('progress');
  const elapsedClock = byId('player-elapsed');
  const durationClock = byId('player-duration');
  const volume = byId('volume');
  const mute = byId('mute');
  const status = byId('player-status');
  const navigation = [['previous', -1], ['next', 1], ['carousel-prev', -1], ['carousel-next', 1]]
    .map(([id, offset]) => [byId(id), offset]);
  let selectedIndex = 0;
  let selectedSource = '';
  let wantsPlayback = false;
  let playRequest = 0;
  let seekDuration = 0;
  let scrubbing = false;

  function setPlaybackButton(playing) {
    play.dataset.playing = String(playing);
    play.setAttribute('aria-label', playing ? '一時停止' : '再生');
  }

  function formatTime(seconds) {
    const wholeSeconds = Math.floor(seconds);
    return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
  }

  function updateProgress(percent) {
    const elapsedTime = formatTime(percent * seekDuration / 100);
    const totalTime = formatTime(seekDuration);
    progress.value = percent;
    progress.style.setProperty('--progress', `${percent}%`);
    progress.setAttribute('aria-valuetext', `${elapsedTime} ／ ${totalTime}`);
    if (elapsedClock.textContent !== elapsedTime) elapsedClock.textContent = elapsedTime;
    if (durationClock.textContent !== totalTime) durationClock.textContent = totalTime;
  }

  function updateVolume() {
    const level = Math.round(audio.volume * 100);
    const isSilent = audio.muted || level === 0;
    volume.value = level;
    volume.style.setProperty('--progress', `${level}%`);
    mute.dataset.muted = String(isSilent);
    mute.setAttribute('aria-label', isSilent ? '消音を解除' : '消音');
  }

  function syncProgress() {
    const duration = audio.duration;
    seekDuration = selectedSource && !audio.error && Number.isFinite(duration) && duration > 0 ? duration : 0;
    progress.disabled = seekDuration === 0;
    if (!scrubbing) {
      const percent = seekDuration ? Math.min(100, audio.currentTime / seekDuration * 100) : 0;
      updateProgress(percent);
    }
  }

  function syncPlayback() {
    setPlaybackButton(Boolean(selectedSource) && !audio.paused && !audio.ended && !audio.error);
  }

  function pausePlayback() {
    ++playRequest;
    wantsPlayback = false;
    audio.pause();
    setPlaybackButton(false);
    if (selectedSource && !audio.error) status.textContent = '';
  }

  async function startPlayback() {
    wantsPlayback = true;
    if (!selectedSource || (!audio.paused && !audio.ended && !audio.error)) return;
    const request = ++playRequest;
    status.textContent = '曲を読み込み中…';
    if (audio.error) audio.load();
    try {
      await audio.play();
      if (request !== playRequest) return;
      status.textContent = '';
      syncPlayback();
    } catch (error) {
      if (request !== playRequest) return;
      pausePlayback();
      if (error.name === 'AbortError') return;
      status.textContent = error.name === 'NotAllowedError'
        ? 'ブラウザーで再生がブロックされました。'
        : '曲を再生できませんでした。もう一度お試しください。';
    }
  }

  function showArtwork(image, track) {
    const source = track.cover || track.coverFallback;
    image.dataset.fallback = track.cover ? track.coverFallback || '' : '';
    image.hidden = !source;
    if (source) image.src = source;
    else image.removeAttribute('src');
  }

  function useFallbackArtwork(event) {
    const image = event.currentTarget;
    if (image.dataset.fallback) {
      const fallback = image.dataset.fallback;
      delete image.dataset.fallback;
      image.src = fallback;
    } else {
      image.hidden = true;
    }
  }

  function selectTrack(index) {
    if (index < 0 || index >= tracks.length) return;
    ++playRequest;
    audio.pause();
    selectedIndex = index;
    const track = tracks[selectedIndex];
    const hadSource = Boolean(selectedSource);
    selectedSource = typeof track.src === 'string' ? track.src.trim() : '';
    if (selectedSource) audio.src = selectedSource;
    else audio.removeAttribute('src');
    if (selectedSource || hadSource) audio.load();

    title.textContent = track.title;
    artist.textContent = track.artist || '';
    showArtwork(art, track);
    play.disabled = !selectedSource;
    setPlaybackButton(false);
    seekDuration = 0;
    scrubbing = false;
    progress.disabled = true;
    updateProgress(0);
    status.textContent = selectedSource ? '' : '音源がまだ追加されていません。';
    for (const [cardIndex, card] of cards.entries()) {
      const offset = cardIndex - selectedIndex;
      const distance = Math.abs(offset);
      card.style.setProperty('--offset', String(offset));
      card.dataset.distance = String(distance);
      card.tabIndex = offset === 0 ? 0 : -1;
      if (offset === 0) card.setAttribute('aria-current', 'true');
      else card.removeAttribute('aria-current');
      if (distance > 2) card.setAttribute('aria-hidden', 'true');
      else card.removeAttribute('aria-hidden');
    }
    for (const [control, offset] of navigation) {
      const destination = selectedIndex + offset;
      control.disabled = destination < 0 || destination >= tracks.length;
    }
    if (wantsPlayback && selectedSource) void startPlayback();
  }

  function createCard(track, index) {
    const button = document.createElement('button');
    const artwork = document.createElement('span');
    const image = document.createElement('img');
    const caption = document.createElement('span');
    const name = document.createElement('span');
    const performer = document.createElement('span');
    button.type = 'button';
    button.className = 'track-card';
    artwork.className = 'track-cover';
    artwork.setAttribute('aria-hidden', 'true');
    image.alt = '';
    image.loading = 'lazy';
    image.addEventListener('error', useFallbackArtwork);
    showArtwork(image, track);
    artwork.append(image);
    caption.className = 'track-caption';
    name.className = 'track-name';
    name.textContent = track.title;
    performer.className = 'track-artist';
    performer.textContent = track.artist || '';
    caption.append(name, performer);
    button.append(artwork, caption);
    button.addEventListener('click', () => {
      if (selectedIndex !== index) selectTrack(index);
    });
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      selectTrack(selectedIndex + (event.key === 'ArrowLeft' ? -1 : 1));
      cards[selectedIndex].focus({ preventScroll: true });
    });
    return button;
  }

  const cards = tracks.map(createCard);
  trackList.replaceChildren(...cards);
  trackList.hidden = false;
  byId('empty-playlist').hidden = true;
  controls.hidden = false;

  for (const [control, offset] of navigation) {
    control.addEventListener('click', () => selectTrack(selectedIndex + offset));
  }

  let touchStart;
  trackList.addEventListener('touchstart', (event) => { touchStart = event.touches[0]; }, { passive: true });
  trackList.addEventListener('touchcancel', () => { touchStart = undefined; });
  trackList.addEventListener('touchend', (event) => {
    if (!touchStart || tracks.length < 2) return;
    const touch = event.changedTouches[0];
    const dx = touch.screenX - touchStart.screenX;
    const dy = touch.screenY - touchStart.screenY;
    touchStart = undefined;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (event.cancelable) event.preventDefault();
    selectTrack(selectedIndex + (dx < 0 ? 1 : -1));
  });

  progress.addEventListener('input', () => {
    scrubbing = true;
    updateProgress(progress.valueAsNumber);
  });
  progress.addEventListener('change', () => {
    scrubbing = false;
    if (seekDuration > 0) {
      audio.currentTime = progress.valueAsNumber * seekDuration / 100;
      syncProgress();
    }
  });
  for (const event of ['blur', 'pointercancel']) {
    progress.addEventListener(event, () => { scrubbing = false; });
  }
  volume.addEventListener('input', () => {
    audio.volume = volume.valueAsNumber / 100;
    audio.muted = false;
    updateVolume();
  });
  mute.addEventListener('click', () => {
    if (audio.volume === 0) {
      audio.volume = 0.75;
      audio.muted = false;
    } else audio.muted = !audio.muted;
    updateVolume();
  });
  play.addEventListener('click', () => {
    if (audio.paused || audio.ended) void startPlayback();
    else pausePlayback();
  });
  art.addEventListener('error', useFallbackArtwork);
  for (const event of ['loadedmetadata', 'durationchange', 'timeupdate', 'emptied']) {
    audio.addEventListener(event, syncProgress);
  }
  for (const event of ['play', 'pause']) audio.addEventListener(event, syncPlayback);
  audio.addEventListener('volumechange', updateVolume);
  audio.addEventListener('waiting', () => {
    if (wantsPlayback && selectedSource && !audio.paused) status.textContent = '曲を読み込み中…';
  });
  audio.addEventListener('playing', () => {
    if (wantsPlayback && selectedSource && !audio.paused) status.textContent = '';
    syncPlayback();
  });
  audio.addEventListener('error', () => {
    if (!selectedSource || !audio.error) return;
    pausePlayback();
    syncProgress();
    status.textContent = '曲を読み込めませんでした。もう一度お試しください。';
  });
  audio.addEventListener('ended', () => {
    if (!wantsPlayback || !selectedSource || !audio.ended) return;
    if (selectedIndex < tracks.length - 1) selectTrack(selectedIndex + 1);
    else pausePlayback();
  });
  window.addEventListener('xatspace:start-player', () => { void startPlayback(); });
  window.addEventListener('xatspace:close-player', pausePlayback);
  window.addEventListener('pagehide', pausePlayback);
  audio.volume = volume.valueAsNumber / 100;
  updateVolume();
  selectTrack(0);
})();
