import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const question = { titleSlug: 'two-sum', questionId: '1', exampleTestcases: '[1]\n2' };
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

// replies: what the fake LeetCode answers, in order. One more request than that fails the test.
const fakeLeetCode = (...replies) => fakeLeetCode.on('leetcode.com', ...replies);
fakeLeetCode.on = (hostname, ...replies) => {
  const requests = [];
  const { LCOApi: api } = load('src/api.js', {
    location: { hostname },
    document: { cookie: 'a=1; csrftoken=token' },
    setTimeout: (fn) => setImmediate(fn), // no real waiting between polls
    fetch: async (path, { method, headers, body }) => {
      requests.push({ path, method, csrf: headers['x-csrftoken'], body: body && JSON.parse(body) });
      const next = replies.shift();
      assert.ok(next, `unexpected request to ${path}`);
      return next;
    },
  });
  return { api, requests };
};

test('run sends the given test cases and polls until the result is ready', async () => {
  const done = { state: 'SUCCESS', status_msg: 'Accepted' };
  const { api, requests } = fakeLeetCode(reply({ interpret_id: 'run_1' }), reply({ state: 'PENDING' }), reply({ state: 'STARTED' }), reply(done));
  assert.deepEqual(await api.judge('run', question, 'cpp', 'code', '[2,7]\n9'), done);
  assert.deepEqual(requests[0], {
    path: '/problems/two-sum/interpret_solution/', method: 'POST', csrf: 'token',
    body: { lang: 'cpp', question_id: '1', typed_code: 'code', data_input: '[2,7]\n9' },
  });
  assert.deepEqual(requests.slice(1).map((r) => `${r.method} ${r.path}`), Array(3).fill('GET /submissions/detail/run_1/check/'));
});

test('submit sends the code without test cases', async () => {
  const { api, requests } = fakeLeetCode(reply({ submission_id: 42 }), reply({ state: 'SUCCESS' }));
  await api.judge('submit', question, 'cpp', 'code', '[2,7]\n9');
  assert.equal(requests[0].path, '/problems/two-sum/submit/');
  assert.deepEqual(requests[0].body, { lang: 'cpp', question_id: '1', typed_code: 'code' });
  assert.equal(requests[1].path, '/submissions/detail/42/check/');
});

test('explains why the judge could not be reached', async () => {
  const judge = (...replies) => fakeLeetCode(...replies).api.judge('submit', question, 'cpp', 'code');
  await assert.rejects(judge(reply({}, 403)), /登入/);
  await assert.rejects(judge(reply({}, 429)), /頻繁/);
  await assert.rejects(judge(reply({}, 500)), /HTTP 500/);
  await assert.rejects(judge(reply({ error: 'Too long' })), { message: 'Too long', refused: true });
});

test('gives up when the judge never finishes', async () => {
  const pending = Array.from({ length: 60 }, () => reply({ state: 'PENDING' }));
  await assert.rejects(fakeLeetCode(reply({ submission_id: 1 }), ...pending).api.judge('submit', question, 'cpp', 'code'), /逾時/);
});

// ---------- Past submissions ----------
const page = (submissions, hasNext = false, isSignedIn = true) => reply({ data: { userStatus: { isSignedIn }, list: { lastKey: 'key', hasNext, submissions } } });

test('past submissions are asked for 20 at a time', async () => {
  const { api, requests } = fakeLeetCode(page([{ id: 7 }], true), page([{ id: '6' }]));
  const first = await api.listSubmissions('two-sum', undefined);
  assert.equal(first.submissions[0].id, '7');
  const second = await api.listSubmissions('two-sum', first.next);
  assert.equal(second.next, null);
  assert.deepEqual(requests.map((r) => r.body.variables), [
    { slug: 'two-sum', offset: 0, limit: 20, lastKey: null },
    { slug: 'two-sum', offset: 20, limit: 20, lastKey: 'key' },
  ]);
});

test('signed out is an error, not an empty history', async () => {
  await assert.rejects(fakeLeetCode(page(null, null, false)).api.listSubmissions('two-sum'), /登入/);
  assert.equal((await fakeLeetCode(page(null, null)).api.listSubmissions('two-sum')).submissions.length, 0);
});

test('past submissions use the queries of each site', async () => {
  for (const [site, list, detail] of [
    ['leetcode.com', 'list: questionSubmissionList(', 'submissionDetails(submissionIdV2: $id)'],
    ['leetcode.cn', 'list: submissionList(', 'submissionDetail(submissionId: $id)'],
  ]) {
    const { api, requests } = fakeLeetCode.on(site, page([]), reply({ data: { detail: { code: 'x = 1' } } }));
    await api.listSubmissions('two-sum');
    assert.equal(await api.getSubmissionCode('7'), 'x = 1');
    assert.ok(requests[0].body.query.includes(list) && requests[1].body.query.includes(detail), site);
    assert.deepEqual(requests[1].body.variables, { id: '7' });
  }
  await assert.rejects(fakeLeetCode(reply({ data: { detail: null } })).api.getSubmissionCode('7'));
  await assert.rejects(fakeLeetCode(reply({ errors: [{ message: 'No access' }] })).api.getSubmissionCode('7'), /No access/);
});

test('the id of a submission is known before it is judged', async () => {
  const { api, requests } = fakeLeetCode(reply({ submission_id: 42 }), reply({ state: 'SUCCESS' }));
  const started = [];
  await api.judge('submit', question, 'cpp', 'code', '', (id) => started.push(id, requests.length));
  assert.deepEqual(started, ['42', 1]);
});
