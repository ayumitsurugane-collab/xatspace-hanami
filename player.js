(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const videoIdFormat = /^[\w-]{11}$/;
  const tracks = (window.xatPlaylist || []).filter((track) => track?.title && videoIdFormat.test(track.videoId));
  if (!tracks.length) return;

  const controls = byId('player-controls');
  const trackList = byId('track-list');
  const art = byId('mini-art');
  const title = byId('track-title');
  const artist = byId('track-artist');
  const panel = byId('video-panel');
  const mount = byId('youtube-player');
  const externalLink = byId('open-youtube');
  const close = byId('close-video');
  const play = byId('play');
  const playExternal = byId('play-external');
  const progress = byId('progress');
  const volume = byId('volume');
  const mute = byId('mute');
  const status = byId('player-status');
  const navigation = [['previous', -1], ['next', 1], ['carousel-prev', -1], ['carousel-next', 1]]
    .map(([id, offset]) => [byId(id), offset]);
  let selectedIndex = 0;
  let activeVideo;
  let playerApi;
  let volumeLevel = volume.valueAsNumber;
  let muted = false;
  let seekDuration = 0;
  let scrubbing = false;
  let holdProgressUntil = 0;

  function loadYouTubeApi() {
    if (typeof window.YT?.Player === 'function') return Promise.resolve(window.YT);
    if (!playerApi) {
      playerApi = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        const timeout = window.setTimeout(fail, 12000);

        function fail() {
          window.clearTimeout(timeout);
          script.remove();
          reject(new Error('YouTube Player API indisponível.'));
        }

        window.onYouTubeIframeAPIReady = () => {
          window.clearTimeout(timeout);
          resolve(window.YT);
        };
        script.addEventListener('error', fail, { once: true });
        document.head.append(script);
      });
      playerApi.catch(() => { playerApi = undefined; });
    }
    return playerApi;
  }

  function setPlaybackButton(playing) {
    play.dataset.playing = String(playing);
    play.setAttribute('aria-label', playing ? 'Pausar' : 'Reproduzir');
  }

  function formatTime(seconds) {
    const wholeSeconds = Math.floor(seconds);
    return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
  }

  function updateProgress(percent) {
    progress.value = percent;
    progress.style.setProperty('--progress', `${percent}%`);
    progress.setAttribute('aria-valuetext', `${formatTime(percent * seekDuration / 100)} de ${formatTime(seekDuration)}`);
  }

  function updateVolume() {
    const isSilent = muted || volumeLevel === 0;
    volume.value = volumeLevel;
    volume.style.setProperty('--progress', `${volumeLevel}%`);
    mute.dataset.muted = String(isSilent);
    mute.setAttribute('aria-label', isSilent ? 'Ativar som' : 'Silenciar');
  }

  function applyVolume() {
    updateVolume();
    if (!activeVideo?.ready) return;
    const player = activeVideo.player;
    player.setVolume(volumeLevel);
    if (muted) player.mute();
    else player.unMute();
  }

  function syncPlayerControls(video) {
    if (video !== activeVideo || !video.ready) return;
    const player = video.player;
    const duration = player.getDuration();
    const time = player.getCurrentTime();
    seekDuration = Number.isFinite(duration) ? duration : 0;
    progress.disabled = seekDuration <= 0;
    if (!scrubbing && Date.now() >= holdProgressUntil) {
      const percent = seekDuration && Number.isFinite(time) ? Math.min(100, time / seekDuration * 100) : 0;
      updateProgress(percent);
    }
    const playerVolume = player.getVolume();
    if (Number.isFinite(playerVolume)) volumeLevel = playerVolume;
    muted = player.isMuted();
    updateVolume();
  }

  function destroyVideo() {
    const previous = activeVideo;
    activeVideo = undefined;
    previous?.observer?.disconnect();
    window.clearTimeout(previous?.loadTimeout);
    window.clearInterval(previous?.syncControls);
    previous?.player?.destroy();
    mount.replaceChildren();
    setPlaybackButton(false);
    seekDuration = 0;
    holdProgressUntil = 0;
    scrubbing = false;
    progress.disabled = true;
    updateProgress(0);
  }

  function closeVideo() {
    destroyVideo();
    panel.hidden = true;
    status.textContent = '';
  }

  function playWhenVisible(video) {
    if (video !== activeVideo || !video.ready || !video.onScreen || video.requested || document.hidden) return;
    video.requested = true;
    video.player.playVideo();
  }

  function updatePlayerState(video, state, YT) {
    if (video !== activeVideo) return;
    setPlaybackButton(state === YT.PlayerState.PLAYING || state === YT.PlayerState.BUFFERING);
    if (state === YT.PlayerState.PLAYING) status.textContent = '';
    if (state === YT.PlayerState.ENDED) {
      if (selectedIndex < tracks.length - 1) selectTrack(selectedIndex + 1, true);
      else closeVideo();
    }
  }

  function createFrame(track) {
    const frame = document.createElement('iframe');
    const url = new URL(`https://www.youtube.com/embed/${track.videoId}`);
    url.search = new URLSearchParams({ enablejsapi: '1', origin: window.location.origin, playsinline: '1', controls: '1', rel: '0' });
    frame.id = 'youtube-frame';
    frame.title = `${track.title} — YouTube`;
    frame.width = '480';
    frame.height = '270';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = url.href;
    return frame;
  }

  async function openVideo(track, scrollToVideo = false) {
    const focusWasInPlayer = document.activeElement === play || document.activeElement === activeVideo?.frame;
    destroyVideo();
    if (!/^https?:$/.test(window.location.protocol)) {
      status.textContent = 'Abra a faixa no YouTube ou use a prévia pelo servidor para tocar aqui.';
      return;
    }

    const frame = createFrame(track);
    const video = { frame, ready: false, onScreen: false, requested: false };
    activeVideo = video;
    panel.hidden = false;
    mount.replaceChildren(frame);
    status.textContent = 'Carregando vídeo…';
    if (focusWasInPlayer) close.focus({ preventScroll: true });
    if (scrollToVideo) frame.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (typeof IntersectionObserver === 'function') {
      video.observer = new IntersectionObserver(([entry]) => {
        video.onScreen = entry.intersectionRatio >= 0.51;
        playWhenVisible(video);
      }, { threshold: 0.51 });
      video.observer.observe(frame);
    }
    video.loadTimeout = window.setTimeout(() => {
      if (video === activeVideo && !video.ready) status.textContent = 'Se o vídeo não carregar, abra a faixa no YouTube.';
    }, 12000);

    try {
      const YT = await loadYouTubeApi();
      if (video !== activeVideo) return;
      video.player = new YT.Player(frame.id, {
        events: {
          onReady(event) {
            if (video !== activeVideo) return;
            window.clearTimeout(video.loadTimeout);
            video.player = event.target;
            video.ready = true;
            status.textContent = '';
            applyVolume();
            video.syncControls = window.setInterval(() => syncPlayerControls(video), 500);
            playWhenVisible(video);
          },
          onStateChange(event) { updatePlayerState(video, event.data, YT); },
          onAutoplayBlocked() {
            if (video === activeVideo) {
              setPlaybackButton(false);
              status.textContent = 'Use o botão de reprodução no vídeo.';
            }
          },
          onError(event) {
            if (video !== activeVideo) return;
            window.clearTimeout(video.loadTimeout);
            window.clearInterval(video.syncControls);
            video.requested = true;
            setPlaybackButton(false);
            progress.disabled = true;
            status.textContent = [101, 150].includes(event.data)
              ? 'Este vídeo só pode ser reproduzido no YouTube.'
              : 'O vídeo ficou indisponível aqui. Abra a faixa no YouTube.';
          },
        },
      });
    } catch {
      if (video === activeVideo) {
        window.clearTimeout(video.loadTimeout);
        status.textContent = 'Use o botão de reprodução no vídeo ou abra a faixa no YouTube.';
      }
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

  function selectTrack(index, keepVideoOpen = false) {
    if (index < 0 || index >= tracks.length) return;
    selectedIndex = index;
    const track = tracks[selectedIndex];
    const watchId = videoIdFormat.test(track.watchId) ? track.watchId : track.videoId;
    const watchUrl = `https://www.youtube.com/watch?v=${watchId}`;
    title.textContent = track.title;
    artist.textContent = track.artist || '';
    externalLink.href = watchUrl;
    playExternal.href = watchUrl;
    externalLink.hidden = Boolean(track.externalOnly);
    play.hidden = Boolean(track.externalOnly);
    playExternal.hidden = !track.externalOnly;
    volume.disabled = Boolean(track.externalOnly);
    mute.disabled = Boolean(track.externalOnly);
    showArtwork(art, track);
    if (track.externalOnly) closeVideo();
    status.textContent = '';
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
    if (keepVideoOpen && !track.externalOnly) void openVideo(track);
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
      if (selectedIndex !== index) selectTrack(index, !panel.hidden);
    });
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      selectTrack(selectedIndex + (event.key === 'ArrowLeft' ? -1 : 1), !panel.hidden);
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
    control.addEventListener('click', () => selectTrack(selectedIndex + offset, !panel.hidden));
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
    selectTrack(selectedIndex + (dx < 0 ? 1 : -1), !panel.hidden);
  });

  progress.addEventListener('input', () => {
    scrubbing = true;
    updateProgress(progress.valueAsNumber);
  });
  progress.addEventListener('change', () => {
    scrubbing = false;
    if (activeVideo?.ready && seekDuration > 0) {
      holdProgressUntil = Date.now() + 800;
      activeVideo.player.seekTo(progress.valueAsNumber * seekDuration / 100, true);
    }
  });
  for (const event of ['blur', 'pointercancel']) {
    progress.addEventListener(event, () => { scrubbing = false; });
  }
  volume.addEventListener('input', () => {
    volumeLevel = volume.valueAsNumber;
    muted = false;
    applyVolume();
  });
  mute.addEventListener('click', () => {
    if (volumeLevel === 0) {
      volumeLevel = 75;
      muted = false;
    } else muted = !muted;
    applyVolume();
  });
  play.addEventListener('click', () => {
    if (!activeVideo) void openVideo(tracks[selectedIndex], true);
    else if (!activeVideo.ready) activeVideo.frame.focus();
    else if (play.dataset.playing === 'true') activeVideo.player.pauseVideo();
    else activeVideo.player.playVideo();
  });
  close.addEventListener('click', () => {
    closeVideo();
    play.focus({ preventScroll: true });
  });
  art.addEventListener('error', useFallbackArtwork);
  document.addEventListener('visibilitychange', () => {
    if (activeVideo) playWhenVisible(activeVideo);
  });
  window.addEventListener('xatspace:close-player', closeVideo);
  window.addEventListener('pagehide', closeVideo);
  updateVolume();
  closeVideo();
  selectTrack(0);
})();
