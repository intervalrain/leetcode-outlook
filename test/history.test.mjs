import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inbox, settle } from './inbox.mjs';

const ROW = '[data-action="toggleHistory"]';
const OLDER = '#lco-history-top [data-action="loadHistory"]';
const SUBMIT = '.lco-compose [data-action="submit"]';
const RUN = '.lco-compose [data-action="run"]';
const past = (id, fields) => ({ id: String(id), statusDisplay: 'Accepted', langName: 'C++', runtime: '3 ms', memory: '12 MB', timestamp: String(1700000000 + id * 60), ...fields });

// server: this user's submissions, oldest first, in pages like LeetCode's. Submitting adds one.
async function open({ server = [], api = {}, ...options } = {}) {
  const asked = [];
  const page = await inbox({
    ...options,
    api: {
      listSubmissions: async (slug, next) => {
        const offset = next?.offset ?? 0;
        asked.push(`${slug} ${offset}`);
        const newest = slug === 'two-sum' ? [...server].reverse() : [];
        return { submissions: newest.slice(offset, offset + 20), next: offset + 20 < newest.length ? { offset: offset + 20 } : null };
      },
      getSubmissionCode: async (id) => `code of <${id}>`,
      judge: async (kind, question, lang, code, cases, onStart) => {
        const id = kind === 'submit' ? String(1000 + server.length) : 'run_1';
        if (kind === 'submit') server.push(past(0, { id }));
        onStart(id);
        return { status_msg: 'Accepted', correct_answer: true };
      },
      ...api,
    },
  });
  const all = (selector) => [...page.window.document.querySelectorAll(selector)];
  return {
    ...page, asked, all, server,
    ids: () => all('[data-submission]').map((el) => el.dataset.submission),
    top: () => page.$('#lco-history-top').textContent.trim(),
    isOpen: () => !page.$('#lco-history-body').hidden && page.$(ROW).getAttribute('aria-expanded') === 'true',
  };
}

test('a problem opens with one closed row above the editor, and asks for nothing', async () => {
  const { $, asked, isOpen, window } = await open({ server: [past(1)] });
  assert.equal($(ROW).textContent.trim(), 'Show earlier messages');
  assert.equal(isOpen(), false);
  assert.deepEqual(asked, []);
  assert.ok($(ROW).compareDocumentPosition($('.lco-compose')) & window.Node.DOCUMENT_POSITION_FOLLOWING);
});

test('opening the row lists the submissions oldest first, with their facts', async () => {
  const { click, all, ids, isOpen, asked } = await open({ server: [past(1, { statusDisplay: 'Wrong Answer', langName: 'Python3', runtime: 'N/A', memory: 'N/A' }), past(2)] });
  await click(ROW);
  assert.equal(isOpen(), true);
  assert.deepEqual(ids(), ['1', '2']);
  const [failed, accepted] = all('.lco-past-head').map((el) => el.textContent);
  assert.match(failed, /Wrong Answer\s*Python3\s.*2023/s);
  assert.doesNotMatch(failed, /N\/A/);
  assert.match(accepted, /Accepted\s*C\+\+ · 3 ms · 12 MB\s.*2023/s);
  await click(ROW);
  assert.equal(isOpen(), false);
  await click(ROW);
  assert.deepEqual(asked, ['two-sum 0'], 'loaded once');
});

test('a submission is closed at first, and opening it shows its code', async () => {
  const { click, $ } = await open({ server: [past(1), past(2)] });
  await click(ROW);
  const body = $('[data-submission="2"] .lco-past-body');
  assert.equal(body.hidden, true);
  assert.equal(body.textContent, '');
  await click('[data-submission="2"] button');
  assert.equal(body.hidden, false);
  assert.equal(body.querySelector('pre').textContent, 'code of <2>');
  assert.equal($('[data-submission="1"] .lco-past-body').hidden, true);
});

test('the latest 20 come first, and older ones are added above them', async () => {
  const { click, ids, $, asked } = await open({ server: Array.from({ length: 45 }, (_, i) => past(i + 1)) });
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
  await click(ROW);
  assert.deepEqual(ids(), range(26, 45));
  await click(OLDER);
  assert.deepEqual(ids(), range(6, 45));
  await click(OLDER);
  assert.deepEqual(ids(), range(1, 45));
  assert.equal($(OLDER), null);
  assert.deepEqual(asked, ['two-sum 0', 'two-sum 20', 'two-sum 40']);
});

test('submitting between two pages neither repeats nor skips one', async () => {
  const { click, ids } = await open({ server: Array.from({ length: 30 }, (_, i) => past(i + 1)) });
  await click(ROW);
  await click(SUBMIT);
  await click(OLDER); // everything moved down by one on the server
  assert.deepEqual(ids(), Array.from({ length: 30 }, (_, i) => String(i + 1)));
});

test('a submission of this visit is listed once, also after the problem is reopened', async () => {
  const { click, ids, all } = await open({ server: [past(1)] });
  await click(SUBMIT);
  await click(ROW);
  assert.deepEqual(ids(), ['1']);
  assert.equal(all('.lco-result').length, 1);

  await click('[data-slug="add-two-numbers"]');
  await click('[data-slug="two-sum"]');
  assert.equal(all('.lco-result').length, 0);
  await click(ROW);
  assert.deepEqual(ids(), ['1', '1001']);
});

test('a submission listed before LeetCode answered moves to the thread', async () => {
  let answer;
  const api = { judge: (kind, question, lang, code, cases, onStart) => new Promise((resolve) => (answer = () => (onStart('1'), resolve({ status_msg: 'Accepted' })))) };
  const { click, ids, all } = await open({ server: [past(1, { statusDisplay: null })], api });
  await click(SUBMIT);
  await click(ROW);
  assert.deepEqual(ids(), ['1']);
  answer();
  await settle();
  assert.deepEqual(ids(), []);
  assert.equal(all('.lco-result').length, 1);
});

test('runs and submissions stay in the thread while the row is closed', async () => {
  const { click, all, isOpen, asked } = await open({ server: [past(1)] });
  await click(RUN);
  await click(SUBMIT);
  assert.equal(all('#lco-thread .lco-result').length, 2);
  assert.equal(isOpen(), false);
  assert.deepEqual(asked, []);
});

test('a failed history can be tried again, and submitting still works', async () => {
  let fail = true;
  const api = { listSubmissions: async () => { if (fail) throw new Error('HTTP 500'); return { submissions: [past(1)], next: null }; } };
  const { click, top, ids, all } = await open({ api });
  await click(ROW);
  assert.match(top(), /could not be loaded.*HTTP 500.*Try again/s);
  await click(SUBMIT);
  assert.equal(all('#lco-thread .lco-result').length, 1);
  fail = false;
  await click(OLDER);
  assert.equal(top(), '');
  assert.deepEqual(ids(), ['1']);
});

test('a code that failed to load can be tried again', async () => {
  let fail = true;
  const { click, $ } = await open({ server: [past(1)], api: { getSubmissionCode: async () => { if (fail) throw new Error('HTTP 500'); return 'x = 1'; } } });
  await click(ROW);
  await click('[data-submission="1"] button');
  const body = $('.lco-past-body');
  assert.match(body.textContent, /could not be loaded.*HTTP 500/s);
  fail = false;
  await click('[data-action="loadSubmission"]');
  assert.equal(body.textContent, 'x = 1');
});

for (const [language, text] of [['en', 'No earlier messages'], ['zh', '沒有較早的郵件']]) {
  test(`a problem without submissions says so (${language})`, async () => {
    const { click, top } = await open({ language });
    await click(ROW);
    assert.equal(top(), text);
  });
}

test('a late answer does not land in another problem', async () => {
  let answer;
  const { click, ids, isOpen } = await open({ api: { listSubmissions: () => new Promise((resolve) => (answer = resolve)) } });
  await click(ROW);
  await click('[data-slug="add-two-numbers"]');
  answer({ submissions: [past(1)], next: null });
  await settle();
  assert.deepEqual(ids(), []);
  assert.equal(isOpen(), false);
});

test('every button of the history explains itself in both languages', async () => {
  for (const language of ['en', 'zh']) {
    const { click, all } = await open({ language, server: Array.from({ length: 21 }, (_, i) => past(i + 1)) });
    await click(ROW);
    for (const button of all('.lco-history button')) assert.ok(button.title.length > 3 && button.title !== button.textContent.trim(), button.outerHTML);
  }
});
