(() => {
  const body = document.body;
  const intro = document.getElementById('intro');
  const avatarFrame = document.getElementById('intro-avatar');
  const avatarRefreshInterval = 30_000;
  const entry = document.getElementById('enter');
  const playlist = document.getElementById('playlist');
  const heading = document.getElementById('playlist-heading');
  const back = document.getElementById('back');
  const loveNote = document.getElementById('love-note');
  const noteSummary = loveNote.querySelector('summary');
  const noteText = noteSummary.querySelector('.love-note-text');
  const noteLetters = Array.from(noteText.textContent);
  const noteWritten = document.createTextNode(noteText.textContent);
  const notePending = document.createElement('span');
  const noteTiming = { letter: 36, hold: 8000, rest: 3500, opening: 430 };
  const video = document.getElementById('embrace');
  const scenePicker = document.getElementById('scene-picker');
  const sceneMenu = document.getElementById('scene-menu');
  const sceneOptions = sceneMenu.querySelectorAll('[data-scene]');
  const motionButton = document.getElementById('motion');
  const motionLabel = document.getElementById('motion-label');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.getElementById('petals');
  const context = canvas.getContext('2d');
  const layers = [
    { kind: 'mote', count: 11, density: 175, depth: 0 },
    { kind: 'petal', count: 7, density: 260, depth: 0.18 },
    { kind: 'petal', count: 5, density: 210, depth: 0.53 },
    { kind: 'petal', count: 3, density: 365, depth: 1 },
  ];
  const colors = [
    ['#fff2dd', '#f5b6aa', '#ad4e71'],
    ['#ffe8ec', '#f3a2bf', '#a44070'],
    ['#f8e8ff', '#d9a9e2', '#86598e'],
  ];
  const petalSprites = context ? colors.map(makePetalSprite) : [];
  const moteSprites = context ? [makeMoteSprite('255, 199, 146'), makeMoteSprite('243, 171, 225')] : [];
  const particles = layers.map(() => []);
  let width = 0;
  let height = 0;
  let frame = 0;
  let previousTime = 0;
  let motionPaused = reducedMotion.matches;
  let currentScene = sceneMenu.querySelector('[aria-pressed="true"]');
  let currentAvatar;
  let avatarPending = false;
  let noteTimer = 0;
  let noteLength = 0;

  noteSummary.setAttribute('aria-label', noteText.textContent);
  noteText.setAttribute('aria-hidden', 'true');
  notePending.className = 'love-note-pending';
  noteText.replaceChildren(noteWritten, notePending);

  function avatarSources(value) {
    if (typeof value !== 'string' && typeof value !== 'number') return [];
    const setting = String(value).trim();
    if (/^\d+$/.test(setting)) return [`https://xat.me/web_gear/chat/av/${setting}.png`];

    return setting.split(/#(?=(?:https?:)?\/\/)/).flatMap((candidate) => {
      if (!/^(?:https?:)?\/\//i.test(candidate)) return [];
      try {
        const url = new URL(candidate, 'https://xat.me');
        if (url.protocol === 'http:') url.protocol = 'https:';
        return url.protocol === 'https:' && !url.username && !url.password ? [url.href] : [];
      } catch {
        return [];
      }
    });
  }

  async function loadProfilePhoto() {
    if (intro.hidden || document.hidden || avatarPending) return;
    avatarPending = true;
    const endpoint = new URL('https://xat.me/web_gear/chat/profile2.php');
    endpoint.search = new URLSearchParams({ n: 'TommyShelby', cb: String(Date.now()) });

    try {
      const response = await fetch(endpoint, { cache: 'no-store', credentials: 'omit' });
      if (!response.ok) return;
      const profile = (await response.json()).Err?.Media;
      if (!profile) return;
      const sources = new Set([...avatarSources(profile.avatar2), ...avatarSources(profile.avatar)]);

      for (const source of sources) {
        if (source === currentAvatar) return;
        const image = new Image(152, 152);
        image.alt = 'xatのプロフィール写真';
        image.referrerPolicy = 'no-referrer';
        image.src = source;
        try {
          await image.decode();
          if (intro.hidden || document.hidden) return;
          avatarFrame.replaceChildren(image);
          avatarFrame.hidden = false;
          currentAvatar = source;
          return;
        } catch {
          continue;
        }
      }
    } catch {
      // The entry button stays available if the public profile is temporarily unreachable.
    } finally {
      avatarPending = false;
    }
  }

  function makeSprite() {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 96;
    return sprite;
  }

  function makePetalSprite([light, middle, dark]) {
    const sprite = makeSprite();
    const paint = sprite.getContext('2d');
    const pigment = paint.createLinearGradient(24, 21, 67, 79);
    pigment.addColorStop(0, light);
    pigment.addColorStop(0.53, middle);
    pigment.addColorStop(1, dark);

    // A single sakura petal has a shallow notch and a tapered base.
    paint.beginPath();
    paint.moveTo(50, 81);
    paint.bezierCurveTo(36, 73, 18, 54, 20, 35);
    paint.bezierCurveTo(22, 21, 34, 14, 43, 19);
    paint.bezierCurveTo(46, 21, 45, 26, 48, 28);
    paint.bezierCurveTo(54, 17, 64, 17, 72, 24);
    paint.bezierCurveTo(86, 39, 71, 68, 50, 81);
    paint.closePath();
    paint.shadowColor = 'rgb(54 12 48 / 55%)';
    paint.shadowBlur = 9;
    paint.shadowOffsetY = 4;
    paint.fillStyle = pigment;
    paint.fill();
    paint.shadowColor = 'transparent';
    paint.strokeStyle = 'rgb(86 36 69 / 40%)';
    paint.lineWidth = 2;
    paint.stroke();

    paint.beginPath();
    paint.moveTo(49, 73);
    paint.quadraticCurveTo(40, 50, 48, 35);
    paint.moveTo(47, 65);
    paint.quadraticCurveTo(41, 51, 33, 45);
    paint.strokeStyle = 'rgb(255 239 241 / 54%)';
    paint.lineWidth = 2.2;
    paint.lineCap = 'round';
    paint.stroke();
    return sprite;
  }

  function makeMoteSprite(color) {
    const sprite = makeSprite();
    const paint = sprite.getContext('2d');
    const glow = paint.createRadialGradient(48, 48, 0, 48, 48, 45);
    glow.addColorStop(0, 'rgb(255 248 226 / 100%)');
    glow.addColorStop(0.18, `rgba(${color}, 0.93)`);
    glow.addColorStop(0.41, `rgba(${color}, 0.27)`);
    glow.addColorStop(1, `rgba(${color}, 0)`);
    paint.fillStyle = glow;
    paint.fillRect(0, 0, 96, 96);
    return sprite;
  }

  function makeParticle(layer, index) {
    const { depth, kind } = layer;
    const mote = kind === 'mote';
    return {
      x: (0.21 + index * 0.618 + depth * 0.18) % 1,
      y: (0.36 + index * 0.414 + depth * 0.34) % 1,
      size: mote ? 7 + Math.random() * 13 : 10 + depth * 23 + Math.random() * 10,
      opacity: mote ? 0.35 + Math.random() * 0.37 : 0.49 + depth * 0.27 + Math.random() * 0.18,
      phase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      spin: (index % 2 ? 1 : -1) * (0.3 + Math.random() * 0.8),
      drift: mote ? 7 + Math.random() * 16 : 18 + depth * 67 + Math.random() * 27,
      fall: mote ? -4 - Math.random() * 6 : 10 + depth * 20 + Math.random() * 14,
      depth,
      mote,
      sprite: mote ? moteSprites[index % moteSprites.length] : petalSprites[index % petalSprites.length],
    };
  }

  function resize() {
    if (!context) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    context.setTransform(density, 0, 0, density, 0, 0);
    layers.forEach((layer, index) => {
      const group = particles[index];
      const count = layer.count + Math.round(Math.min(width, 1600) / layer.density);
      group.length = Math.min(group.length, count);
      while (group.length < count) group.push(makeParticle(layer, group.length));
    });
    draw(0);
  }

  function drawParticle(particle, delta, scale) {
    particle.phase += delta * (0.85 + particle.depth * 0.95);
    particle.rotation += delta * particle.spin;
    const gust = Math.sin(particle.phase);
    const size = particle.size * scale;
    const paddingX = size / width;
    const paddingY = size / height;
    particle.x -= delta * (particle.drift + gust * 11) * scale / width;
    particle.y += delta * (particle.fall + gust * 10) * scale / height;
    if (particle.x < -paddingX) particle.x += 1 + paddingX * 2;
    if (particle.x > 1 + paddingX) particle.x -= 1 + paddingX * 2;
    if (particle.y > 1 + paddingY) particle.y -= 1 + paddingY * 2;
    if (particle.y < -paddingY) particle.y += 1 + paddingY * 2;

    context.save();
    context.translate(particle.x * width, particle.y * height);
    if (particle.mote) {
      context.globalAlpha = particle.opacity * (0.72 + gust * 0.28);
    } else {
      const flip = 0.28 + 0.72 * Math.abs(Math.cos(particle.phase * 1.28));
      context.rotate(particle.rotation + gust * 0.26);
      context.scale(flip, 1);
      context.globalAlpha = particle.opacity * (0.72 + flip * 0.28);
    }
    context.drawImage(particle.sprite, -size * 0.5, -size * 0.5, size, size);
    context.restore();
  }

  function draw(delta) {
    if (!context || !width || !height) return;
    context.clearRect(0, 0, width, height);
    const scale = Math.min(1, Math.max(0.72, width / 800));
    for (const group of particles) {
      for (const particle of group) drawParticle(particle, delta, scale);
    }
  }

  function animate(now) {
    draw(previousTime ? Math.min((now - previousTime) / 1000, 0.05) : 0);
    previousTime = now;
    frame = requestAnimationFrame(animate);
  }

  function renderLoveNote() {
    noteWritten.data = noteLetters.slice(0, noteLength).join('');
    notePending.textContent = noteLetters.slice(noteLength).join('');
  }

  function showLoveNote() {
    window.clearTimeout(noteTimer);
    delete loveNote.dataset.phase;
    noteLength = noteLetters.length;
    renderLoveNote();

    if (playlist.hidden || motionPaused || reducedMotion.matches || loveNote.open || noteSummary.matches(':focus-visible')) return;

    noteTimer = window.setTimeout(() => {
      loveNote.dataset.phase = 'rest';
      noteTimer = window.setTimeout(startLoveNote, noteTiming.rest);
    }, noteTiming.hold);
  }

  function typeLoveNote() {
    noteLength += 1;
    renderLoveNote();
    if (noteLength === noteLetters.length) {
      showLoveNote();
    } else {
      noteTimer = window.setTimeout(typeLoveNote, noteTiming.letter);
    }
  }

  function startLoveNote(delay = 0) {
    window.clearTimeout(noteTimer);
    if (motionPaused || reducedMotion.matches || loveNote.open || noteSummary.matches(':focus-visible')) {
      showLoveNote();
      return;
    }

    delete loveNote.dataset.phase;
    noteLength = 0;
    renderLoveNote();
    noteTimer = window.setTimeout(typeLoveNote, delay);
  }

  function setMotion(paused) {
    motionPaused = paused;
    showLoveNote();
    motionLabel.textContent = paused ? '再開' : '停止';
    motionButton.setAttribute('aria-pressed', String(paused));
    motionButton.setAttribute('aria-label', paused ? '背景のアニメーションを再開' : '背景のアニメーションを一時停止');
    cancelAnimationFrame(frame);
    previousTime = 0;
    if (paused) {
      video.pause();
    } else {
      video.play().catch(() => {});
      if (context) frame = requestAnimationFrame(animate);
    }
  }

  function selectScene(option) {
    if (option === currentScene) return;

    currentScene.setAttribute('aria-pressed', 'false');
    option.setAttribute('aria-pressed', 'true');
    currentScene = option;

    const name = option.dataset.scene;
    const poster = option.querySelector('img').src;
    const source = name === 'embrace' ? 'abraco-completo' : name;
    video.pause();
    video.parentElement.style.backgroundImage = `url("${poster}")`;
    video.poster = poster;
    video.src = `assets/${source}.mp4`;
    if (!motionPaused) video.play().catch(() => {});
  }

  sceneOptions.forEach((option) => option.addEventListener('click', () => {
    selectScene(option);
    sceneMenu.hidePopover();
    scenePicker.focus({ preventScroll: true });
  }));

  entry.addEventListener('click', () => {
    intro.hidden = true;
    playlist.hidden = false;
    back.hidden = false;
    body.dataset.view = 'playlist';
    window.dispatchEvent(new Event('xatspace:start-player'));
    heading.focus();
    startLoveNote(noteTiming.opening);
  });

  back.addEventListener('click', () => {
    window.dispatchEvent(new Event('xatspace:close-player'));
    loveNote.open = false;
    playlist.hidden = true;
    back.hidden = true;
    showLoveNote();
    intro.hidden = false;
    body.dataset.view = 'intro';
    entry.focus();
    void loadProfilePhoto();
  });

  loveNote.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse' && loveNote.dataset.phase !== 'rest') {
      loveNote.open = true;
      showLoveNote();
    }
  });
  loveNote.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') loveNote.open = false;
  });
  loveNote.addEventListener('toggle', showLoveNote);
  noteSummary.addEventListener('focus', () => {
    if (noteSummary.matches(':focus-visible')) showLoveNote();
  });
  noteSummary.addEventListener('blur', showLoveNote);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && loveNote.open) loveNote.open = false;
  });

  motionButton.addEventListener('click', () => setMotion(!motionPaused));
  reducedMotion.addEventListener('change', (event) => setMotion(event.matches));
  window.addEventListener('resize', resize);
  window.addEventListener('focus', loadProfilePhoto);
  window.addEventListener('pageshow', loadProfilePhoto);
  document.addEventListener('visibilitychange', loadProfilePhoto);
  window.setInterval(loadProfilePhoto, avatarRefreshInterval);
  resize();
  setMotion(motionPaused);
  void loadProfilePhoto();
})();
