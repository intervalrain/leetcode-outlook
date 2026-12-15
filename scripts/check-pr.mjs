// Checks a pull request against the contribution rules. If it breaks any, the bot requests changes
// and this script fails, which blocks merging; once all are met, the bot withdraws its request.
// Runs with write access: treat everything that comes from the pull request as untrusted data.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BRANCH = /^(?:build|chore|ci|docs|feat|fix|perf|refactor|test)\/(\d+)-[a-z0-9]+(-[a-z0-9]+)*$/;
const CLOSES = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)\b/gi;
const TEST_FILE = /^test\/.+\.test\.mjs$/;
const DOC_FILE = /\.md$|^LICENSE$|^docs\//;
const VERSION_FILE = /^(?:manifest|package|package-lock)\.json$/;
const BOT = 'github-actions[bot]';
const MARKER = '<!-- contribution-rules -->'; // tells this bot's reviews from other workflows' ones

const visible = (markdown) => (markdown ?? '').replace(/<!--[\s\S]*?(?:-->|$)/g, '');
export const issueNumbers = (body) => [...new Set([...visible(body).matchAll(CLOSES)].map((m) => Number(m[1])))];

// { heading: lines }, without the space around them.
function sections(markdown) {
  const [, ...parts] = `\n${visible(markdown).replace(/\r/g, '')}`.split(/\n## +/);
  return new Map(
    parts.map((part) => {
      const [heading, ...content] = part.split('\n');
      return [heading.trim(), content.map((line) => line.trim())];
    }),
  );
}

// Text, or a table row with at least two filled cells, that is not simply copied from the template.
function isFilled(lines, templateLines) {
  const hasText = (text) => /[\p{L}\p{N}]/u.test(text);
  return (lines ?? []).some(
    (line) => !templateLines.includes(line) && (line.startsWith('|') ? line.split('|').filter(hasText).length > 1 : hasText(line)),
  );
}

// A release only changes the version: "version": "0.4.1" is the only kind of line in its patch.
function isVersionBump({ filename, patch }) {
  const changed = patch?.split('\n').filter((line) => /^[+-]/.test(line));
  return VERSION_FILE.test(filename) && changed?.length > 0 && changed.every((line) => /^[+-]\s*"version": "\d+\.\d+\.\d+",?$/.test(line));
}

// files: [{ filename, status, patch?, previous_filename? }]. issues: the numbers in the description that are real issues.
export function brokenRules({ branch, body, files, issues, template }) {
  const broken = [];
  const branchIssue = branch.match(BRANCH)?.[1];
  if (!branchIssue) {
    broken.push(
      '**Branch name.** Name the branch `<type>/<issue number>-<short description>` in lower case, such as `feat/12-custom-test-cases`. ' +
        'Types: build, chore, ci, docs, feat, fix, perf, refactor, test. A pull request cannot change its branch, so open a new one from the renamed branch.',
    );
  }
  if (!issues.length) {
    broken.push('**Linked issue.** Add a line such as `Closes #12` to the description, with the number of an existing issue in this repository.');
  } else if (branchIssue && !issues.includes(Number(branchIssue))) {
    broken.push(`**Linked issue.** The branch is named after issue ${Number(branchIssue)}, but the description closes a different one. Make them the same.`);
  }
  const written = sections(body);
  const missing = [...sections(template)].filter(([heading, lines]) => !isFilled(written.get(heading), lines)).map(([heading]) => heading);
  if (missing.length) {
    broken.push(`**Template.** Fill in these sections of the description: ${missing.map((h) => `"## ${h}"`).join(', ')}. Copy them from \`.github/pull_request_template.md\` if they are gone.`);
  }
  // A renamed file counts under both names, so code moved to docs/ is still a code change.
  const isDoc = (f) => [f.filename, f.previous_filename ?? f.filename].every((name) => DOC_FILE.test(name));
  const needsTest = !files.length || !files.every((f) => isDoc(f) || isVersionBump(f));
  if (needsTest && !files.some((f) => TEST_FILE.test(f.filename) && f.status !== 'removed')) {
    broken.push('**Tests.** Add or update a test in `test/*.test.mjs` that covers this change. Only pull requests that change nothing but documentation or the version number need no test.');
  }
  return broken;
}

const reviewBody = (broken) => `${MARKER}
This pull request breaks ${broken.length === 1 ? 'a contribution rule' : `${broken.length} contribution rules`}:

${broken.map((rule) => `- ${rule}`).join('\n')}

The check runs again after every push and every edit of the description. This request is withdrawn once all rules are met.`;

// github(method, path, body) calls the API of this repository. Returns the broken rules.
export async function check(github, number, template) {
  const all = async (path) => {
    const items = [];
    for (let page = 1; ; page++) {
      const batch = await github('GET', `${path}?per_page=100&page=${page}`);
      items.push(...batch);
      if (batch.length < 100) return items;
    }
  };
  const isIssue = async (n) => {
    try {
      return !(await github('GET', `/issues/${n}`)).pull_request;
    } catch (err) {
      if (err.status === 404 || err.status === 410) return false;
      throw err;
    }
  };

  const pull = await github('GET', `/pulls/${number}`);
  const issues = [];
  for (const n of issueNumbers(pull.body).slice(0, 10)) if (await isIssue(n)) issues.push(n);
  const files = await all(`/pulls/${number}/files`);
  const broken = brokenRules({ branch: pull.head.ref, body: pull.body, files, issues, template });

  const requests = (await all(`/pulls/${number}/reviews`)).filter(
    (r) => r.user?.login === BOT && r.state === 'CHANGES_REQUESTED' && r.body.startsWith(MARKER),
  );
  const body = broken.length ? reviewBody(broken) : null;
  const current = requests.find((r) => r.body === body);
  // Post the new request before withdrawing the old one, so there is never a moment without any.
  if (body && !current) await github('POST', `/pulls/${number}/reviews`, { event: 'REQUEST_CHANGES', body, commit_id: pull.head.sha });
  const message = body ? 'Replaced by a newer check.' : 'All contribution rules are met.';
  for (const r of requests) {
    if (r !== current) await github('PUT', `/pulls/${number}/reviews/${r.id}/dismissals`, { event: 'DISMISS', message });
  }
  return broken;
}

async function main() {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL = 'https://api.github.com', PR_NUMBER } = process.env;
  const github = async (method, path, body) => {
    const res = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, {
      method,
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${GITHUB_TOKEN}`, 'x-github-api-version': '2022-11-28' },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw Object.assign(new Error(`${method} ${path}: HTTP ${res.status} ${await res.text()}`), { status: res.status });
    return res.json();
  };
  const template = readFileSync(new URL('../.github/pull_request_template.md', import.meta.url), 'utf8');
  const broken = await check(github, Number(PR_NUMBER), template);
  console.log(broken.length ? broken.map((rule) => `- ${rule}`).join('\n') : 'All contribution rules are met.');
  if (broken.length) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
