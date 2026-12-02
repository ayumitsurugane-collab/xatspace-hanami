(() => {
  const body = document.body;
  const intro = document.getElementById('intro');
  const entry = document.getElementById('enter');
  const playlist = document.getElementById('playlist');
  const heading = document.getElementById('playlist-heading');
  const back = document.getElementById('back');
  const video = document.getElementById('embrace');
  const audio = document.getElementById('audio');
  const motionButton = document.getElementById('motion');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.getElementById('petals');
  const context = canvas.getContext('2d');
  const petals = [];
  let width = 0;
  let height = 0;
  let frame = 0;
  let previousTime = 0;
  let motionPaused = reducedMotion.matches;

  function makeParticle(glint) {
    return {
      x: Math.random(),
      y: Math.random(),
      size: glint ? 0.45 + Math.random() * 1.55 : 2.5 + Math.random() * 5.3,
      opacity: 0.24 + Math.random() * 0.52,
      phase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.9,
      speed: glint ? -9 - Math.random() * 10 : 14 + Math.random() * 34,
      glint,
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
    const count = Math.round(Math.min(74, Math.max(29, width / 19)));
    petals.length = Math.min(petals.length, count);
    while (petals.length < count) petals.push(makeParticle(petals.length % 5 < 2));
    draw(0);
  }

  function drawPetal(size, angle) {
    const flip = 0.25 + 0.75 * Math.abs(Math.cos(angle));
    context.scale(flip, 1);
    context.beginPath();
    context.moveTo(0, size * 0.92);
    context.bezierCurveTo(-size * 0.8, size * 0.46, -size * 0.8, -size * 0.54, -size * 0.23, -size * 0.74);
    context.quadraticCurveTo(-size * 0.06, -size * 0.72, 0, -size * 0.54);
    context.quadraticCurveTo(size * 0.13, -size * 0.78, size * 0.34, -size * 0.71);
    context.bezierCurveTo(size * 0.86, -size * 0.45, size * 0.58, size * 0.47, 0, size * 0.92);
    context.fillStyle = '#ffd1da';
    context.fill();
  }

  function draw(delta) {
    if (!context || !width || !height) return;
    context.clearRect(0, 0, width, height);
    for (const petal of petals) {
      petal.phase += delta * 0.83;
      petal.rotation += delta * petal.spin;
      petal.x += delta * (7 + Math.sin(petal.phase) * 17) / width;
      petal.y += delta * petal.speed / height;
      if (petal.y > 1.04) petal.y = -0.04;
      if (petal.y < -0.04) petal.y = 1.04;
      if (petal.x > 1.04) petal.x = -0.04;
      if (petal.x < -0.04) petal.x = 1.04;

      context.save();
      context.translate(petal.x * width, petal.y * height);
      context.rotate(petal.rotation);
      context.globalAlpha = petal.opacity * (petal.glint ? 0.72 + Math.sin(petal.phase) * 0.28 : 1);
      if (petal.glint) {
        context.shadowColor = '#ffcf9b';
        context.shadowBlur = 7;
        context.fillStyle = '#ffe3b3';
        context.beginPath();
        context.arc(0, 0, petal.size, 0, Math.PI * 2);
        context.fill();
      } else {
        drawPetal(petal.size, petal.phase);
      }
      context.restore();
    }
  }

  function animate(now) {
    draw(previousTime ? Math.min((now - previousTime) / 1000, 0.05) : 0);
    previousTime = now;
    frame = requestAnimationFrame(animate);
  }

  function setMotion(paused) {
    motionPaused = paused;
    motionButton.setAttribute('aria-pressed', String(paused));
    motionButton.setAttribute('aria-label', paused ? 'Ativar animação do fundo' : 'Pausar animação do fundo');
    cancelAnimationFrame(frame);
    previousTime = 0;
    if (paused) {
      video.pause();
    } else {
      video.play().catch(() => {});
      if (context) frame = requestAnimationFrame(animate);
    }
  }

  entry.addEventListener('click', () => {
    intro.hidden = true;
    playlist.hidden = false;
    body.dataset.view = 'playlist';
    heading.focus();
    if (!document.getElementById('player-controls').hidden && audio.paused) {
      document.getElementById('play').click();
    }
  });

  back.addEventListener('click', () => {
    audio.pause();
    playlist.hidden = true;
    intro.hidden = false;
    body.dataset.view = 'intro';
    entry.focus();
  });

  motionButton.addEventListener('click', () => setMotion(!motionPaused));
  reducedMotion.addEventListener('change', (event) => setMotion(event.matches));
  window.addEventListener('resize', resize);
  resize();
  setMotion(motionPaused);
})();
