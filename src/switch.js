'use strict';

// Floating button (like iPhone's AssistiveTouch) that switches between the Outlook and the original look.
// Tap to switch; drag to move. It snaps to the nearest side and remembers where it was left.
globalThis.LCOSwitch = (() => {
  const { t } = globalThis.LCOI18n;
  const KEY = 'lco:switch';
  const DRAG_THRESHOLD = 6; // px: less than this is a tap with a shaky finger
  const DEFAULT_POSITION = { side: 'right', y: 0.6 }; // y: 0 = top, 1 = bottom, so it survives a resize
  const ICONS = {
    outlook: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    original: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"/>',
  };
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  function loadPosition() {
    try {
      const { side, y } = JSON.parse(localStorage.getItem(KEY));
      if ((side === 'left' || side === 'right') && Number.isFinite(y)) return { side, y: clamp(y, 0, 1) };
    } catch {
      // Nothing saved, or corrupted: use the default.
    }
    return { ...DEFAULT_POSITION };
  }

  // enabled: whether the Outlook look is on now. isVisiblePath: pages where switching has an effect.
  function mount({ enabled, onToggle, isVisiblePath }) {
    const label = t(enabled ? 'toOriginal' : 'toOutlook');
    const button = Object.assign(document.createElement('button'), {
      id: 'lco-switch',
      type: 'button',
      title: t('draggable', label),
      innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[enabled ? 'original' : 'outlook']}</svg>`,
    });
    button.setAttribute('aria-label', label);

    let position = loadPosition();
    function place() {
      button.dataset.side = position.side;
      button.style.left = '';
      button.style.top = '';
      button.style.setProperty('--y', position.y);
    }

    let drag = null; // { id, startX, startY, offsetX, offsetY, moved }
    let suppressClick = false; // the browser still fires a click after a drag

    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || drag) return;
      const box = button.getBoundingClientRect();
      suppressClick = false;
      drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, offsetX: e.clientX - box.left, offsetY: e.clientY - box.top, moved: false };
      button.setPointerCapture(e.pointerId);
    });
    button.addEventListener('pointermove', (e) => {
      if (e.pointerId !== drag?.id) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < DRAG_THRESHOLD) return;
      drag.moved = true;
      button.classList.add('is-dragging');
      button.style.left = `${clamp(e.clientX - drag.offsetX, 0, innerWidth - button.offsetWidth)}px`;
      button.style.top = `${clamp(e.clientY - drag.offsetY, 0, innerHeight - button.offsetHeight)}px`;
    });
    function endDrag(e) {
      if (e.pointerId !== drag?.id) return;
      const { moved } = drag;
      drag = null;
      if (!moved) return;
      suppressClick = e.type === 'pointerup';
      const box = button.getBoundingClientRect();
      position = {
        side: box.left + box.width / 2 < innerWidth / 2 ? 'left' : 'right',
        y: clamp(box.top / Math.max(innerHeight - box.height, 1), 0, 1),
      };
      button.classList.remove('is-dragging');
      place();
      try {
        localStorage.setItem(KEY, JSON.stringify(position));
      } catch {
        // Quota exceeded: the position lasts for this visit only.
      }
    }
    button.addEventListener('pointerup', endDrag);
    button.addEventListener('pointercancel', endDrag);

    button.addEventListener('click', (e) => {
      e.stopPropagation();
      // detail is 0 for keyboard clicks, which never follow a drag.
      if (suppressClick && e.detail !== 0) return void (suppressClick = false);
      onToggle();
    });
    button.addEventListener('keydown', (e) => e.stopPropagation()); // keep LeetCode's shortcuts out

    // The original site changes pages without reloading, e.g. from a problem to a contest.
    const syncVisibility = () => (button.hidden = !isVisiblePath());
    globalThis.navigation?.addEventListener('currententrychange', syncVisibility);

    place();
    syncVisibility();
    // On <html>, not <body>: the Outlook look hides everything else in <body>.
    document.documentElement.append(button);
  }

  return { mount };
})();
