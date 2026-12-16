import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inbox, sampleQuestion, settle } from './inbox.mjs';

const problem = (i) => ({ id: String(i), slug: `p${i}`, title: `Problem ${i}`, difficulty: 'Medium', paid: false, status: [null, 'ac', 'notac'][i % 3], acRate: 0.5 });

async function open({ total = 250, api = {}, ...options } = {}) {
  const opened = [];
  const page = await inbox({
    slug: 'p5', ...options,
    api: {
      listProblems: async () => Array.from({ length: total }, (_, i) => problem(i + 1)),
      getQuestion: async (slug) => (opened.push(slug), sampleQuestion(slug)),
      ...api,
    },
  });
  const { window } = page;
  const active = () => window.document.activeElement;
  return {
    ...page, opened, active,
    focused: () => active().dataset.slug,
    reachable: () => [...window.document.querySelectorAll('.lco-row[tabindex="0"]')].map((row) => row.dataset.slug),
    // Returns false if the list used the key itself.
    press: (key, options) => active().dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })),
    enter: () => page.$('.lco-row[tabindex="0"]').focus(),
  };
}

test('Tab reaches one row: the open problem, or else the first', async () => {
  const { reachable, click } = await open();
  assert.deepEqual(reachable(), ['p5']);
  await click('[data-folder="sent"]'); // p5 is not solved
  assert.deepEqual(reachable(), ['p1']);
});

test('arrows, Home and End move between rows, and Enter opens the problem', async () => {
  const { enter, press, focused, opened, reachable } = await open({ slug: 'p1' });
  enter();
  press('ArrowDown');
  press('ArrowDown');
  assert.equal(focused(), 'p3');
  assert.deepEqual(reachable(), ['p3'], 'coming back with Tab returns here');
  assert.deepEqual(opened, ['p1'], 'moving opens nothing');
  press('Enter');
  await settle();
  assert.equal(opened.at(-1), 'p3');
  assert.equal(focused(), 'p3');
  press('ArrowUp');
  assert.equal(focused(), 'p2');
  press('Home');
  press('ArrowUp');
  assert.equal(focused(), 'p1');
});

test('moving past the loaded rows loads more, up to the last one', async () => {
  const { enter, press, focused, window } = await open({ slug: 'p100' });
  const rows = () => window.document.querySelectorAll('.lco-row').length;
  assert.equal(rows(), 100);
  enter();
  press('ArrowDown');
  assert.equal(focused(), 'p101');
  assert.equal(rows(), 200);
  press('End');
  assert.equal(focused(), 'p250');
  press('ArrowDown');
  assert.equal(focused(), 'p250');
});

test('the focused row is scrolled into view', async () => {
  const page = await open({ slug: 'p1' });
  const seen = [];
  page.window.HTMLElement.prototype.scrollIntoView = function scroll() {
    seen.push(this.dataset.slug);
  };
  page.enter();
  page.press('ArrowDown');
  page.press('End');
  assert.deepEqual(seen, ['p2', 'p250']);
});

test('a screen reader gets the title, difficulty, status and position of each row', async () => {
  const { $ } = await open();
  const row = (n) => $(`[data-slug="p${n}"]`);
  assert.equal($('#lco-rows').getAttribute('role'), 'listbox');
  assert.equal($('#lco-rows').getAttribute('aria-label'), 'Inbox');
  assert.deepEqual([1, 2, 3].map((n) => row(n).getAttribute('aria-label')), ['Problem 1, #1, Medium, Replied', 'Problem 2, #2, Medium, Draft', 'Problem 3, #3, Medium, Unread']);
  assert.deepEqual(['role', 'aria-posinset', 'aria-setsize', 'aria-selected'].map((name) => row(5).getAttribute(name)), ['option', '5', '250', 'true']);
  assert.equal(row(4).getAttribute('aria-selected'), 'false');
  assert.match((await open({ language: 'zh' })).$('[data-slug="p1"]').getAttribute('aria-label'), /^Problem 1, #1, Medium, 已回覆$/);
});

test('the status is announced as it is after a submission, and the focus stays', async () => {
  const { enter, $, focused } = await open({ slug: 'p3' });
  enter();
  $('.lco-compose [data-action="submit"]').click(); // a click from a script does not move the focus
  await settle();
  assert.match($('[data-slug="p3"]').getAttribute('aria-label'), /Replied/);
  assert.equal(focused(), 'p3');
});

test('tags that load late do not take the focus away', async () => {
  let answer;
  const { enter, press, focused } = await open({ slug: 'p1', api: { listTags: () => new Promise((resolve) => (answer = resolve)) } });
  enter();
  press('End');
  answer({ bySlug: {}, names: {} });
  await settle();
  assert.equal(focused(), 'p250');
  press('ArrowUp');
  assert.equal(focused(), 'p249');
});

test('the editor, the search box and shortcuts keep their keys', async () => {
  const { $, press, focused, enter, active, opened } = await open({ slug: 'p1' });
  for (const selector of ['#lco-search', '#lco-cases']) {
    $(selector).focus();
    for (const key of ['ArrowDown', 'Home', 'End', 'Enter']) assert.equal(press(key), true, `${selector} ${key}`);
    assert.equal(active(), $(selector));
  }
  enter();
  for (const options of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true }]) assert.equal(press('ArrowDown', options), true);
  assert.equal(press('j'), true);
  assert.equal(focused(), 'p1');
  assert.deepEqual(opened, ['p1']);
});

test('the rows of To Do work the same, and Enter on their buttons does not open the problem', async () => {
  const page = await open({ slug: 'p1', clock: { now: '2026-12-16T12:00' } });
  page.storage.setItem('lco:reviews', JSON.stringify({ p1: { step: 0, due: '2026-12-01' }, p4: { step: 0, due: '2026-12-02' } }));
  await page.click('[data-view="todo"]');
  assert.equal(page.$('#lco-rows').getAttribute('role'), 'list');
  assert.match(page.$('.lco-row').getAttribute('aria-label'), /^Problem 1, #1, Medium, Review due Dec 1, 2026$/);
  page.enter();
  page.press('ArrowDown');
  assert.equal(page.focused(), 'p4');
  const count = page.opened.length;
  page.$('[data-slug="p4"] [data-action="postponeReview"]').focus();
  assert.equal(page.press('Enter'), true);
  await settle();
  assert.equal(page.opened.length, count);
});
