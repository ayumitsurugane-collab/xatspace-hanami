(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const videoIdFormat = /^[\w-]{11}$/;
  const tracks = (window.xatPlaylist || []).filter((track) => track?.title && videoIdFormat.test(track.videoId));
  if (!tracks.length) return;

  const controls = byId('player-controls');
  const trackList = byId('track-list');
  const art = byId('track-art');
  const title = byId('track-title');
  const artist = byId('track-artist');
  const panel = byId('video-panel');
  const mount = byId('youtube-player');
  const externalLink = byId('open-youtube');
  const close = byId('close-video');
  const play = byId('play');
  const playExternal = byId('play-external');
  const status = byId('player-status');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let selectedIndex = 0;
  let activeVideo;
  let playerApi;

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

  function destroyVideo() {
    const previous = activeVideo;
    activeVideo = undefined;
    previous?.observer?.disconnect();
    window.clearTimeout(previous?.loadTimeout);
    previous?.player?.destroy();
    mount.replaceChildren();
    setPlaybackButton(false);
  }

  function closeVideo() {
    destroyVideo();
    controls.dataset.videoOpen = 'false';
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
    controls.dataset.videoOpen = 'true';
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
            video.requested = true;
            setPlaybackButton(false);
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
    selectedIndex = (index + tracks.length) % tracks.length;
    const track = tracks[selectedIndex];
    const watchUrl = `https://www.youtube.com/watch?v=${track.videoId}`;
    title.textContent = track.title;
    artist.textContent = track.artist || '';
    externalLink.href = watchUrl;
    playExternal.href = watchUrl;
    externalLink.hidden = Boolean(track.externalOnly);
    play.hidden = Boolean(track.externalOnly);
    playExternal.hidden = !track.externalOnly;
    showArtwork(art, track);
    if (track.externalOnly) closeVideo();
    status.textContent = '';
    for (const card of cards) card.removeAttribute('aria-current');
    const selected = cards[selectedIndex];
    selected.setAttribute('aria-current', 'true');
    if (trackList.clientWidth && selected.getClientRects().length) {
      const listBounds = trackList.getBoundingClientRect();
      const cardBounds = selected.getBoundingClientRect();
      const middle = cardBounds.left - listBounds.left + (cardBounds.width - listBounds.width) / 2;
      const behavior = reducedMotion.matches ? 'instant' : 'smooth';
      trackList.scrollTo({ left: trackList.scrollLeft + middle, behavior });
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
    return button;
  }

  const cards = tracks.map(createCard);
  trackList.replaceChildren(...cards);
  trackList.hidden = false;
  byId('empty-playlist').hidden = true;
  controls.hidden = false;

  for (const [id, offset] of [['previous', -1], ['next', 1]]) {
    const control = byId(id);
    control.disabled = tracks.length < 2;
    control.addEventListener('click', () => selectTrack(selectedIndex + offset, !panel.hidden));
  }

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
  closeVideo();
  selectTrack(0);
})();
