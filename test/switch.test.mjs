import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { fakeStorage, load, root } from './load.mjs';

const css = readFileSync(new URL('src/outlook.css', root), 'utf8');
const SIZE = 48;

// A 1000 x 648 page with the extension's stylesheet. jsdom has no layout, so the button's box is
// worked out from the inline styles the script sets while dragging.
function page(url = 'https://leetcode.com/problems/two-sum/') {
  const { window } = new JSDOM('<!doctype html><html><head></head><body><h1>LeetCode</h1></body></html>', { url, pretendToBeVisual: true });
  const { document } = window;
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
  Object.defineProperties(window.HTMLElement.prototype, { offsetWidth: { get: () => SIZE }, offsetHeight: { get: () => SIZE } });
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    return { left: parseFloat(this.style.left) || 0, top: parseFloat(this.style.top) || 0, width: SIZE, height: SIZE };
  };
  window.HTMLElement.prototype.setPointerCapture = () => {};
  window.HTMLElement.prototype.scrollIntoView = () => {};
  return window;
}

function mount({ storage = fakeStorage(), enabled = true, path = '/problems/two-sum/' } = {}) {
  const window = page();
  const state = { path, switched: 0 };
  let navigated;
  const { LCOSwitch } = load('src/switch.js', {
    document: window.document, localStorage: storage, innerWidth: 1000, innerHeight: 648,
    navigation: { addEventListener: (_, fn) => (navigated = fn) },
  });
  LCOSwitch.mount({ enabled, onToggle: () => state.switched++, isVisiblePath: () => /^\/problem/.test(state.path) });
  const button = window.document.querySelector('#lco-switch');
  const fire = (type, x, y) =>
    button.dispatchEvent(Object.assign(new window.MouseEvent(type, { clientX: x, clientY: y, button: 0, detail: 1, bubbles: true }), { pointerId: 1 }));
  return {
    button, state, storage,
    goTo: (next) => ((state.path = next), navigated()),
    place: () => ({ side: button.dataset.side, y: Number(button.style.getPropertyValue('--y')) }),
    // A browser fires a click after every press, also at the end of a drag.
    press(...points) {
      fire('pointerdown', ...points[0]);
      for (const point of points.slice(1)) fire('pointermove', ...point);
      fire('pointerup', ...points.at(-1));
      fire('click', ...points.at(-1));
    },
  };
}

test('a press switches the look, also when the pointer shakes a little', () => {
  const { press, state } = mount();
  press([10, 10]);
  press([10, 10], [13, 12]);
  assert.equal(state.switched, 2);
});

test('a drag snaps to the nearest side, saves the position and does not switch', () => {
  const { press, state, place, storage } = mount();
  press([0, 0], [300, 200], [100, 150]);
  assert.deepEqual(place(), { side: 'left', y: 0.25 });
  press([0, 0], [900, 300]);
  assert.deepEqual(place(), { side: 'right', y: 0.5 });
  assert.equal(state.switched, 0);
  assert.deepEqual(mount({ storage }).place(), { side: 'right', y: 0.5 }); // after a reload
  press([0, 0]);
  assert.equal(state.switched, 1, 'a press after a drag switches again');
});

test('the button cannot be dragged out of the window', () => {
  const { press, place } = mount();
  press([0, 0], [5000, 5000]);
  assert.deepEqual(place(), { side: 'right', y: 1 });
  press([0, 0], [-5000, -5000]);
  assert.deepEqual(place(), { side: 'left', y: 0 });
});

test('a missing or corrupted saved position falls back to the default', () => {
  const standard = { side: 'right', y: 0.6 };
  assert.deepEqual(mount().place(), standard);
  for (const saved of ['{oops', 'null', '{"side":"top","y":0.5}', '{"side":"left","y":"a"}']) {
    assert.deepEqual(mount({ storage: fakeStorage({ 'lco:switch': saved }) }).place(), standard, saved);
  }
  assert.deepEqual(mount({ storage: fakeStorage({ 'lco:switch': '{"side":"left","y":7}' }) }).place(), { side: 'left', y: 1 });
});

test('the label names the look it switches to', () => {
  assert.match(mount({ enabled: true }).button.getAttribute('aria-label'), /原始/);
  assert.match(mount({ enabled: false }).button.getAttribute('aria-label'), /Outlook/);
});

test('the keyboard can switch, right after a drag too', () => {
  const { button, press, state } = mount();
  assert.equal(button.tagName, 'BUTTON'); // focusable, and Enter and Space click it
  press([0, 0], [300, 200]);
  button.click(); // like Enter: a click with detail 0
  assert.equal(state.switched, 1);
});

test('hidden on pages the extension does not change', () => {
  const { button, goTo } = mount();
  const shown = () => button.ownerDocument.defaultView.getComputedStyle(button).display !== 'none';
  assert.equal(shown(), true);
  goTo('/contest/');
  assert.equal(shown(), false);
  goTo('/problemset/');
  assert.equal(shown(), true);
});

// ---------- Together with the real settings.js and content.js ----------
async function start(enabled) {
  const window = page('https://leetcode.com/problemset/');
  const stored = { enabled, tabDisguise: false };
  let changed;
  const calls = { reloads: 0, cacheAtReload: null };
  const localStorage = fakeStorage();
  const context = load('src/settings.js', {
    window, document: window.document, history: window.history, MutationObserver: window.MutationObserver, CSS: { escape: String },
    DOMParser: window.DOMParser, localStorage, setTimeout, clearTimeout, setInterval, clearInterval, innerWidth: 1000, innerHeight: 648,
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    location: {
      pathname: '/problemset/',
      reload: () => (calls.reloads++, (calls.cacheAtReload = JSON.parse(localStorage.getItem('lco:boot')))),
    },
    chrome: {
      storage: {
        local: {
          get: async (defaults) => ({ ...defaults, ...stored }),
          set: async (patch) => changed(Object.fromEntries(Object.entries(patch).map(([k, newValue]) => [k, { newValue }])), 'local'),
        },
        onChanged: { addListener: (fn) => (changed = fn) },
      },
    },
    LCOApi: { listProblems: async () => [], listTags: async () => ({ bySlug: {}, names: {} }), getDaily: async () => ({}) },
  });
  for (const file of ['src/ui.js', 'src/timer.js', 'src/review.js', 'src/switch.js', 'src/content.js']) context.run(file);
  await new Promise((resolve) => setTimeout(resolve, 20));
  return { window, calls, html: window.document.documentElement, button: window.document.querySelector('#lco-switch') };
}

for (const enabled of [true, false]) {
  test(`switching ${enabled ? 'to the original look' : 'back to Outlook'} updates the boot cache before the reload`, async () => {
    const { button, calls, html } = await start(enabled);
    assert.equal(html.classList.contains('lco-on'), enabled);
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(calls.reloads, 1);
    assert.equal(calls.cacheAtReload.enabled, !enabled);
  });
}

test('hidden on the boss key screen, and back after Esc', async () => {
  const { window, button } = await start(true);
  const shown = () => window.getComputedStyle(button).display !== 'none';
  const escape = () => window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(shown(), true);
  escape();
  assert.equal(shown(), false);
  escape();
  assert.equal(shown(), true);
});
