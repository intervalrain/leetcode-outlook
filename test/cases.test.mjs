import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inbox, sampleQuestion } from './inbox.mjs';

const EXAMPLES = { 'two-sum': '[2,7]\n9', 'add-two-numbers': '[1]\n[2]' };
const RUN = '.lco-compose [data-action="run"]';
const SUBMIT = '.lco-compose [data-action="submit"]';
const INPUT = '#lco-cases';

// judged: what was sent to the judge, as [kind, test cases].
async function open(options) {
  const judged = [];
  const page = await inbox({
    api: {
      getQuestion: async (slug) => sampleQuestion(slug, { exampleTestcases: EXAMPLES[slug] }),
      judge: async (kind, question, lang, code, cases) => (judged.push([kind, cases]), { status_msg: 'Accepted', correct_answer: true }),
    },
    ...options,
  });
  return { ...page, judged, input: () => page.$(INPUT).value, error: () => page.$('#lco-cases-error').textContent };
}

test("starts with the problem's examples", async () => {
  const { input, judged, click } = await open();
  assert.equal(input(), EXAMPLES['two-sum']);
  await click(RUN);
  assert.deepEqual(judged, [['run', EXAMPLES['two-sum']]]);
});

test('run uses the edited input', async () => {
  const { type, judged, click } = await open();
  type(INPUT, '[3,3]\n6');
  await click(RUN);
  assert.deepEqual(judged, [['run', '[3,3]\n6']]);
});

test('edited input is remembered per problem, also after a reload', async () => {
  const first = await open();
  first.type(INPUT, '[3,3]\n6');
  await first.click('[data-slug="add-two-numbers"]');
  assert.equal(first.input(), EXAMPLES['add-two-numbers']);

  const reloaded = await open({ slug: 'add-two-numbers', storage: first.storage });
  assert.equal(reloaded.input(), EXAMPLES['add-two-numbers']);
  await reloaded.click('[data-slug="two-sum"]');
  assert.equal(reloaded.input(), '[3,3]\n6');
});

test('restore brings the examples back, also after a reload', async () => {
  const { type, click, input, storage } = await open();
  type(INPUT, '[3,3]\n6');
  await click('[data-action="restoreCases"]');
  assert.equal(input(), EXAMPLES['two-sum']);
  assert.equal((await open({ storage })).input(), EXAMPLES['two-sum']);
});

test('running with empty input shows a message and sends nothing', async () => {
  for (const empty of ['', ' \n ']) {
    const { type, click, judged, error, $ } = await open();
    type(INPUT, empty);
    await click(RUN);
    assert.deepEqual(judged, []);
    assert.match(error(), /no test cases/);
    assert.equal($('#lco-thread').children.length, 0);

    type(INPUT, '[1]\n1');
    assert.equal(error(), '');
    await click(RUN);
    assert.deepEqual(judged, [['run', '[1]\n1']]);
  }
});

test('submit works with empty input', async () => {
  const { type, click, judged, error } = await open();
  type(INPUT, '');
  await click(SUBMIT);
  assert.equal(judged[0][0], 'submit');
  assert.equal(error(), '');
});

test('the shortcuts work in the input, and Esc leaves it before the boss key', async () => {
  const { window, $, judged } = await open();
  const press = (init) => $(INPUT).dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  $(INPUT).focus();
  press({ key: "'", ctrlKey: true });
  await new Promise((resolve) => setTimeout(resolve, 20));
  press({ key: 'Enter', metaKey: true });
  press({ key: 'Enter' });
  assert.deepEqual(judged.map(([kind]) => kind), ['run', 'submit']);

  const boss = () => window.document.documentElement.classList.contains('lco-boss');
  press({ key: 'Escape' });
  assert.equal(window.document.activeElement, window.document.body);
  assert.equal(boss(), false);
});

test('a locked problem has no input and does not fail', async () => {
  const { $ } = await open({ api: { getQuestion: async (slug) => sampleQuestion(slug, { content: null, codeSnippets: null, exampleTestcases: null }) } });
  assert.equal($(INPUT), null);
  assert.match($('#lco-read').textContent, /Premium/);
});
