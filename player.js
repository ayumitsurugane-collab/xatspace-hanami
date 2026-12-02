(() => {
  'use strict';

  const tracks = (window.xatPlaylist || []).filter((track) => track?.src && track.title);
  if (!tracks.length) return;

  const byId = (id) => document.getElementById(id);
  const playlist = byId('track-list');
  const cover = byId('track-art');
  const title = byId('track-title');
  const artist = byId('track-artist');
  const audio = byId('audio');
  const play = byId('play');
  const mute = byId('mute');
  const volume = byId('volume');
  const seek = byId('seek');
  const elapsed = byId('elapsed');
  const duration = byId('duration');
  const status = byId('player-status');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let selectedIndex = 0;
  let playbackRequest = 0;

  function formatTime(seconds) {
    const totalSeconds = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
    return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
  }

  function updateTime() {
    const canSeek = Number.isFinite(audio.duration) && audio.duration > 0;
    seek.disabled = !canSeek;
    seek.max = canSeek ? audio.duration : 1;
    seek.value = canSeek ? audio.currentTime : 0;
    elapsed.textContent = formatTime(audio.currentTime);
    duration.textContent = canSeek ? formatTime(audio.duration) : '–:––';
    seek.setAttribute('aria-valuetext', `${elapsed.textContent} de ${duration.textContent}`);
    seek.style.setProperty('--progress', `${canSeek ? audio.currentTime / audio.duration * 100 : 0}%`);
  }

  function updatePlaybackButton() {
    const playing = !audio.paused && !audio.ended;
    play.dataset.playing = String(playing);
    play.setAttribute('aria-label', playing ? 'Pausar' : 'Reproduzir');
  }

  function updateVolume() {
    const silent = audio.muted || audio.volume === 0;
    mute.dataset.muted = String(silent);
    mute.setAttribute('aria-label', silent ? 'Ativar som' : 'Silenciar');
    volume.value = audio.volume;
    volume.style.setProperty('--progress', `${audio.volume * 100}%`);
  }

  async function startPlayback() {
    const request = ++playbackRequest;
    status.textContent = '';
    if (audio.error) audio.load();
    try {
      await audio.play();
    } catch (error) {
      if (request !== playbackRequest || error.name === 'AbortError') return;
      status.textContent = error.name === 'NotAllowedError'
        ? 'Toque em reproduzir para ouvir a faixa.'
        : 'Não foi possível reproduzir esta faixa.';
      updatePlaybackButton();
    }
  }

  function showCover(url) {
    cover.hidden = !url;
    if (url) cover.src = url;
    else cover.removeAttribute('src');
  }

  function changeTrack(index, shouldPlay) {
    selectedIndex = (index + tracks.length) % tracks.length;
    const track = tracks[selectedIndex];
    const selectedCard = cards[selectedIndex];

    ++playbackRequest;
    status.textContent = '';
    audio.src = track.src;
    title.textContent = track.title;
    artist.textContent = track.artist || '';
    showCover(track.cover);
    for (const card of cards) card.removeAttribute('aria-current');
    selectedCard.setAttribute('aria-current', 'true');
    if (playlist.clientWidth && selectedCard.getClientRects().length) {
      const listBounds = playlist.getBoundingClientRect();
      const cardBounds = selectedCard.getBoundingClientRect();
      const middle = cardBounds.left - listBounds.left + (cardBounds.width - listBounds.width) / 2;
      playlist.scrollTo({ left: playlist.scrollLeft + middle, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    }
    updateTime();
    updatePlaybackButton();
    if (shouldPlay) void startPlayback();
  }

  function createCard(track, index) {
    const button = document.createElement('button');
    const artwork = document.createElement('span');
    const caption = document.createElement('span');
    const name = document.createElement('span');
    const performer = document.createElement('span');

    button.type = 'button';
    button.className = 'track-card';
    artwork.className = 'track-cover';
    artwork.setAttribute('aria-hidden', 'true');
    caption.className = 'track-caption';
    name.className = 'track-name';
    name.textContent = track.title;
    performer.className = 'track-artist';
    performer.textContent = track.artist || '';
    if (track.cover) {
      const image = new Image();
      image.alt = '';
      image.loading = 'lazy';
      image.addEventListener('error', () => image.remove(), { once: true });
      image.src = track.cover;
      artwork.append(image);
    }
    caption.append(name, performer);
    button.append(artwork, caption);
    button.addEventListener('click', () => {
      if (index === selectedIndex) void startPlayback();
      else changeTrack(index, true);
    });
    return button;
  }

  function stepTrack(offset) {
    changeTrack(selectedIndex + offset, !audio.paused && !audio.ended);
  }

  const cards = tracks.map(createCard);
  playlist.replaceChildren(...cards);
  playlist.hidden = false;
  byId('empty-playlist').hidden = true;
  byId('player-controls').hidden = false;

  const backward = [byId('carousel-prev'), byId('previous')];
  const forward = [byId('carousel-next'), byId('next')];
  for (const button of backward) {
    button.hidden = tracks.length < 2 && button.id === 'carousel-prev';
    button.disabled = tracks.length < 2;
    button.addEventListener('click', () => stepTrack(-1));
  }
  for (const button of forward) {
    button.hidden = tracks.length < 2 && button.id === 'carousel-next';
    button.disabled = tracks.length < 2;
    button.addEventListener('click', () => stepTrack(1));
  }

  cover.addEventListener('error', () => { cover.hidden = true; });
  play.addEventListener('click', () => {
    if (audio.paused || audio.ended) void startPlayback();
    else {
      ++playbackRequest;
      audio.pause();
    }
  });
  mute.addEventListener('click', () => {
    if (audio.volume === 0) {
      audio.volume = 0.75;
      audio.muted = false;
    } else audio.muted = !audio.muted;
  });
  volume.addEventListener('input', () => {
    audio.volume = volume.valueAsNumber;
    audio.muted = false;
  });
  seek.addEventListener('input', () => {
    if (!seek.disabled) audio.currentTime = seek.valueAsNumber;
    updateTime();
  });

  for (const event of ['timeupdate', 'durationchange', 'loadedmetadata', 'emptied']) {
    audio.addEventListener(event, updateTime);
  }
  for (const event of ['play', 'pause', 'ended']) {
    audio.addEventListener(event, updatePlaybackButton);
  }
  audio.addEventListener('volumechange', updateVolume);
  audio.addEventListener('waiting', () => { status.textContent = 'Carregando faixa…'; });
  audio.addEventListener('playing', () => { status.textContent = ''; });
  audio.addEventListener('pause', () => {
    if (!audio.error) status.textContent = '';
  });
  audio.addEventListener('error', () => {
    status.textContent = 'Esta faixa está indisponível.';
    updatePlaybackButton();
  });
  audio.addEventListener('ended', () => {
    if (tracks.length > 1 && selectedIndex < tracks.length - 1) changeTrack(selectedIndex + 1, true);
  });

  audio.volume = volume.valueAsNumber;
  updateVolume();
  changeTrack(0, false);
})();
