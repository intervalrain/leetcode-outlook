import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { brokenRules, check, issueNumbers } from '../scripts/check-pr.mjs';
import { root } from './load.mjs';

const read = (file) => readFileSync(new URL(file, root), 'utf8');
const template = read('.github/pull_request_template.md');
const body = template.replace('Closes #', 'Closes #12').replace('## Tests', 'A new input.\n\n## Tests').replace('| AC1 | |', '| AC1 | `test/a.test.mjs` |');
const good = { branch: 'feat/12-custom-test-cases', body, issues: [12], template, files: [{ filename: 'test/a.test.mjs', status: 'added' }] };
const names = (change) => brokenRules({ ...good, ...change }).map((rule) => rule.match(/^\*\*(.+?)\.\*\*/)[1]);

test('a pull request that follows every rule passes', () => {
  assert.deepEqual(names({}), []);
  assert.deepEqual(names({ body: body.replace(/\n/g, '\r\n') }), []); // GitHub's web editor sends CRLF
});

test('branch names', () => {
  for (const [branch, issue] of [['fix/34-timer-reset', 34], ['docs/6-readme', 6], ['feat/1-a-2', 1]]) assert.deepEqual(names({ branch, issues: [issue] }), [], branch);
  for (const branch of ['main', 'feat/floating-switch', 'feat/12', 'feat/12-', 'Feat/12-a', 'feat/12-a_b', 'x/12-a', 'feat/12-a/b', 'feat/12-a\n']) {
    assert.deepEqual(names({ branch }), ['Branch name'], branch);
  }
});

test('linked issues are read from the visible description', () => {
  assert.deepEqual(issueNumbers('Closes #1, fixes #2\nResolved: #3 and closes #1'), [1, 2, 3]);
  assert.deepEqual(issueNumbers('See #1. <!-- Closes #2 --> Closes # 3. Closes other/repo#4. Encloses #5'), []);
  assert.deepEqual(issueNumbers(null), []);
  assert.deepEqual(names({ issues: [] }), ['Linked issue']);
  assert.deepEqual(names({ issues: [13] }), ['Linked issue'], 'the branch is named after issue 12');
  assert.deepEqual(names({ issues: [13, 12] }), []);
});

test('the template must be filled in', () => {
  const message = (text) => brokenRules({ ...good, body: text }).join();
  assert.match(message(template), /"## What changed", "## Tests"/);
  assert.match(message(null), /"## What changed", "## Tests"/);
  assert.match(message(body.replace('A new input.', '<!-- later -->')), /: "## What changed"\./);
  assert.match(message(body.replace('## Tests', '## Other')), /: "## Tests"\./);
  const row = '| AC1 | `test/a.test.mjs` |';
  for (const table of ['', '| AC1 | |\n| AC2 | |', '| AC1 | |\n| | |', '| AC1 | - |']) assert.match(message(body.replace(row, table)), /: "## Tests"\./, table);
  assert.equal(message(body.replace(/\| Acceptance[\s\S]*/, 'Documentation only')), '');
});

test('a test file must be added or changed', () => {
  assert.deepEqual(names({ files: [{ filename: 'src/ui.js', status: 'modified' }] }), ['Tests']);
  assert.deepEqual(names({ files: [{ filename: 'test/a.test.mjs', status: 'removed' }] }), ['Tests']);
  assert.deepEqual(names({ files: [{ filename: 'src/test/a.test.mjs', status: 'added' }] }), ['Tests']);
});

test('a change to documentation alone needs no test', () => {
  const files = (...list) => names({ files: list.map((filename) => ({ filename, status: 'modified' })) });
  assert.deepEqual(files('README.md', 'docs/inbox.png', 'LICENSE', '.github/pull_request_template.md'), []);
  assert.deepEqual(files('README.md', 'src/ui.js'), ['Tests']);
  assert.deepEqual(files('src/vendor/LICENSES.txt'), ['Tests']);
  assert.deepEqual(files('.github/workflows/test.yml'), ['Tests']);
  assert.deepEqual(files(), ['Tests']);
  assert.deepEqual(names({ files: [{ filename: 'docs/ui.js', previous_filename: 'src/ui.js', status: 'renamed' }] }), ['Tests']);
});

test('a change to the version alone needs no test', () => {
  const bump = '@@ -2,3 +2,3 @@\n   "name": "x",\n-  "version": "0.4.1",\n+  "version": "0.5.0",\n   "license": "MIT"';
  const files = (...list) => names({ files: list.map(([filename, patch]) => ({ filename, patch, status: 'modified' })) });
  assert.deepEqual(files(['CHANGELOG.md'], ['manifest.json', bump], ['package.json', bump], ['package-lock.json', bump]), []);
  assert.deepEqual(files(['manifest.json', `${bump}\n+  "permissions": ["tabs"]`]), ['Tests']);
  assert.deepEqual(files(['src/a.json', bump]), ['Tests']);
  assert.deepEqual(files(['manifest.json', undefined]), ['Tests'], 'GitHub leaves out the patch of large changes');
});

// A fake GitHub that remembers the reviews. Issue 12 exists, 19 is a pull request, others do not exist.
function fakeGitHub(pull) {
  const reviews = [];
  const other = { id: 1, user: { login: 'qa' }, state: 'CHANGES_REQUESTED', body: 'Please fix' };
  reviews.push(other);
  const github = async (method, path, data) => {
    const [url] = path.split('?');
    if (method === 'GET' && url === '/pulls/7') return { head: { ref: pull.branch, sha: 'abc' }, body: pull.body };
    if (method === 'GET' && url === '/pulls/7/files') {
      const page = Number(path.match(/&page=(\d+)/)[1]);
      return pull.files.slice((page - 1) * 100, page * 100);
    }
    if (method === 'GET' && url === '/pulls/7/reviews') return structuredClone(reviews);
    if (method === 'GET' && url === '/issues/12') return {};
    if (method === 'GET' && url === '/issues/19') return { pull_request: {} };
    if (method === 'GET' && url.startsWith('/issues/')) throw Object.assign(new Error('Not found'), { status: 404 });
    if (method === 'POST' && url === '/pulls/7/reviews') {
      assert.equal(data.event, 'REQUEST_CHANGES');
      return reviews.push({ id: reviews.length + 1, user: { login: 'github-actions[bot]' }, state: 'CHANGES_REQUESTED', body: data.body });
    }
    const id = method === 'PUT' && url.match(/^\/pulls\/7\/reviews\/(\d+)\/dismissals$/)?.[1];
    assert.ok(id, `unexpected ${method} ${path}`);
    reviews.find((r) => r.id === Number(id)).state = 'DISMISSED';
  };
  const active = () => reviews.filter((r) => r !== other && r.state === 'CHANGES_REQUESTED');
  return { github, reviews, other, active };
}

test('the bot requests changes once, updates the request, and withdraws it when all rules are met', async () => {
  const pull = { branch: good.branch, body: 'Hi', files: [{ filename: 'src/ui.js', status: 'modified' }] };
  const { github, reviews, other, active } = fakeGitHub(pull);

  assert.equal((await check(github, 7, template)).length, 3);
  assert.match(active()[0].body, /Linked issue[\s\S]*Template[\s\S]*Tests/);
  await check(github, 7, template);
  assert.equal(reviews.length, 2, 'the same result is not posted twice');

  pull.body = body;
  assert.equal((await check(github, 7, template)).length, 1);
  assert.equal(active().length, 1);
  assert.doesNotMatch(active()[0].body, /Linked issue/);

  pull.files.push(...Array(120).fill({ filename: 'docs/a.md', status: 'added' }), good.files[0]); // on the second page
  assert.deepEqual(await check(github, 7, template), []);
  assert.equal(active().length, 0);
  assert.equal(other.state, 'CHANGES_REQUESTED', 'the request of a person is left alone');
});

test('the linked number must be an issue, not a pull request or a missing one', async () => {
  for (const number of [19, 404]) {
    const { github } = fakeGitHub({ ...good, body: body.replace('#12', `#${number}`) });
    assert.match((await check(github, 7, template)).join(), /Linked issue/);
  }
});

test('text from the pull request is never repeated by the bot', async () => {
  const { github, active } = fakeGitHub({ ...good, branch: 'x/@everyone', body: '@everyone' });
  await check(github, 7, template);
  assert.doesNotMatch(active()[0].body, /everyone/);
});

test('the command fails when a rule is broken, and succeeds when none is', async () => {
  for (const [text, code] of [['Hi', 1], [body, 0]]) {
    const { github } = fakeGitHub({ ...good, body: text });
    const server = createServer(async (req, res) => {
      let data = '';
      for await (const chunk of req) data += chunk;
      try {
        res.end(JSON.stringify((await github(req.method, req.url.replace('/repos/o/r', ''), data && JSON.parse(data))) ?? {}));
      } catch (err) {
        res.writeHead(err.status ?? 500).end();
      }
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const env = { ...process.env, GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 'x', PR_NUMBER: '7' };
    const child = spawn(process.execPath, [fileURLToPath(new URL('scripts/check-pr.mjs', root))], { env, stdio: 'ignore' });
    const [exitCode] = await once(child, 'exit');
    server.close(); // before the assertion: an open server would keep a failing test running
    assert.equal(exitCode, code);
  }
});

test('the bot runs again after every push and every edit', () => {
  const workflow = read('.github/workflows/rules.yml');
  assert.match(workflow, /^on:\n  pull_request_target:\n    types: \[(.+)\]$/m);
  const types = workflow.match(/types: \[(.+)\]/)[1].split(', ');
  for (const type of ['opened', 'edited', 'synchronize', 'reopened']) assert.ok(types.includes(type), type);
  assert.match(workflow, /pull-requests: write/);
});

test('the bot never checks out the pull request', () => {
  const workflow = read('.github/workflows/rules.yml').replace(/^\s*#.*$/gm, '');
  assert.match(workflow, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/);
  assert.doesNotMatch(workflow, /head\.|head_ref|refs\/pull|npm (ci|install)/);
  for (const line of workflow.split('\n').filter((l) => /run:/.test(l))) assert.doesNotMatch(line, /\$\{\{/);
});

test('main accepts only squash merges of pull requests that pass both checks', () => {
  const { rules, bypass_actors, enforcement } = JSON.parse(read('.github/rulesets/main.json'));
  const rule = (type) => rules.find((r) => r.type === type);
  assert.equal(enforcement, 'active');
  assert.deepEqual(bypass_actors, []);
  assert.ok(rule('deletion') && rule('non_fast_forward'));
  assert.deepEqual(rule('pull_request').parameters.allowed_merge_methods, ['squash']);
  assert.equal(rule('pull_request').parameters.required_review_thread_resolution, true);
  const checks = rule('required_status_checks').parameters.required_status_checks.map((c) => c.context);
  assert.deepEqual(checks, ['test', 'rules']);
  // The names must be those of real jobs, or every pull request would wait for ever.
  for (const name of checks) assert.match(read(`.github/workflows/${name}.yml`), new RegExp(`^jobs:\\n  ${name}:$`, 'm'));
});
