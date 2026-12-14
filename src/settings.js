'use strict';

// Single source of truth for settings, shared by the content scripts and the popup.
globalThis.LCOSettings = (() => {
  const DEFAULTS = Object.freeze({
    enabled: true,
    theme: 'auto', // 'auto' | 'light' | 'dark'
    tabDisguise: true,
    bossKey: true,
  });
  const store = chrome.storage.local;

  return {
    DEFAULTS,
    isActivePath: (path = location.pathname) => /^\/(problemset|problems)(\/|$)/.test(path),
    load: () => store.get(DEFAULTS),
    save: (patch) => store.set(patch),
    onChange: (callback) =>
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local') callback(changes);
      }),
  };
})();
