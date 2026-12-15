'use strict';

(async () => {
  const { LCOSettings, LCOI18n } = globalThis;
  const settings = await LCOSettings.load();

  function translate() {
    LCOI18n.use(settings.language);
    document.documentElement.lang = LCOI18n.htmlLang();
    for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = LCOI18n.t(el.dataset.i18n);
  }
  translate();

  for (const input of document.querySelectorAll('[name]')) {
    const key = input.name;
    const isCheckbox = input.type === 'checkbox';
    if (isCheckbox) input.checked = settings[key];
    else input.value = settings[key];
    input.addEventListener('change', () => {
      settings[key] = isCheckbox ? input.checked : input.value;
      LCOSettings.save({ [key]: settings[key] });
      if (key === 'language') translate();
    });
  }
})();
