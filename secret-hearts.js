(() => {
  'use strict';

  const playlist = document.getElementById('playlist');
  const hunt = document.querySelector('.secret-hunt');
  if (!playlist || !hunt) return;

  const clue = document.getElementById('secret-clue');
  const clueDuration = 25_000;
  const clueRepeatAt = 60_000;
  const tapRevealDuration = 3_000;
  const interactive = 'a[href], button, input, label, textarea, select, summary, [contenteditable], [role="button"], [role="slider"], #love-note, #scene-menu';
  const hearts = [];

  let openHeart;
  let hoveredHeart;
  let revealTimer;
  let hideClueTimer;
  let repeatClueTimer;

  function closeHeart() {
    if (!openHeart) return;
    window.clearTimeout(revealTimer);
    revealTimer = undefined;
    openHeart.marker.setAttribute('aria-expanded', 'false');
    openHeart.photo.hidden = true;
    openHeart = undefined;
  }

  function showHeart(heart) {
    if (hunt.hidden || openHeart === heart) return;
    closeHeart();
    openHeart = heart;
    heart.photo.hidden = false;
    heart.marker.setAttribute('aria-expanded', 'true');
  }

  function revealBriefly(heart) {
    if (hunt.hidden) return;
    if (!heart || (openHeart === heart && revealTimer !== undefined)) {
      closeHeart();
      return;
    }
    showHeart(heart);
    revealTimer = window.setTimeout(closeHeart, tapRevealDuration);
  }

  function heartAt(x, y, target) {
    if (hunt.hidden || target?.closest?.(interactive)) return;
    return hearts.find(({ marker }) => {
      const box = marker.getBoundingClientRect();
      return box.width > 0 && box.height > 0
        && x >= box.left && x < box.right && y >= box.top && y < box.bottom;
    });
  }

  function updateHover(heart) {
    if (hoveredHeart === heart) return;
    hoveredHeart = heart;
    if (heart) showHeart(heart);
    else closeHeart();
  }

  function showClue() {
    if (!clue || playlist.hidden) return;
    clue.hidden = false;
    hideClueTimer = window.setTimeout(() => { clue.hidden = true; }, clueDuration);
  }

  function stopClue() {
    window.clearTimeout(hideClueTimer);
    window.clearTimeout(repeatClueTimer);
    if (clue) clue.hidden = true;
  }

  function startClue() {
    if (!clue || playlist.hidden) return;
    stopClue();
    showClue();
    repeatClueTimer = window.setTimeout(showClue, clueRepeatAt);
  }

  for (const wrapper of hunt.querySelectorAll('.secret-heart')) {
    const marker = wrapper.querySelector('button.secret-heart-marker');
    if (!marker) continue;
    const photo = document.getElementById(marker.getAttribute('aria-controls'));
    if (!photo || !wrapper.contains(photo)) continue;
    const heart = { marker, photo };
    hearts.push(heart);
    marker.addEventListener('click', () => revealBriefly(heart));
  }

  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') updateHover(heartAt(event.clientX, event.clientY, event.target));
  }, { passive: true });
  document.addEventListener('pointerout', (event) => {
    if (event.pointerType === 'mouse' && !event.relatedTarget) updateHover(undefined);
  });
  document.addEventListener('touchmove', (event) => {
    if (hunt.hidden || event.touches.length !== 1) return;
    const { clientX, clientY } = event.touches[0];
    updateHover(heartAt(clientX, clientY, document.elementFromPoint(clientX, clientY)));
  }, { passive: true });
  for (const event of ['touchend', 'touchcancel']) {
    document.addEventListener(event, () => updateHover(undefined), { passive: true });
  }
  document.addEventListener('click', (event) => {
    if (event.target?.closest?.('.secret-heart-marker')) return;
    revealBriefly(heartAt(event.clientX, event.clientY, event.target));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    closeHeart();
    stopClue();
  });
  window.addEventListener('xatspace:start-player', () => {
    hunt.hidden = false;
    startClue();
  });
  window.addEventListener('xatspace:close-player', () => {
    hunt.hidden = true;
    closeHeart();
    stopClue();
    hoveredHeart = undefined;
  });
})();
