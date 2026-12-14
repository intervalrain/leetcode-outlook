'use strict';

(async () => {
  const settings = await LCOSettings.load();
  for (const input of document.querySelectorAll('[name]')) {
    const key = input.name;
    const isCheckbox = input.type === 'checkbox';
    if (isCheckbox) input.checked = settings[key];
    else input.value = settings[key];
    input.addEventListener('change', () => LCOSettings.save({ [key]: isCheckbox ? input.checked : input.value }));
  }
})();
