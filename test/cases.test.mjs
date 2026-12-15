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
    assert.equal($('#lco-cases-body').hidden, false, 'the message must be visible');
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

// ---------- The attachment ----------
const ATTACHMENT = '#lco-cases-attach';
const isOpen = ({ $ }) => !$('#lco-cases-body').hidden && $(ATTACHMENT).getAttribute('aria-expanded') === 'true';

test('the test cases are a closed attachment between the subject and the editor', async () => {
  const page = await open();
  const order = [...page.$('.lco-compose').children];
  const at = (selector) => order.indexOf(page.$(selector));
  const subject = order.findIndex((el) => el.textContent.startsWith('RE:'));
  assert.ok(subject < at(ATTACHMENT) && at(ATTACHMENT) < at('#lco-cases-body') && at('#lco-cases-body') < at('#lco-code'));
  assert.equal(page.$(ATTACHMENT).tagName, 'BUTTON'); // so Tab, Enter and Space work
  assert.equal(isOpen(page), false);
  await page.click(ATTACHMENT);
  assert.equal(isOpen(page), true);
  await page.click(ATTACHMENT);
  assert.equal(isOpen(page), false);
});

test('the format is explained in both languages', async () => {
  const note = async (language) => (await open({ language })).$('#lco-cases-note').textContent;
  assert.match(await note('en'), /One argument per line.*further cases directly below/);
  assert.match(await note('zh'), /每行一個參數.*接在下面/);
});

test('the attachment is marked "Edited" only while it differs from the examples', async () => {
  const { type, click, $, storage } = await open();
  const mark = () => $('#lco-cases-mark').textContent;
  assert.equal(mark(), 'Examples');
  type(INPUT, '[3,3]\n6');
  assert.equal(mark(), 'Edited');
  assert.equal((await open({ storage })).$('#lco-cases-mark').textContent, 'Edited');
  type(INPUT, EXAMPLES['two-sum']);
  assert.equal(mark(), 'Examples');
  type(INPUT, '');
  assert.equal(mark(), 'Edited');
  await click('[data-action="restoreCases"]');
  assert.equal(mark(), 'Examples');
});

// How LeetCode reports bad input: after running, or by refusing the request.
const REJECTIONS = {
  'as a result': async () => ({ status_msg: 'Runtime Error', invalid_testcase: true, full_runtime_error: '2 is not valid value for type integer[]' }),
  'by refusing': async () => {
    throw Object.assign(new Error('2 is not valid value for type integer[]'), { refused: true });
  },
};
for (const [how, judge] of Object.entries(REJECTIONS)) {
  test(`input that LeetCode rejects ${how} is kept, with the error shown and the attachment open`, async () => {
    const page = await open({ api: { judge } });
    page.type(INPUT, '2');
    await page.click(RUN);
    assert.match(page.$('#lco-thread').textContent, /2 is not valid value for type integer\[\]/);
    assert.equal(page.input(), '2');
    assert.equal(isOpen(page), true);
  });
}

test('other failures leave the attachment closed', async () => {
  const runtime = await open({ api: { judge: async () => ({ status_msg: 'Runtime Error', full_runtime_error: 'x' }) } });
  await runtime.click(RUN);
  assert.equal(isOpen(runtime), false);
  const offline = await open({ api: { judge: async () => { throw new Error('HTTP 500'); } } });
  await offline.click(RUN);
  assert.equal(isOpen(offline), false);
});

test('a locked problem has no input and does not fail', async () => {
  const { $ } = await open({ api: { getQuestion: async (slug) => sampleQuestion(slug, { content: null, codeSnippets: null, exampleTestcases: null }) } });
  assert.equal($(INPUT), null);
  assert.match($('#lco-read').textContent, /Premium/);
});

// ---------- Add the case that failed a submission ----------
const ADD = '[data-action="addCase"]';

// Opens Two Sum and submits; LeetCode answers with `result`.
async function submitted(result, cases) {
  const runs = [];
  const page = await open({
    api: {
      getQuestion: async (slug) => sampleQuestion(slug, { exampleTestcases: EXAMPLES[slug] }),
      judge: async (kind, question, lang, code, input) => (kind === 'run' ? (runs.push(input), { status_msg: 'Accepted', correct_answer: true }) : result),
    },
  });
  if (cases !== undefined) page.type(INPUT, cases);
  await page.click(SUBMIT);
  return { ...page, runs };
}

const wrong = (last_testcase, fields) => ({ status_msg: 'Wrong Answer', last_testcase, code_output: '[]', expected_output: '[0,1]', ...fields });

test('a failing case is added after the existing ones, used by run and remembered', async () => {
  const { click, runs, storage } = await submitted(wrong('[3,3]\n6'));
  await click(ADD);
  await click(RUN);
  assert.deepEqual(runs, ['[2,7]\n9\n[3,3]\n6']);
  assert.equal((await open({ storage })).input(), '[2,7]\n9\n[3,3]\n6');
});

test('adding a case marks the attachment "Edited", unless it was there already', async () => {
  const mark = ({ $ }) => $('#lco-cases-mark').textContent;
  const added = await submitted(wrong('[3,3]\n6'));
  assert.match(added.$(ADD).title, /test cases that Run uses/);
  assert.equal(mark(added), 'Examples');
  await added.click(ADD);
  assert.equal(mark(added), 'Edited');

  const example = await submitted(wrong(EXAMPLES['two-sum']));
  await example.click(ADD);
  assert.equal(mark(example), 'Examples');
});

test('a case that is already there is not added again', async () => {
  const { click, input } = await submitted(wrong('[3,3]\n6'));
  await click(ADD);
  await click(ADD);
  assert.equal(input(), '[2,7]\n9\n[3,3]\n6');

  const example = await submitted(wrong('[2,7]\n9\n'), '[2,7] \n9\n');
  await example.click(ADD);
  assert.equal(example.input(), '[2,7] \n9\n', 'the input is left as it was');
});

test('only a whole case counts as already there', async () => {
  // "9" and "[4]" are both present, but as the end of one case and the start of the next.
  const { click, input } = await submitted(wrong('9\n[4]'), '[2,7]\n9\n[4]\n5');
  await click(ADD);
  assert.equal(input(), '[2,7]\n9\n[4]\n5\n9\n[4]');
});

test('a case added to an empty input is the only one', async () => {
  const { click, input } = await submitted(wrong('[3,3]\n6'), ' \n');
  await click(ADD);
  assert.equal(input(), '[3,3]\n6');
});

test('a case with quotes and markup arrives unchanged', async () => {
  const text = '"a\\"<b>&amp;\'"';
  const { click, input } = await submitted(wrong(text), '');
  await click(ADD);
  assert.equal(input(), text);
});

test('the action is shown only when a submission failed on a case', async () => {
  const shown = async (result) => (await submitted(result)).$(ADD) !== null;
  for (const status_msg of ['Wrong Answer', 'Runtime Error', 'Time Limit Exceeded']) assert.equal(await shown(wrong('1\n2', { status_msg })), true, status_msg);
  assert.equal(await shown({ status_msg: 'Compile Error', compile_error: 'x', last_testcase: '1\n2' }), false);
  assert.equal(await shown(wrong('')), false);
  assert.equal(await shown(wrong(undefined)), false);
  assert.equal(await shown({ status_msg: 'Accepted', last_testcase: '1\n2' }), false);

  const { click, $ } = await open({ api: { judge: async () => wrong('1\n2', { correct_answer: false }) } });
  await click(RUN);
  assert.ok($('#lco-thread .lco-result'));
  assert.equal($(ADD), null, 'a run is not a submission');
});
