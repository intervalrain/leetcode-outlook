// With the bundled editor and real key events, since the undo history belongs to the editor.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeStorage } from './load.mjs';
import { inbox, sampleQuestion, settle } from './inbox.mjs';

const CPP = 'lco:draft:two-sum:cpp';
const PYTHON = 'lco:draft:two-sum:python3';
const codeSnippets = [{ lang: 'C++', langSlug: 'cpp', code: 'starter' }, { lang: 'Python3', langSlug: 'python3', code: 'pass' }];

async function open({ storage = fakeStorage(), vim = false, api = {}, ...options } = {}) {
  if (storage.getItem(CPP) == null) storage.setItem(CPP, 'cpp code');
  if (storage.getItem(PYTHON) == null) storage.setItem(PYTHON, 'python code');
  const page = await inbox({ storage, realEditor: true, settings: { vimMode: vim }, api: { getQuestion: async (slug) => sampleQuestion(slug, { codeSnippets }), ...api }, ...options });
  const { $, window } = page;
  const press = (key, keys = {}) => $('.cm-content').dispatchEvent(new window.KeyboardEvent('keydown', { key, keyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : { Enter: 13 }[key], bubbles: true, cancelable: true, ...keys }));
  return {
    ...page, press,
    code: () => [...window.document.querySelectorAll('.cm-line')].map((line) => line.textContent).join('\n'),
    undo: () => press('z', { ctrlKey: true }),
    redo: () => press('y', { ctrlKey: true }),
    async choose(lang) {
      $('#lco-lang').value = lang;
      $('#lco-lang').dispatchEvent(new window.Event('change', { bubbles: true }));
      await settle();
    },
  };
}

test('undo after switching the language changes no draft', async () => {
  const page = await open();
  page.press('Enter');
  assert.equal(page.code(), '\ncpp code');
  await page.choose('python3');
  page.undo();
  assert.equal(page.code(), 'python code');
  assert.equal(page.storage.getItem(PYTHON), 'python code');
  assert.equal(page.storage.getItem(CPP), '\ncpp code');
  const reloaded = await open({ storage: page.storage });
  await reloaded.choose('python3');
  assert.equal(reloaded.code(), 'python code');
});

test('undo and redo work for edits after the switch, and stop at it', async () => {
  const page = await open();
  page.press('Enter');
  await page.choose('python3');
  page.press('Enter');
  assert.equal(page.storage.getItem(PYTHON), '\npython code');
  for (let i = 0; i < 4; i++) page.undo();
  assert.equal(page.code(), 'python code');
  page.redo();
  assert.equal(page.code(), '\npython code');
  assert.equal(page.storage.getItem(PYTHON), '\npython code');
});

test("undo after restoring the earlier draft does not bring back the review's code", async () => {
  const storage = fakeStorage();
  storage.setItem('lco:reviews', JSON.stringify({ 'two-sum': { step: 0, due: '2026-12-01' } }));
  const page = await open({ storage, clock: { now: '2026-12-16T12:00' } });
  await page.click('[data-view="todo"]');
  await page.click('.lco-row');
  assert.equal(page.code(), 'starter');
  page.press('Enter');
  await page.click('[data-action="restoreDraft"]');
  page.undo();
  assert.equal(page.code(), 'cpp code');
  assert.equal(storage.getItem(CPP), 'cpp code');
  assert.equal(storage.getItem('lco:review:two-sum:cpp'), '\nstarter');
});

test('undo brings back a discarded draft', async () => {
  const page = await open({ confirms: true });
  await page.click('[data-action="discard"]');
  assert.equal(page.code(), 'starter');
  page.undo();
  assert.equal(page.code(), 'cpp code');
  assert.equal(page.storage.getItem(CPP), 'cpp code');
});

// Opens the only past submission and loads its code into the editor.
async function loadPast(lang) {
  const submission = { id: '7', status: 'Accepted', accepted: true, lang, langName: lang, timestamp: 1765000000, runtime: '1 ms', memory: '1 MB' };
  const page = await open({ confirms: true, api: { listSubmissions: async () => ({ submissions: [submission], next: null }) } });
  await page.click('[data-action="toggleHistory"]');
  await page.click('[data-submission] button');
  await page.click('[data-action="useCode"]');
  assert.equal(page.code(), 'past code');
  return page;
}

test('undo brings back the draft that a past submission in the same language replaced', async () => {
  const page = await loadPast('cpp');
  assert.equal(page.storage.getItem(CPP), 'past code');
  page.undo();
  assert.equal(page.code(), 'cpp code');
  assert.equal(page.storage.getItem(CPP), 'cpp code');
});

test('undo after loading a past submission in another language does not mix the drafts', async () => {
  const page = await loadPast('python3');
  page.undo();
  assert.equal(page.code(), 'past code');
  assert.equal(page.storage.getItem(PYTHON), 'past code');
  assert.equal(page.storage.getItem(CPP), 'cpp code');
});

test('undo and redo in Vim mode stay within the draft as well', async () => {
  const page = await open({ vim: true });
  page.press('x');
  assert.equal(page.code(), 'pp code', 'Vim is on');
  await page.choose('python3');
  page.press('u');
  assert.equal(page.code(), 'python code');
  page.press('x');
  assert.equal(page.code(), 'ython code');
  page.press('u');
  page.press('u');
  assert.equal(page.code(), 'python code');
  page.press('r', { ctrlKey: true });
  assert.equal(page.code(), 'ython code');
  assert.equal(page.storage.getItem(CPP), 'pp code');
});
