import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { load } from './load.mjs';

const { window } = new JSDOM('');
const { LCOUi: ui } = load('src/ui.js', { DOMParser: window.DOMParser });
const parse = (html) => new window.DOMParser().parseFromString(html, 'text/html').body;

const question = (fields) => ({
  questionFrontendId: '1', title: 'Two Sum', difficulty: 'Easy', topicTags: [], hints: [], content: '', ...fields,
});
const statement = (content) => parse(ui.reading(question({ content }), [], null)).querySelector('.lco-mail-body');

// ---------- Problem content ----------
test('problem content keeps its formatting', () => {
  const body = statement('<p>Given <code>nums[i] &lt; 5</code>, <strong class="example">return</strong> x<sup>2</sup>.</p><img src="https://assets.leetcode.com/a.png">');
  assert.equal(body.querySelector('code').textContent, 'nums[i] < 5');
  assert.equal(body.querySelector('strong').className, 'example');
  assert.equal(body.querySelector('sup').textContent, '2');
  assert.equal(body.querySelector('img').getAttribute('src'), 'https://assets.leetcode.com/a.png');
});

for (const tag of ['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta']) {
  test(`problem content loses <${tag}>`, () => {
    const body = statement(`<p>before</p><${tag}></${tag}><p>after</p>`);
    assert.equal(body.querySelector(tag), null);
    assert.match(body.textContent, /before\s*after/);
  });
}

test('problem content loses event handlers and javascript: links', () => {
  const body = statement('<img src="a.png" onerror="steal()"><a href=" JavaScript:steal()">x</a><a href="/problems/3sum/">3Sum</a>');
  assert.equal(body.querySelector('img').hasAttribute('onerror'), false);
  const [bad, good] = body.querySelectorAll('a');
  assert.equal(bad.hasAttribute('href'), false);
  assert.equal(good.getAttribute('href'), '/problems/3sum/');
});

test('hints are sanitized too, and closed at first', () => {
  const body = parse(ui.reading(question({ hints: ['<b onclick="steal()">Use a map</b><script>steal()</script>'] }), [], null));
  const hint = body.querySelector('[data-hint-body="0"]');
  assert.equal(hint.hidden, true);
  assert.match(hint.textContent, /Use a map/);
  assert.equal(hint.querySelector('script, [onclick]'), null);
});

test('a locked problem says that it needs Premium', () => {
  assert.match(statement(null).textContent, /Premium/);
});

// ---------- Judge results ----------
function result(kind, fields, solveMs) {
  const card = parse(ui.resultCard(kind, fields, solveMs));
  const texts = (selector) => [...card.querySelectorAll(selector)].map((n) => n.textContent);
  const zip = (keys, values) => Object.fromEntries(keys.map((k, i) => [k, values[i]]));
  const status = card.querySelector('.lco-result-status');
  return {
    status: status.textContent,
    ok: status.classList.contains('is-ok'),
    facts: zip(texts('dt'), texts('dd')),
    blocks: zip(texts('.lco-label'), texts('.lco-pre')),
    card,
  };
}

test('an accepted submission shows the solve time, runtime and memory', () => {
  const r = result('submit', {
    status_msg: 'Accepted', status_runtime: '3 ms', runtime_percentile: 91.234, status_memory: '12 MB', memory_percentile: 50,
    total_correct: 63, total_testcases: 63,
  }, 754_000);
  assert.equal(r.status, 'Accepted');
  assert.equal(r.ok, true);
  assert.deepEqual(r.facts, {
    解題時間: '12:34', 執行時間: '3 ms · 勝過 91.2%', 記憶體: '12 MB · 勝過 50.0%', 通過測資: '63 / 63',
  });
});

test('a wrong answer shows the failing case', () => {
  const r = result('submit', {
    status_msg: 'Wrong Answer', total_correct: 0, total_testcases: 63, last_testcase: '[3,3]\n6', code_output: '[]', expected_output: '[0,1]',
  });
  assert.equal(r.status, 'Wrong Answer');
  assert.equal(r.ok, false);
  assert.deepEqual(r.facts, { 通過測資: '0 / 63' });
  assert.deepEqual(r.blocks, { 最後執行的測資: '[3,3]\n6', 你的輸出: '[]', 預期輸出: '[0,1]' });
});

test('a run compares the output with the expected output', () => {
  const run = (correct_answer) =>
    result('run', { status_msg: 'Accepted', correct_answer, code_answer: ['[0,1]', '[1,2]', ''], expected_code_answer: ['[0,1]', '[1,2]', ''] });
  assert.equal(run(true).status, '輸出與預期相符');
  assert.equal(run(true).ok, true);
  assert.equal(run(false).status, '輸出與預期不符');
  assert.equal(run(false).ok, false);
  assert.equal(run(true).blocks['你的輸出'], '[0,1]\n[1,2]');
});

test('compile and runtime errors show the full message', () => {
  const compile = result('submit', { status_msg: 'Compile Error', compile_error: 'short', full_compile_error: 'Line 1: long' });
  assert.deepEqual(compile.blocks, { 編譯錯誤: 'Line 1: long' });
  const runtime = result('submit', { status_msg: 'Runtime Error', runtime_error: 'segfault' });
  assert.deepEqual(runtime.blocks, { 執行錯誤: 'segfault' });
});

test('judge output is shown as text, never as HTML', () => {
  const r = result('run', { status_msg: 'Accepted', correct_answer: true, std_output_list: ['<img src=x onerror=steal()>'] });
  assert.equal(r.blocks.stdout, '<img src=x onerror=steal()>');
  assert.equal(r.card.querySelector('img'), null);
});
