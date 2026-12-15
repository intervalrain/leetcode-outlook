import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { fakeStorage, load, root } from './load.mjs';

const read = (file) => readFileSync(new URL(file, root), 'utf8');
const HAN = /\p{Script=Han}/u;
const { zh, en } = load('src/i18n.js').LCOI18n.MESSAGES;
const manifest = JSON.parse(read('manifest.json'));
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

test('without a choice, Chinese browsers get Chinese and all others get English', () => {
  const { resolve } = load('src/i18n.js').LCOI18n;
  for (const language of ['zh-TW', 'zh-HK', 'zh-CN', 'zh', 'ZH-tw', 'zh-Hant-TW']) assert.equal(resolve('auto', language), 'zh', language);
  for (const language of ['en-US', 'ja', 'fr-FR', 'zha', '', undefined]) assert.equal(resolve('auto', language ?? ''), 'en', language);
});

test('a chosen language wins over the browser', () => {
  const { resolve } = load('src/i18n.js').LCOI18n;
  assert.equal(resolve('zh', 'en-US'), 'zh');
  assert.equal(resolve('en', 'zh-TW'), 'en');
});

test('both languages have the same messages, with the same kind of value', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  for (const key of Object.keys(zh)) {
    assert.equal(typeof en[key], typeof zh[key], key);
    assert.notEqual(en[key], '', key);
    assert.notEqual(zh[key], '', key);
  }
});

test('no Chinese is left in the English messages', () => {
  for (const [key, message] of Object.entries(en)) {
    if (key === 'popupLanguage') continue; // in both languages on purpose, to be found by everyone
    assert.doesNotMatch(typeof message === 'function' ? message(1, 2) : JSON.stringify(message), HAN, key);
  }
});

test('every text in the code comes from the messages', () => {
  const files = [...readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.js') && f !== 'i18n.js').map((f) => `src/${f}`), 'popup/popup.js', 'popup/popup.html'];
  const used = new Set();
  for (const file of files) {
    const source = read(file);
    const left = source.split('\n').filter((line) => HAN.test(line) && !/OLD_GROUP_TITLES = |<option value="zh">/.test(line));
    assert.deepEqual(left, [], file);
    for (const [, key] of source.matchAll(/(?<![\w.])t\('(\w+)'/g)) used.add(key);
    for (const [, key] of source.matchAll(/data-i18n="(\w+)"/g)) used.add(key);
  }
  assert.ok(used.size > 80);
  assert.deepEqual([...used].filter((key) => !(key in zh)), []);
});

test('the description of the extension is translated', () => {
  const name = manifest.description.match(/^__MSG_(\w+)__$/)[1];
  const description = (locale) => JSON.parse(read(`_locales/${locale}/messages.json`))[name].message;
  assert.equal(manifest.default_locale, 'en');
  assert.doesNotMatch(description('en'), HAN);
  assert.match(description('zh_TW'), HAN);
  assert.ok(description('en').length <= 132, 'Chrome allows 132 characters');
  assert.match(read('scripts/package.sh'), / _locales /);
});

// ---------- The whole interface ----------
async function inbox({ browser = 'en-US', language = 'auto', storage = fakeStorage() } = {}) {
  const { window } = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'https://leetcode.com/problems/two-sum/' });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  const problem = { id: '1', slug: 'two-sum', title: 'Two Sum', difficulty: 'Easy', paid: true, status: null, acRate: 0.5 };
  const asked = [];
  let phrases;
  const context = load('src/settings.js', {
    window, document: window.document, history: window.history, MutationObserver: window.MutationObserver, CSS: { escape: String },
    DOMParser: window.DOMParser, localStorage: storage, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {}, innerWidth: 1280, innerHeight: 800,
    navigator: { language: browser }, location: { pathname: '/problems/two-sum/', reload() {} },
    confirm: (question) => void asked.push(question),
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    chrome: { storage: { local: { get: async (defaults) => ({ ...defaults, language }), set: async () => {} }, onChanged: { addListener() {} } } },
    LCOEditor: { create: (_, options) => ((phrases = options.phrases), { destroy() {}, getValue: () => 'code', focus() {}, setValue() {} }) },
    LCOApi: {
      listProblems: async () => [problem],
      listTags: async () => ({ bySlug: { 'two-sum': Array.from({ length: 13 }, (_, i) => `t${i}`) }, names: { t0: '陣列' } }),
      getDaily: async () => ({ slug: 'two-sum' }),
      getQuestion: async (titleSlug) => ({
        titleSlug, questionFrontendId: '1', title: 'Two Sum', difficulty: 'Easy', topicTags: [], hints: ['Use a map'],
        content: '<p id="statement">題目原文</p>', codeSnippets: [{ lang: 'C++', langSlug: 'cpp', code: '' }],
      }),
      judge: async (kind) => {
        if (kind === 'submit') throw new Error('offline');
        return { status_msg: 'Accepted', correct_answer: false, status_runtime: '3 ms', runtime_percentile: 9, code_answer: ['錯誤'] };
      },
    },
  });
  for (const file of ['src/ui.js', 'src/timer.js', 'src/switch.js', 'src/content.js']) context.run(file);
  await settle();
  const $ = (selector) => window.document.querySelector(selector);
  return { window, $, asked, phrases, storage };
}

// All visible text and tooltips, without LeetCode's own content.
function ownText(window) {
  const page = window.document.documentElement.cloneNode(true);
  for (const el of page.querySelectorAll('#statement, .lco-pre, .lco-tag, .lco-chip, [data-folder^="tag:"]')) el.remove();
  const attributes = [...page.querySelectorAll('*')].flatMap((el) => ['title', 'aria-label', 'placeholder'].map((name) => el.getAttribute(name) ?? ''));
  return [page.textContent, ...attributes].join('\n');
}

test('the whole interface is in English, and LeetCode content is left alone', async () => {
  const { window, $, asked } = await inbox();
  $('[data-action="toggleFilter"]').click();
  $('[data-action="run"]').click();
  await settle();
  $('[data-action="submit"]').click();
  await settle();
  $('[data-action="resetTimer"]').click();
  $('[data-action="discard"]').click();

  assert.doesNotMatch(ownText(window), HAN);
  assert.doesNotMatch(ownText(window), /undefined/);
  assert.equal(window.document.title, 'Mail - Outlook');
  assert.equal(asked.length, 2);
  assert.doesNotMatch(asked.join(), HAN);
  assert.match($('#lco-thread').textContent, /Output differs[\s\S]*Could not deliver the mail/);
  assert.equal($('#lco-root').lang, 'en');
  assert.equal($('#statement').textContent, '題目原文');
  assert.equal($('.lco-pre').textContent, '錯誤');
});

test('the whole interface is in Chinese, with the editor', async () => {
  const { window, $, phrases } = await inbox({ browser: 'en-US', language: 'zh' });
  assert.equal($('#lco-folder-title').textContent, '收件匣');
  assert.equal(window.document.title, '郵件 - Outlook');
  assert.equal($('#lco-root').lang, 'zh-Hant');
  assert.equal(phrases.Find, '尋找');
  assert.doesNotMatch(ownText(window), /undefined/);
});

// One folder per line: what its tooltip must say about the problems in it.
const FOLDERS = {
  en: { inbox: /All/, daily: /Today/, unread: /not solved/, drafts: /attempted but not solved/, sent: /have solved/, easy: /Easy/, medium: /Medium/, hard: /Hard/, 'tag:t1': /tagged "t1"/ },
  zh: { inbox: /所有/, daily: /今天/, unread: /還沒解出/, drafts: /提交過但還沒解出/, sent: /已解出/, easy: /Easy/, medium: /Medium/, hard: /Hard/, 'tag:t1': /「t1」/ },
};

for (const language of ['en', 'zh']) {
  test(`every button and folder explains what it does on LeetCode (${language})`, async () => {
    const { window, $ } = await inbox({ language });
    const all = (selector) => [...window.document.querySelectorAll(selector)];
    // Every button, so a new one cannot be forgotten. Group headers only fold the list below them.
    const buttons = all('#lco-root button:not([data-group])');
    const names = ['settings', 'mail', 'calendar', 'people', 'todo', 'apps', 'reply', 'run', 'submit', 'filterAndSort'].map((key) => (language === 'en' ? en : zh)[key]);
    assert.ok(buttons.length >= 20);
    for (const button of buttons) {
      const label = button.textContent.trim();
      const tooltip = button.title;
      assert.ok(tooltip !== label && !names.includes(tooltip) && tooltip.length > 3, `${button.outerHTML.slice(0, 90)} needs a tooltip that says more than its name`);
      assert.doesNotMatch(tooltip, /^Ctrl|undefined/);
    }
    for (const button of all('[data-action="submit"]')) assert.match(button.title, language === 'en' ? /^Submit your solution \(Ctrl\+Enter\)$/ : /^提交你的解答 \(Ctrl\+Enter\)$/);

    const folders = all('[data-folder]');
    assert.ok(folders.length > 8);
    for (const [key, expected] of Object.entries(FOLDERS[language])) assert.match($(`[data-folder="${key}"]`).title, expected, key);
    for (const folder of folders) assert.notEqual(folder.title, folder.querySelector('.lco-folder-name').textContent);
  });
}

test('the English interface uses the terms of Outlook', () => {
  const terms = { inbox: 'Inbox', drafts: 'Drafts', sent: 'Sent Items', newMail: 'New mail', submit: 'Send', reply: 'Reply', calendar: 'Calendar', people: 'People', todo: 'To Do', home: 'Home', view: 'View', help: 'Help' };
  for (const [key, term] of Object.entries(terms)) assert.equal(en[key], term);
});

test('the Chinese editor texts still match the texts CodeMirror uses', () => {
  const bundle = read('src/vendor/editor.bundle.js');
  for (const phrase of Object.keys(zh.editor)) assert.ok(bundle.includes(`"${phrase}"`), phrase);
});

test('groups collapsed before the update stay collapsed', async () => {
  const { $, storage } = await inbox({ storage: fakeStorage({ 'lco:collapsed': '["分類"]' }) });
  const open = (key) => $(`[data-group="${key}"]`).getAttribute('aria-expanded');
  assert.equal(open('categories'), 'false');
  assert.equal(open('folders'), 'true');
  $('[data-group="folders"]').click();
  assert.deepEqual(JSON.parse(storage.getItem('lco:collapsed')), ['categories', 'folders']);
});

// ---------- Popup ----------
test('the popup offers the languages, remembers the choice and follows it at once', async () => {
  const { window } = new JSDOM(read('popup/popup.html'));
  const { document } = window;
  const stored = {};
  const context = load('src/settings.js', {
    window, document, navigator: { language: 'en-US' },
    chrome: { storage: { local: { get: async (defaults) => ({ ...defaults, ...stored }), set: async (patch) => Object.assign(stored, patch) } } },
  });
  context.run('popup/popup.js');
  await settle();
  const select = document.querySelector('[name="language"]');
  assert.equal(select.value, 'auto');
  assert.deepEqual([...select.options].map((o) => o.textContent), ['Follow the browser', '繁體中文', 'English']);
  assert.match(document.body.textContent, /Use the Outlook look/);

  select.value = 'zh';
  select.dispatchEvent(new window.Event('change'));
  assert.deepEqual(stored, { language: 'zh' });
  assert.match(document.body.textContent, /啟用 Outlook 外觀/);
  assert.equal(document.documentElement.lang, 'zh-Hant');
});
