'use strict';

// Runs at document_start and stays synchronous: it hides LeetCode before the first paint,
// using the cache content.js wrote last time (chrome.storage is async, so it can't be used here).
(() => {
  if (!LCOSettings.isActivePath()) return;

  let cache = {};
  try {
    cache = JSON.parse(localStorage.getItem('lco:boot')) ?? {};
  } catch {
    // Corrupted cache: fall back to defaults.
  }
  if (cache.enabled === false) return;

  document.documentElement.classList.add('lco-on');
  if (cache.dark) document.documentElement.classList.add('lco-dark');
})();
