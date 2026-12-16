import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inbox, sampleQuestion } from './inbox.mjs';
import { fakeStorage, root } from './load.mjs';

const TODO = '[data-view="todo"]';
const MAIL = '[data-view="mail"]';
const SUBMIT = '.lco-compose [data-action="submit"]';
const TOP = '.lco-read-head';
const CHECK = '.lco-read-title [data-action="toggleReview"]';
const CODE = [{ lang: 'C++', langSlug: 'cpp', code: 'starter' }, { lang: 'Python3', langSlug: 'python3', code: 'starter py' }];

// page.day(n): n days after the start, at noon. page.result: what the judge answers.
async function open({ storage = fakeStorage(), day = 0, solved = ['two-sum', 'add-two-numbers'], ...options } = {}) {
  const at = (n) => new Date(2026, 11, 16 + n, 12).toISOString();
  const clock = { now: at(day) };
  const sent = [];
  const page = await inbox({
    storage, clock, solved, ...options,
    api: {
      getQuestion: async (slug) => sampleQuestion(slug, { codeSnippets: CODE }),
      judge: async (...args) => (sent.push(args), { status_msg: page.result }),
    },
  });
  const texts = (selector) => [...page.window.document.querySelectorAll(selector)].map((el) => el.textContent.trim());
  return Object.assign(page, {
    sent, texts, result: 'Accepted',
    day: (n) => void (clock.now = at(n)),
    wait: (ms) => void (clock.now = new Date(new Date(clock.now).getTime() + ms).toISOString()),
    rows: () => [...page.window.document.querySelectorAll('.lco-row')].map((el) => el.dataset.slug),
    count: () => page.$('#lco-todo-count').textContent,
    write: (code) => ((page.editorOptions().doc = code), page.editorOptions().onChange(code)),
    code: () => page.editorOptions().doc,
    due: (slug = 'two-sum') => JSON.parse(storage.getItem('lco:reviews') ?? '{}')[slug]?.due,
    submit: async (result) => ((page.result = result), page.click(SUBMIT)),
  });
}

async function scheduled(options) {
  const page = await open(options);
  await page.click(CHECK);
  return page;
}

test('To Do lists the problems that are due, and its button counts them', async () => {
  const page = await scheduled();
  await page.click(TODO);
  assert.equal(page.count(), '');
  assert.match(page.$('#lco-rows').textContent, /Nothing to review today/);

  const tomorrow = await open({ storage: page.storage, day: 1 });
  assert.equal(tomorrow.count(), '1');
  assert.equal(tomorrow.$(TODO).getAttribute('aria-label'), 'To Do: 1 problem to review');
  await tomorrow.click(TODO);
  assert.deepEqual(tomorrow.rows(), ['two-sum']);
  assert.equal(tomorrow.$('#lco-folder-title').textContent, 'To Do');
  await tomorrow.click(MAIL);
  assert.deepEqual(tomorrow.rows(), ['two-sum', 'add-two-numbers']);
});

test('filters of the mail list hide nothing in To Do', async () => {
  const { storage } = await scheduled();
  storage.setItem('lco:filters', JSON.stringify({ status: 'unread', hidePaid: true }));
  const page = await open({ storage, day: 1 });
  assert.deepEqual(page.rows(), []);
  await page.click(TODO);
  assert.deepEqual(page.rows(), ['two-sum']);
});

test('each Accepted review moves the next one further away, and the last one finishes', async () => {
  const page = await scheduled();
  let day = 0;
  for (const interval of [1, 3, 7, 14, 30]) {
    page.day(day + interval - 1);
    await page.submit('Accepted'); // one day early: does not count
    page.day(day += interval);
    assert.equal(page.due(), new Date(Date.UTC(2026, 11, 16 + day)).toISOString().slice(0, 10), `after ${interval} days`);
    await page.submit('Accepted');
  }
  assert.equal(page.due(), undefined);
  assert.equal(page.$(CHECK).checked, false);
  await page.click(CHECK);
  page.day(day + 1);
  assert.equal(page.due(), new Date(Date.UTC(2026, 11, 17 + day)).toISOString().slice(0, 10));
});

test('a late review counts from the day it is done', async () => {
  const page = await scheduled();
  page.day(10);
  await page.submit('Accepted');
  assert.equal(page.due(), '2026-12-29');
});

test('a failed submission or a run keeps the problem in To Do', async () => {
  const { storage } = await scheduled();
  const page = await open({ storage, day: 1 });
  await page.click(TODO);
  await page.submit('Wrong Answer');
  page.result = 'Accepted';
  await page.click('.lco-compose [data-action="run"]');
  assert.deepEqual(page.rows(), ['two-sum']);
  await page.submit('Accepted');
  assert.deepEqual(page.rows(), []);
  assert.equal(page.count(), '');
});

test('a review can be postponed by a day or removed', async () => {
  const { storage } = await scheduled();
  await (await scheduled({ storage, slug: 'add-two-numbers' })).click(MAIL);
  const page = await open({ storage, day: 5 });
  await page.click(TODO);
  assert.equal(page.count(), '2');
  await page.click('[data-slug="two-sum"] [data-action="postponeReview"]');
  await page.click('[data-slug="add-two-numbers"] [data-action="removeReview"]');
  assert.deepEqual(page.rows(), []);
  assert.equal(page.due(), '2026-12-22'); // tomorrow, not the day after the old date
  assert.equal(page.due('add-two-numbers'), undefined);
});

test('a problem is scheduled only on request', async () => {
  const page = await open({ solved: [] });
  assert.equal(page.$(CHECK), null);
  await page.submit('Accepted');
  assert.equal(page.due(), undefined);
  await page.click('.lco-result [data-action="addReview"]');
  assert.equal(page.due(), '2026-12-17');
  for (const place of [TOP, '.lco-result [data-review]']) assert.match(page.$(place).textContent, /Next review: Dec 17, 2026/);
  await page.click('.lco-result [data-action="removeReview"]');
  assert.equal(page.due(), undefined);
});

test('a problem solved before offers To Do at its top, an unsolved one does not', async () => {
  const page = await open({ solved: ['two-sum'] });
  assert.equal(page.$(CHECK).checked, false);
  await page.click('[data-slug="add-two-numbers"]');
  assert.equal(page.$(CHECK), null);
});

test('the box after the title adds the problem and removes it, and shows the next date', async () => {
  const page = await open({ solved: ['two-sum'] });
  const date = () => page.$('#lco-review-date').textContent.trim();
  assert.equal(date(), '');
  page.$(CHECK).focus();
  await page.click(CHECK);
  assert.equal(page.$(CHECK).checked, true);
  assert.equal(page.due(), '2026-12-17');
  assert.equal(date(), 'Next review: Dec 17, 2026');
  assert.ok(page.$(CHECK).matches(':focus'), 'the keyboard focus stays');
  await page.click(CHECK);
  assert.equal(page.$(CHECK).checked, false);
  assert.equal(page.due(), undefined);
  assert.equal(date(), '');
});

test('a due review can be postponed below the title', async () => {
  const { storage } = await scheduled();
  const page = await open({ storage, day: 1 });
  assert.match(page.$('#lco-review-date').textContent, /Review due.*Postpone a day/s);
  await page.click('#lco-review-date [data-action="postponeReview"]');
  assert.equal(page.due(), '2026-12-18');
  assert.equal(page.$('#lco-review-date button'), null);
});

test('unchecking and checking the box again keeps the progress, but only of that problem', async () => {
  const { storage } = await scheduled();
  const page = await open({ storage, day: 1, solved: ['two-sum', 'add-two-numbers'] });
  await page.submit('Accepted');
  assert.equal(page.due(), '2026-12-20'); // the second interval
  await page.click(CHECK);
  await page.click(CHECK);
  assert.equal(page.due(), '2026-12-20');
  await page.click(CHECK);
  await page.click('[data-slug="add-two-numbers"]');
  await page.click(CHECK);
  assert.equal(page.due('add-two-numbers'), '2026-12-18');
});

test('the box stays after unchecking, also if LeetCode does not report the problem as solved', async () => {
  const { storage } = await scheduled();
  const page = await open({ storage, solved: [] }); // signed out, or the progress was reset
  await page.click(CHECK);
  assert.equal(page.$(CHECK).checked, false);
  await page.click(CHECK);
  assert.equal(page.due(), '2026-12-17');
});

// An earlier solution and its solve time, with the review due.
async function withDraft() {
  const page = await scheduled();
  page.write('my solution');
  page.wait(60_000);
  await page.submit('Accepted');
  return open({ storage: page.storage, day: 1 });
}

test('a review starts with the default code and no solve time, and continues when it is opened again', async () => {
  const page = await withDraft();
  assert.equal(page.code(), 'my solution');
  assert.equal(page.$('#lco-timer-text').textContent, '01:00');

  await page.click(TODO);
  await page.click('.lco-row');
  assert.equal(page.code(), 'starter');
  assert.equal(page.$('#lco-timer-text').textContent, '00:00');
  page.write('second try');
  page.wait(5000);
  await page.click(MAIL);
  await page.click('[data-slug="add-two-numbers"]');

  const later = await open({ storage: page.storage, day: 2, slug: 'add-two-numbers' });
  await later.click(TODO);
  await later.click('.lco-row');
  assert.equal(later.code(), 'second try');
  assert.equal(later.$('#lco-timer-text').textContent, '00:05');
});

test('the next review does not start with the code of the previous one', async () => {
  const page = await withDraft();
  await page.click(TODO);
  await page.click('.lco-row');
  page.write('first review');
  page.wait(5000);
  await page.submit('Accepted');
  page.write('an edit after Accepted');

  const next = await open({ storage: page.storage, day: 4 });
  await next.click(TODO);
  await next.click('.lco-row');
  assert.equal(next.code(), 'starter');
  assert.equal(next.$('#lco-timer-text').textContent, '00:00');
});

test('the earlier draft and solve time are kept, and the mail list still shows them', async () => {
  const page = await withDraft();
  await page.click('[data-slug="two-sum"]'); // due, but opened from the mail list
  assert.equal(page.code(), 'my solution');
  await page.click(TODO);
  await page.click('.lco-row');
  page.write('second try');
  await page.submit('Accepted');
  assert.equal(page.sent.at(-1)[3], 'second try');
  await page.click(MAIL);
  await page.click('[data-slug="two-sum"]');
  assert.equal(page.code(), 'my solution');
  assert.equal(page.$('#lco-timer-text').textContent, '01:00');
  assert.equal(page.$('#lco-attempt'), null);
});

test('the earlier draft can be restored, in its own language, without losing the attempt', async () => {
  const page = await withDraft();
  await page.click(TODO);
  await page.click('.lco-row');
  page.$('#lco-lang').value = 'python3';
  page.$('#lco-lang').dispatchEvent(new page.window.Event('change', { bubbles: true }));
  page.write('attempt');
  await page.click('[data-action="restoreDraft"]');
  assert.deepEqual([page.code(), page.$('#lco-lang').value, page.$('#lco-attempt')], ['my solution', 'cpp', null]);
  assert.equal(page.$('#lco-timer-text').textContent, '01:00');

  await page.click('.lco-row');
  page.$('#lco-lang').value = 'python3';
  page.$('#lco-lang').dispatchEvent(new page.window.Event('change', { bubbles: true }));
  assert.equal(page.code(), 'attempt');
});

test('without an earlier draft there is nothing to restore', async () => {
  const { storage } = await scheduled();
  const page = await open({ storage, day: 1 });
  await page.click(TODO);
  await page.click('.lco-row');
  assert.ok(page.$('#lco-attempt'));
  assert.equal(page.$('[data-action="restoreDraft"]'), null);
});

test('the schedule is only kept in the browser, and the privacy policy says so', async () => {
  assert.doesNotMatch(readFileSync(new URL('src/review.js', root), 'utf8'), /fetch|LCOApi|chrome\.|XMLHttp|sendBeacon/);
  const policy = readFileSync(new URL('PRIVACY.md', root), 'utf8');
  assert.match(policy, /複習排程.*localStorage/);
  assert.match(policy, /review schedule.*localStorage/);
});

test('a broken schedule does not break the inbox', async () => {
  const page = await open({ storage: fakeStorage({ 'lco:reviews': '{oops' }) });
  assert.equal(page.rows().length, 2);
});

test('the buttons explain themselves in both languages', async () => {
  for (const language of ['en', 'zh']) {
    const { storage } = await scheduled();
    const page = await open({ storage, language, day: 1 });
    await page.click(TODO);
    await page.click('.lco-row');
    const buttons = [...page.window.document.querySelectorAll('.lco-review-check input, .lco-review button, .lco-attempt button, .lco-rail button')];
    assert.ok(buttons.length >= 8);
    for (const button of buttons) assert.ok(button.title.length > 3 && button.title !== button.textContent.trim(), button.outerHTML);
  }
});
