(() => {
  'use strict';

  const playlist = document.getElementById('playlist');
  if (!playlist) return;

  const clue = document.getElementById('secret-clue');
  const clueKey = 'hanami-secret-clue-seen';
  const clueDuration = 14_000;
  const interactive = 'a[href], button, input, label, textarea, select, summary, [contenteditable], [role="button"], [role="slider"], #love-note, #scene-menu';
  const hearts = [];

  let openHeart;
  let hoveredHeart;
  let pinned = false;
  let clueSeen = false;
  let clueTimer;

  function closeHeart() {
    if (!openHeart) return;
    openHeart.marker.setAttribute('aria-expanded', 'false');
    openHeart.photo.hidden = true;
    openHeart = undefined;
    pinned = false;
  }

  function showHeart(heart, keepOpen) {
    if (playlist.hidden) return;
    if (openHeart !== heart) {
      closeHeart();
      openHeart = heart;
      heart.photo.hidden = false;
      heart.marker.setAttribute('aria-expanded', 'true');
    }
    pinned = keepOpen;
  }

  function toggleHeart(heart) {
    if (!heart || (openHeart === heart && pinned)) closeHeart();
    else showHeart(heart, true);
  }

  function heartAt(x, y, target) {
    if (playlist.hidden || target?.closest?.(interactive)) return;
    return hearts.find(({ marker }) => {
      const box = marker.getBoundingClientRect();
      return box.width > 0 && box.height > 0
        && x >= box.left && x < box.right && y >= box.top && y < box.bottom;
    });
  }

  function updateHover(heart) {
    if (hoveredHeart === heart) return;
    hoveredHeart = heart;
    if (pinned) return;
    if (heart) showHeart(heart, false);
    else closeHeart();
  }

  function showClue() {
    if (!clue || clueSeen || playlist.hidden) return;
    try {
      if (window.localStorage.getItem(clueKey) !== null) {
        clueSeen = true;
        return;
      }
    } catch {
      // Keep the notice state in memory if the browser blocks storage.
    }
    clue.hidden = false;
    clueSeen = true;
    clueTimer = window.setTimeout(hideClue, clueDuration);
    try {
      window.localStorage.setItem(clueKey, '1');
    } catch {
      // It stays dismissed for the lifetime of this page.
    }
  }

  function hideClue() {
    window.clearTimeout(clueTimer);
    clueTimer = undefined;
    if (clue) clue.hidden = true;
  }

  for (const wrapper of document.querySelectorAll('.secret-heart')) {
    const marker = wrapper.querySelector('button.secret-heart-marker');
    if (!marker) continue;
    const photo = document.getElementById(marker.getAttribute('aria-controls'));
    if (!photo || !wrapper.contains(photo)) continue;
    const heart = { marker, photo };
    hearts.push(heart);
    marker.addEventListener('click', () => toggleHeart(heart));
  }

  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') updateHover(heartAt(event.clientX, event.clientY, event.target));
  }, { passive: true });
  document.addEventListener('pointerout', (event) => {
    if (event.pointerType === 'mouse' && !event.relatedTarget) updateHover(undefined);
  });
  document.addEventListener('touchmove', (event) => {
    if (playlist.hidden || event.touches.length !== 1) return;
    const { clientX, clientY } = event.touches[0];
    updateHover(heartAt(clientX, clientY, document.elementFromPoint(clientX, clientY)));
  }, { passive: true });
  for (const event of ['touchend', 'touchcancel']) {
    document.addEventListener(event, () => updateHover(undefined), { passive: true });
  }
  document.addEventListener('click', (event) => {
    if (event.target?.closest?.('.secret-heart-marker')) return;
    toggleHeart(heartAt(event.clientX, event.clientY, event.target));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    closeHeart();
    hideClue();
  });
  window.addEventListener('xatspace:start-player', showClue);
  window.addEventListener('xatspace:close-player', () => {
    closeHeart();
    hideClue();
    hoveredHeart = undefined;
  });
})();
