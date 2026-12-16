import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inbox, sampleQuestion } from './inbox.mjs';

const MORE = '[data-action="toggleTopics"]';
const getQuestion = async (slug) => sampleQuestion(slug, { title: slug, topicTags: slug === 'two-sum' ? [{ name: 'Hash <Table>', slug: 'hash-table' }, { name: 'Array', slug: 'array' }] : [] });

test('the topics of a problem are hidden until asked for, and can be hidden again', async () => {
  const { $, click } = await inbox({ api: { getQuestion } });
  const shown = () => !$('#lco-topics').hidden;
  assert.equal(shown(), false);
  assert.equal($(MORE).getAttribute('aria-expanded'), 'false');
  assert.equal($(MORE).textContent.trim(), '');
  await click(MORE);
  assert.equal(shown(), true);
  assert.equal($(MORE).getAttribute('aria-expanded'), 'true');
  assert.deepEqual([...$('#lco-topics').children].map((tag) => tag.textContent), ['Hash <Table>', 'Array']);
  await click(MORE);
  assert.equal(shown(), false);
});

test('opening a problem hides its topics again, and one without topics has no button', async () => {
  const { $, click } = await inbox({ api: { getQuestion } });
  await click(MORE);
  await click('[data-slug="add-two-numbers"]');
  assert.equal($(MORE), null);
  await click('[data-slug="two-sum"]');
  assert.equal($('#lco-topics').hidden, true);
});

test('the mail list shows no topics, and the tag folders still find the problem', async () => {
  const listTags = async () => ({ bySlug: { 'two-sum': ['hash-table'] }, names: { 'hash-table': 'Hash Table' } });
  const { $, click, window } = await inbox({ api: { getQuestion, listTags } });
  assert.doesNotMatch($('#lco-rows').innerHTML, /hash.table/i);
  await click('[data-folder="tag:hash-table"]');
  assert.deepEqual([...window.document.querySelectorAll('.lco-row')].map((row) => row.dataset.slug), ['two-sum']);
});
