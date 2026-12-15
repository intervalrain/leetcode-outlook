// Loads a content script from src/ the way Chrome does: as a classic script that puts one object
// on globalThis. It sees only the globals passed in, so nothing here can reach the real LeetCode.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const root = new URL('../', import.meta.url);

// The texts come first, as in Chrome. The browser is in Chinese unless the test says otherwise.
export function load(file, globals = {}) {
  const context = vm.createContext({ console, navigator: { language: 'zh-TW' }, ...globals });
  // For scripts that build on each other: run(file) loads one more into the same page.
  context.run = (name) => void vm.runInContext(readFileSync(new URL(name, root), 'utf8'), context, { filename: name });
  context.run('src/i18n.js');
  if (file !== 'src/i18n.js') context.run(file);
  return context;
}

export function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, String(value)),
    removeItem: (key) => void data.delete(key),
  };
}
