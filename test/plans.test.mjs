import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inbox, settle } from './inbox.mjs';

const GROUP = '[data-group="plans"]';
const LINK = '.lco-folder-link[href="https://leetcode.com/studyplan/"]';
const folder = (slug) => `[data-folder="plan:${slug}"]`;
const slugs = (...numbers) => numbers.map((n) => `p${n}`);

// 100 problems; the first 20 are solved. contents: { plan slug: numbers of its problems, in its order }
async function open({ contents = { top: [70, 1, 60], sql: [80, 60] }, api = {}, ...options } = {}) {
  const page = await inbox({
    slug: 'p60', ...options,
    api: {
      listProblems: async () => Array.from({ length: 100 }, (_, i) => ({ id: String(i + 1), slug: `p${i + 1}`, title: `Problem ${i + 1}`, difficulty: i % 2 ? 'Easy' : 'Hard', paid: false, status: i < 20 ? 'ac' : null, acRate: 0.5 })),
      getPlans: async () => Object.keys(contents).map((slug) => ({ slug, name: `<${slug}>` })),
      getPlanProblems: async (slug) => ({ slugs: slugs(...contents[slug]), locked: false }),
      ...api,
    },
  });
  const { window, $ } = page;
  return {
    ...page,
    rows: () => [...window.document.querySelectorAll('.lco-row')].map((row) => row.dataset.slug),
    names: () => [...window.document.querySelectorAll('[data-folder^="plan:"] .lco-folder-name')].map((f) => f.textContent),
    count: (slug) => $(`${folder(slug)} .lco-count`).textContent,
    async choose(name, value) {
      await page.click('#lco-filter-btn');
      const input = $(`[data-filter="${name}"][value="${value}"]`);
      const label = input.closest('label').textContent.trim();
      input.checked = true;
      input.dispatchEvent(new window.Event('change', { bubbles: true }));
      await page.click('#lco-filter-btn');
      return label;
    },
  };
}

test('each plan in progress is a folder below the lists, with its problems in the order of the plan', async () => {
  const { $, window, click, rows, names } = await open({ api: { getLists: async () => [{ slug: 'top', name: 'Mine' }], getListProblems: async () => ['p9', 'p5'] } });
  const groups = [...window.document.querySelectorAll('[data-group]')].map((g) => g.dataset.group);
  assert.deepEqual(groups.slice(0, 3), ['folders', 'lists', 'plans']);
  assert.equal($(GROUP).textContent, 'Study Plans');
  assert.deepEqual(names(), ['<top>', '<sql>']);
  await click(folder('top'));
  assert.equal($('#lco-folder-title').textContent, '<top>');
  assert.match($(folder('top')).title, /study plan "<top>"/);
  assert.deepEqual(rows(), slugs(70, 1, 60));
  await click(folder('sql'));
  assert.deepEqual(rows(), slugs(80, 60));
  await click('[data-folder="list:top"]'); // a list with the same slug is another folder
  assert.deepEqual(rows(), slugs(5, 9), 'by number');
});

test('other sort orders, filters and search work, and the order of the plan comes back', async () => {
  const { click, rows, choose, type } = await open();
  await click(folder('top'));
  assert.match(await choose('sort', 'difficulty-asc'), /Easy/);
  assert.deepEqual(rows(), slugs(60, 70, 1));
  assert.equal(await choose('sort', 'id'), 'Plan order');
  assert.deepEqual(rows(), slugs(70, 1, 60));
  await choose('status', 'unread');
  assert.deepEqual(rows(), slugs(70, 60));
  await choose('status', 'all');
  type('#lco-search', 'Problem 1');
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.deepEqual(rows(), ['p1']);
  type('#lco-search', '');
  await new Promise((resolve) => setTimeout(resolve, 200));
  await click('[data-folder="sent"]');
  assert.equal(rows()[0], 'p1', 'other folders stay sorted by number');
  assert.match(await choose('sort', 'id'), /^Number/);
});

test('the number of unsolved problems appears when the plan has loaded, and follows a submission', async () => {
  let answer;
  const { $, click, count } = await open({ contents: { top: [] }, api: { getPlanProblems: () => new Promise((resolve) => (answer = resolve)) } });
  assert.equal(count('top'), '');
  await click(folder('top'));
  assert.ok($('#lco-rows .lco-spinner'), 'loading, not "nothing here"');
  answer({ slugs: slugs(...Array.from({ length: 75 }, (_, i) => i + 1)), locked: false });
  await settle();
  assert.equal(count('top'), '55');
  await click('.lco-compose [data-action="submit"]');
  assert.equal(count('top'), '54');
});

test('without a plan in progress the group has only the link to LeetCode', async () => {
  const { $, names } = await open({ contents: {} });
  assert.ok($(GROUP));
  assert.deepEqual(names(), []);
  assert.equal($(LINK).textContent, 'Browse on LeetCode');
  assert.equal($(LINK).target, '_blank');
  assert.ok($(LINK).title.length > $(LINK).textContent.length);
});

test('a plan joined or left on LeetCode appears or disappears after a reload', async () => {
  const contents = { top: [60] };
  const first = await open({ contents });
  assert.deepEqual(first.names(), ['<top>']);
  delete contents.top;
  contents.sql = [61];
  const second = await open({ contents, storage: first.storage });
  assert.deepEqual(second.names(), ['<sql>']);
});

test('a plan that needs Premium says so', async () => {
  const { $, click } = await open({ api: { getPlanProblems: async () => ({ slugs: [], locked: true }) } });
  await click(folder('top'));
  assert.match($('#lco-rows').textContent, /Premium/);
  assert.equal($('#lco-list-count').textContent, '', 'not "0 items"');
  await click('[data-folder="daily"]');
  assert.doesNotMatch($('#lco-rows').textContent, /Premium/);
});

test('if the plans cannot be loaded the group says so and offers a retry, and the inbox works', async () => {
  let fail = true;
  const { $, click, rows } = await open({ api: { getPlans: async () => { if (fail) throw new Error('HTTP 500'); return [{ slug: 'top', name: 'Top' }]; } } });
  assert.match($('.lco-folder-error').textContent, /study plans could not be loaded.*HTTP 500/s);
  await click('[data-folder="sent"]');
  assert.equal(rows().length, 20);
  fail = false;
  await click('[data-action="loadPlans"]');
  assert.equal($('.lco-folder-error'), null);
  await click(folder('top'));
  assert.equal(rows().length, 3);
});

test('a plan whose problems cannot be loaded says so when opened, and can be tried again', async () => {
  let fail = true;
  const { $, click, rows } = await open({ api: { getPlanProblems: async () => { if (fail) throw new Error('HTTP 500'); return { slugs: ['p60'], locked: false }; } } });
  await click(folder('top'));
  assert.match($('#lco-rows').textContent, /This study plan could not be loaded.*HTTP 500/s);
  fail = false;
  await click('[data-action="loadList"]');
  assert.deepEqual(rows(), ['p60']);
});

test('the group is in the chosen language', async () => {
  const { $ } = await open({ language: 'zh' });
  assert.equal($(GROUP).textContent, '學習計畫');
});
