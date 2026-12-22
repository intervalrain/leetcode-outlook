import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inbox, settle } from './inbox.mjs';

const GROUP = '[data-group="lists"]';
const LINK = '.lco-folder-link[href*="problem-list"]';
const folder = (slug) => `[data-folder="list:${slug}"]`;

// 200 problems; the first 50 are solved. contents: { list slug: numbers of its problems }
async function open({ contents = { mine: [1, 60, 70], saved: [60, 80] }, api = {}, ...options } = {}) {
  const asked = [];
  const page = await inbox({
    slug: 'p1', ...options,
    api: {
      listProblems: async () => Array.from({ length: 200 }, (_, i) => ({ id: String(i + 1), slug: `p${i + 1}`, title: `Problem ${i + 1}`, difficulty: i % 2 ? 'Easy' : 'Hard', paid: false, status: i < 50 ? 'ac' : null, acRate: 0.5 })),
      getLists: async () => Object.keys(contents).map((slug) => ({ slug, name: `<${slug}>` })),
      getListProblems: async (slug) => (asked.push(slug), contents[slug].map((n) => `p${n}`)),
      ...api,
    },
  });
  const { window, $ } = page;
  return {
    ...page, asked,
    rows: () => [...window.document.querySelectorAll('.lco-row')].map((row) => row.dataset.slug),
    count: (slug) => $(`${folder(slug)} .lco-count`).textContent,
  };
}

test('each list is a folder with exactly its problems', async () => {
  const { $, window, click, rows } = await open();
  assert.equal($(GROUP).textContent, 'My Lists');
  assert.deepEqual([...window.document.querySelectorAll('[data-folder^="list:"] .lco-folder-name')].map((f) => f.textContent), ['<mine>', '<saved>']);
  await click(folder('mine'));
  assert.equal($('#lco-folder-title').textContent, '<mine>');
  assert.deepEqual(rows(), ['p1', 'p60', 'p70']);
  await click(folder('saved'));
  assert.deepEqual(rows(), ['p60', 'p80']);
});

test('a list of 150 problems is complete, and filters, sorting and search work in it', async () => {
  const { $, click, count, rows, type, window } = await open({ contents: { big: Array.from({ length: 150 }, (_, i) => i + 1) } });
  assert.equal(count('big'), '100');
  await click(folder('big'));
  assert.match($('#lco-list-count').textContent, /^150 /);
  await click('#lco-filter-btn');
  const choose = async (selector) => {
    const input = $(selector);
    assert.equal(input.type, 'radio');
    input.checked = true;
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    await settle();
  };
  await choose('[data-filter="status"][value="unread"]');
  assert.match($('#lco-list-count').textContent, /^100 /);
  assert.equal(rows().length, 100);
  assert.equal(rows()[0], 'p51');
  await choose('[data-filter="sort"][value="difficulty-asc"]');
  assert.deepEqual(rows().slice(0, 2), ['p52', 'p54'], 'Easy ones first');
  await choose('[data-filter="sort"][value="id"]');
  type('#lco-search', 'Problem 14');
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.deepEqual(rows(), Array.from({ length: 10 }, (_, i) => `p${140 + i}`));
});

test('the number of unsolved problems appears when the list has loaded, and follows a submission', async () => {
  let answer;
  const { $, click, count, rows } = await open({ slug: 'p60', contents: { mine: [] }, api: { getListProblems: () => new Promise((resolve) => (answer = resolve)) } });
  assert.equal(count('mine'), '');
  await click(folder('mine'));
  assert.equal(rows().length, 0);
  assert.ok($('#lco-rows .lco-spinner'), 'loading, not "nothing here"');
  assert.equal($('#lco-list-count').textContent, '', 'not "0 items"');
  answer(['p1', 'p60', 'p70']);
  await settle();
  assert.deepEqual(rows(), ['p1', 'p60', 'p70']);
  assert.equal(count('mine'), '2');
  await click('.lco-compose [data-action="submit"]');
  assert.equal(count('mine'), '1');
});

test('a link opens the page of LeetCode for managing lists, and nothing here changes a list', async () => {
  const { $, window, click } = await open();
  const link = $(LINK);
  assert.equal(link.href, 'https://leetcode.com/problem-list/');
  assert.equal(link.target, '_blank');
  assert.ok(link.title.length > link.textContent.length);
  const { content_scripts: scripts } = JSON.parse((await import('node:fs')).readFileSync(new URL('../manifest.json', import.meta.url)));
  for (const { matches } of scripts) assert.ok(!matches.some((m) => m.includes('problem-list')), 'the page keeps its original look');
  await click(GROUP);
  assert.equal(window.document.querySelectorAll('[data-folder^="list:"], ' + LINK).length, 0, 'collapsed');
});

test('changes made on LeetCode appear after a reload', async () => {
  const contents = { mine: [60] };
  const first = await open({ contents });
  await first.click(folder('mine'));
  assert.deepEqual(first.rows(), ['p60']);
  contents.mine.push(61);
  contents.other = [62];
  const second = await open({ contents, storage: first.storage });
  await second.click(folder('mine'));
  assert.deepEqual(second.rows(), ['p60', 'p61']);
  assert.ok(second.$(folder('other')));
});

test('without lists there is no group', async () => {
  const { $ } = await open({ contents: {} });
  assert.equal($(GROUP), null);
  assert.equal($(LINK), null);
});

test('if the lists cannot be loaded the group says so and offers a retry, and the inbox works', async () => {
  let fail = true;
  const { $, click, rows } = await open({ api: { getLists: async () => { if (fail) throw new Error('HTTP 500'); return [{ slug: 'mine', name: 'Mine' }]; } } });
  assert.match($('.lco-folder-error').textContent, /could not be loaded.*HTTP 500/s);
  await click('[data-folder="sent"]');
  assert.equal(rows().length, 50);
  fail = false;
  await click('[data-action="loadLists"]');
  assert.equal($('.lco-folder-error'), null);
  await click(folder('mine'));
  assert.equal(rows().length, 3);
});

test('a list that cannot be loaded says so when opened, and the others work', async () => {
  let fail = true;
  const getListProblems = async (slug) => {
    if (slug === 'mine' && fail) throw new Error('HTTP 500');
    return ['p60'];
  };
  const { $, click, count, rows } = await open({ api: { getListProblems } });
  assert.equal(count('mine'), '');
  assert.equal(count('saved'), '1');
  await click(folder('mine')); // opening it tries again
  assert.match($('#lco-rows').textContent, /This list could not be loaded.*HTTP 500/s);
  fail = false;
  await click('[data-action="loadList"]');
  assert.deepEqual(rows(), ['p60']);
});

test('at most three lists load at once, and an opened one does not wait for its turn', async () => {
  const asked = [];
  const answers = [];
  const contents = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((slug) => [slug, []]));
  const { click } = await open({ contents, api: { getListProblems: (slug) => (asked.push(slug), new Promise((resolve) => answers.push(resolve))) } });
  assert.deepEqual(asked, ['a', 'b', 'c']);
  await click(folder('e'));
  assert.deepEqual(asked, ['a', 'b', 'c', 'e']);
  while (answers.length) {
    answers.shift()([]);
    await settle();
  }
  assert.deepEqual(asked, ['a', 'b', 'c', 'e', 'd'], 'each list once');
});

test('a list that arrives late does not take the focus from the folder pane', async () => {
  let answer;
  const { $, window } = await open({ contents: { mine: [] }, api: { getListProblems: () => new Promise((resolve) => (answer = resolve)) } });
  $('[data-folder="sent"]').focus();
  answer(['p60']);
  await settle();
  assert.equal(window.document.activeElement.dataset.folder, 'sent');
});

test('the group is in the chosen language', async () => {
  const { $ } = await open({ language: 'zh' });
  assert.equal($(GROUP).textContent, '我的題單');
  assert.equal($(LINK).textContent, '在 LeetCode 管理');
});
