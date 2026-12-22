import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const question = { titleSlug: 'two-sum', questionId: '1', exampleTestcases: '[1]\n2' };
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

// replies: what the fake LeetCode answers, in order. One more request than that fails the test.
function fakeLeetCode(...replies) {
  const requests = [];
  const { LCOApi: api } = load('src/api.js', {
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
}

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

test('the code of a past submission', async () => {
  const { api, requests } = fakeLeetCode(reply({ data: { detail: { code: 'x = 1' } } }));
  assert.equal(await api.getSubmissionCode('7'), 'x = 1');
  assert.deepEqual(requests[0].body.variables, { id: '7' });
  await assert.rejects(fakeLeetCode(reply({ data: { detail: null } })).api.getSubmissionCode('7'));
  await assert.rejects(fakeLeetCode(reply({ errors: [{ message: 'No access' }] })).api.getSubmissionCode('7'), /No access/);
});

test('the id of a submission is known before it is judged', async () => {
  const { api, requests } = fakeLeetCode(reply({ submission_id: 42 }), reply({ state: 'SUCCESS' }));
  const started = [];
  await api.judge('submit', question, 'cpp', 'code', '', (id) => started.push(id, requests.length));
  assert.deepEqual(started, ['42', 1]);
});

// ---------- Problems ----------
test('a problem, the daily challenge and the tags are read from the answers of LeetCode', async () => {
  const { api } = fakeLeetCode(
    reply({ data: { question: { title: 'Two Sum', content: '<p>Text</p>' } } }),
    reply({ data: { activeDailyCodingChallengeQuestion: { date: '2026-12-16', question: { titleSlug: 'two-sum' } } } }),
    reply({ data: { list: { total: 1, questions: [{ titleSlug: 'two-sum', topicTags: [{ name: 'Array', slug: 'array' }] }] } } }),
  );
  const plain = (value) => JSON.parse(JSON.stringify(value)); // from another realm
  assert.deepEqual(plain(await api.getQuestion('two-sum')), { title: 'Two Sum', content: '<p>Text</p>' });
  assert.deepEqual(plain(await api.getDaily()), { date: '2026-12-16', slug: 'two-sum' });
  assert.deepEqual(plain(await api.listTags()), { bySlug: { 'two-sum': ['array'] }, names: { array: 'Array' } });
  await assert.rejects(fakeLeetCode(reply({ data: { question: null } })).api.getQuestion('x'));
});

test('the daily challenges of a month', async () => {
  const challenge = (date, userStatus) => ({ date, userStatus, question: { title: 'Two Sum', titleSlug: 'two-sum', difficulty: 'Easy' } });
  const today = { date: '2026-12-16' };
  const { api, requests } = fakeLeetCode(
    reply({ data: { today, month: { challenges: [challenge('2026-12-01', 'Finish'), challenge('2026-12-02', 'NotStart')] } } }),
    reply({ data: { today, month: null } }), // before the first challenge
  );
  const december = await api.getMonth(2026, 12);
  assert.deepEqual(requests[0].body.variables, { year: 2026, month: 12 });
  assert.equal(december.today, '2026-12-16');
  assert.deepEqual(december.days.map((d) => `${d.date} ${d.slug} ${d.difficulty} ${d.finished}`), ['2026-12-01 two-sum Easy true', '2026-12-02 two-sum Easy false']);
  assert.equal((await api.getMonth(2020, 1)).days.length, 0);
  await assert.rejects(fakeLeetCode(reply({ errors: [{ message: 'Down' }] })).api.getMonth(2026, 12), /Down/);
});

test('the lists the user created and saved, each once', async () => {
  const favorites = (...slugs) => ({ favorites: slugs.map((slug) => ({ slug, name: slug.toUpperCase() })) });
  const { api } = fakeLeetCode(
    reply({ data: { created: favorites('a', 'b'), saved: favorites('b', 'c') } }),
    reply({ data: { created: favorites(), saved: favorites() } }), // also the answer when signed out
    reply({ errors: [{ message: 'Down' }], data: null }),
  );
  assert.deepEqual(Array.from(await api.getLists(), (l) => `${l.slug} ${l.name}`), ['a A', 'b B', 'c C']);
  assert.equal((await api.getLists()).length, 0);
  await assert.rejects(api.getLists(), /Down/);
});

test('all problems of a list, whether LeetCode sends them at once or in pages', async () => {
  const page = (from, to, hasMore) => reply({ data: { list: { hasMore, questions: Array.from({ length: to - from }, (_, i) => ({ titleSlug: `p${from + i}` })) } } });
  const atOnce = fakeLeetCode(page(0, 150, false));
  assert.equal((await atOnce.api.getListProblems('x')).length, 150);
  const paged = fakeLeetCode(page(0, 100, true), page(100, 150, false));
  assert.equal((await paged.api.getListProblems('x')).length, 150);
  assert.deepEqual(paged.requests.map((r) => r.body.variables), [{ slug: 'x', skip: 0, limit: 100 }, { slug: 'x', skip: 100, limit: 100 }]);
  const stuck = fakeLeetCode(page(0, 3, true), page(0, 3, true)); // the same page again: stop
  assert.equal((await stuck.api.getListProblems('x')).length, 3);
});

test('the study plans in progress, over several pages', async () => {
  const page = (hasMore, ...slugs) => reply({ data: { progress: { hasMore, planUserProgresses: slugs.map((slug) => ({ plan: { slug, name: slug.toUpperCase() } })) } } });
  const { api, requests } = fakeLeetCode(
    page(true, 'a', 'b'),
    page(false, 'c'),
    reply({ data: { progress: null } }), // signed out
    reply({ errors: [{ message: 'Down' }], data: null }),
  );
  assert.deepEqual(Array.from(await api.getPlans(), (p) => `${p.slug} ${p.name}`), ['a A', 'b B', 'c C']);
  assert.deepEqual(requests.map((r) => r.body.variables.offset), [0, 2]);
  assert.match(requests[0].body.query, /progressType: ON_GOING\b/, 'not the finished ones');
  assert.equal((await api.getPlans()).length, 0);
  await assert.rejects(api.getPlans(), /Down/);
  const stuck = fakeLeetCode(page(true, 'a'), page(true, 'a')); // the same page again: stop
  assert.equal((await stuck.api.getPlans()).length, 1);
});

test('the problems of a study plan in its order, or that it needs Premium', async () => {
  const plan = (premiumOnly, ...groups) => reply({ data: { plan: { premiumOnly, planSubGroups: groups.map((slugs) => ({ questions: slugs.map((titleSlug) => ({ titleSlug })) })) } } });
  const { api } = fakeLeetCode(plan(false, ['c', 'a'], ['b', 'a']), plan(true), plan(true, ['a']), reply({ data: { plan: null } }));
  const free = await api.getPlanProblems('x');
  assert.deepEqual([...free.slugs], ['c', 'a', 'b']);
  assert.equal(free.locked, false);
  assert.equal((await api.getPlanProblems('x')).locked, true);
  assert.equal((await api.getPlanProblems('x')).locked, false, 'a subscriber gets the problems');
  await assert.rejects(api.getPlanProblems('x'));
});
