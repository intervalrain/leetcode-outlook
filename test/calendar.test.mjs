import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inbox, settle } from './inbox.mjs';

const CALENDAR = '[data-view="calendar"]';
const MAIL = '[data-view="mail"]';
const PREVIOUS = '[data-month="-1"]';
const NEXT = '[data-month="1"]';
const TODAY = '[data-month="today"]';

// LeetCode's today is December 16. One challenge per day up to then; the days in finished are completed.
async function open({ now = '2026-12-16T12:00:00Z', today = '2026-12-16', finished = [], slugs = {}, api = {}, ...options } = {}) {
  const asked = [];
  const getMonth = async (year, month) => {
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    asked.push(prefix);
    const dates = Array.from({ length: new Date(Date.UTC(year, month, 0)).getUTCDate() }, (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`);
    return {
      today,
      days: dates.filter((date) => date <= today).map((date) => ({ date, slug: slugs[date] ?? `p-${date}`, title: `Problem <${date}>`, difficulty: 'Medium', finished: finished.includes(date) })),
    };
  };
  const page = await inbox({ clock: { now }, api: { getMonth, ...api }, ...options });
  const cell = (date) => page.$(`#lco-calendar time[datetime="${date}"]`).closest('td');
  return {
    ...page, asked, cell,
    month: () => page.$('#lco-calendar h1').textContent,
    events: () => page.window.document.querySelectorAll('.lco-event').length,
    isOpen: () => page.$('#lco-root').classList.contains('is-calendar'),
  };
}

test('Calendar shows a month with the title and difficulty of each challenge', async () => {
  const { click, asked, isOpen, cell, events, month } = await open();
  assert.deepEqual(asked, [], 'nothing is loaded before it is opened');
  await click(CALENDAR);
  assert.equal(isOpen(), true);
  assert.equal(month(), 'December 2026');
  assert.match(cell('2026-12-01').textContent, /Problem <2026-12-01>.*Medium/s);
  assert.equal(events(), 16);
  assert.equal(cell('2026-12-01').cellIndex, 2, 'a Tuesday');
  assert.equal(cell('2026-12-17').querySelector('button'), null);
  await click(MAIL);
  assert.equal(isOpen(), false);
});

test('completed, missed, solved another day and today are told apart by text and icon', async () => {
  const { click, cell } = await open({ finished: ['2026-12-01'], slugs: { '2026-12-03': 'two-sum' }, solved: ['two-sum'] });
  await click(CALENDAR);
  const look = (date) => [cell(date).querySelector('small').textContent.trim(), cell(date).querySelector('svg').innerHTML];
  const looks = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-16'].map(look);
  assert.deepEqual(looks.map(([text]) => text), ['Completed', 'Missed', 'Solved another day', 'Not done yet']);
  assert.equal(new Set(looks.map(([, icon]) => icon)).size, 4);
  assert.match(cell('2026-12-16').textContent, /Today/);
  assert.doesNotMatch(cell('2026-12-15').textContent, /Today/);
});

test("today's completed challenge is both completed and today", async () => {
  const { click, cell } = await open({ finished: ['2026-12-16'] });
  await click(CALENDAR);
  assert.match(cell('2026-12-16').textContent, /Today.*Completed/s);
});

test('choosing a challenge opens it in the mail view', async () => {
  const opened = [];
  const { click, isOpen, $ } = await open({ slugs: { '2026-12-09': 'add-two-numbers' }, api: { getQuestion: async (slug) => (opened.push(slug), { titleSlug: slug, title: slug, codeSnippets: [], hints: [] }) } });
  await click(CALENDAR);
  await click('[data-challenge="add-two-numbers"]');
  assert.equal(isOpen(), false);
  assert.equal(opened.at(-1), 'add-two-numbers');
  assert.equal($('.lco-read-subject').textContent, 'add-two-numbers');
  assert.ok($(MAIL).classList.contains('is-active'));
});

test('the months can be turned, also over New Year, and Today comes back', async () => {
  const { click, month, events, asked, cell } = await open({ now: '2027-01-02T12:00:00Z', today: '2027-01-02' });
  await click(CALENDAR);
  assert.equal(events(), 2);
  await click(PREVIOUS);
  assert.equal(month(), 'December 2026');
  assert.equal(events(), 31);
  await click(NEXT);
  await click(NEXT);
  assert.equal(month(), 'February 2027');
  assert.equal(events(), 0);
  await click(TODAY);
  assert.equal(month(), 'January 2027');
  assert.ok(cell('2027-01-02').classList.contains('is-today'));
  assert.deepEqual(asked, ['2027-01', '2026-12', '2027-01', '2027-02', '2027-01']);
});

test('the first month of challenges has no previous one', async () => {
  const { click, $ } = await open({ now: '2020-05-03T12:00:00Z', today: '2020-05-03' });
  await click(CALENDAR);
  assert.equal($(PREVIOUS).disabled, false);
  await click(PREVIOUS);
  assert.equal($(PREVIOUS).disabled, true);
});

test("today is LeetCode's date, not the one of the computer", async () => {
  const ahead = await open({ now: '2026-12-31T23:30:00Z', today: '2026-12-31' }); // already January in Asia
  await ahead.click(CALENDAR);
  assert.equal(ahead.month(), 'December 2026');
  assert.ok(ahead.cell('2026-12-31').classList.contains('is-today'));

  const wrongClock = await open({ now: '2027-03-01T12:00:00Z' });
  await wrongClock.click(CALENDAR);
  assert.equal(wrongClock.month(), 'December 2026');
});

test('a failure shows the reason and a retry, and the inbox works', async () => {
  let fail = true;
  const api = { getMonth: async () => { if (fail) throw new Error('HTTP 500'); return { today: '2026-12-16', days: [] }; } };
  const { click, $, isOpen, month } = await open({ api });
  await click(CALENDAR);
  assert.match($('#lco-calendar').textContent, /could not be loaded.*HTTP 500.*Try again/s);
  await click(MAIL);
  await click('[data-slug="add-two-numbers"]');
  assert.equal(isOpen(), false);
  await click(CALENDAR);
  fail = false;
  await click('[data-action="loadMonth"]');
  assert.doesNotMatch($('#lco-calendar').textContent, /HTTP 500/);
  assert.equal(month(), 'December 2026');
});

test('a late answer does not replace the month chosen since', async () => {
  const answers = [];
  const { click, month, events } = await open({ api: { getMonth: () => new Promise((resolve) => answers.push(resolve)) } });
  await click(CALENDAR);
  await click(PREVIOUS);
  answers[1]({ today: '2026-12-16', days: [] });
  answers[0]({ today: '2026-12-16', days: [{ date: '2026-12-01', slug: 'x', title: 'X', difficulty: 'Easy' }] });
  await settle();
  assert.equal(month(), 'November 2026');
  assert.equal(events(), 0);

  await click(TODAY);
  await click(PREVIOUS);
  answers[2]({ today: '2027-01-01', days: [] }); // would go to January
  await settle();
  assert.equal(month(), 'November 2026');
});

test('nothing can be submitted from the calendar, and searching or a ribbon command returns to Mail', async () => {
  const { click, $, isOpen, type, window } = await open();
  await click(CALENDAR);
  for (const action of ['run', 'submit', 'reply', 'prev', 'next']) assert.equal($(`.lco-ribbon [data-action="${action}"]`).disabled, true, action);
  await click('[data-action="daily"]');
  assert.equal(isOpen(), false);
  assert.equal($('.lco-ribbon [data-action="submit"]').disabled, false);
  await click(CALENDAR);
  type('#lco-search', 'sum');
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(isOpen(), false);
  assert.equal(window.document.querySelectorAll('.lco-row').length, 1);
});

test('the calendar is in the chosen language, and its buttons explain themselves', async () => {
  for (const [language, name, missed] of [['en', 'December 2026', 'Missed'], ['zh', '2026年12月', '錯過']]) {
    const { click, month, cell, window } = await open({ language });
    await click(CALENDAR);
    assert.equal(month(), name);
    assert.match(cell('2026-12-01').textContent, new RegExp(missed));
    for (const button of window.document.querySelectorAll('#lco-calendar button')) assert.ok(button.title.length > 2 && button.title !== button.textContent.trim(), button.outerHTML);
  }
});
