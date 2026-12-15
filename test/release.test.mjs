import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { releaseNotes } from '../scripts/release-notes.mjs';
import { root } from './load.mjs';

const read = (file) => readFileSync(new URL(file, root), 'utf8');
const same = (version) => ({ 'manifest.json': version, 'package.json': version });
const changelog = '# Changelog\n\n## Unreleased\n\n- Later\n\n## 0.4.10 (2026-12-20)\n\n- Ten\n\n## 0.4.1 (2026-12-16)\n\n- One\n- Two\n\n## 0.3.0\n';

test('the notes are the section of that version only', () => {
  assert.match(releaseNotes('v0.4.1', same('0.4.1'), changelog), /^- One\n- Two\n\n安裝：[^\n]+\n$/);
  assert.match(releaseNotes('v0.4.10', same('0.4.10'), changelog), /^- Ten\n\n安裝/);
});

test('a missing or empty changelog section stops the release', () => {
  assert.throws(() => releaseNotes('v0.5.0', same('0.5.0'), changelog), /CHANGELOG\.md has no changes under "## 0\.5\.0"/);
  assert.throws(() => releaseNotes('v0.3.0', same('0.3.0'), changelog), /CHANGELOG\.md/);
});

test('a tag that differs from either version file stops the release and names the file', () => {
  assert.throws(() => releaseNotes('v0.4.1', { ...same('0.4.1'), 'manifest.json': '0.4.0' }, changelog), /manifest\.json is 0\.4\.0/);
  assert.throws(() => releaseNotes('v0.4.1', { ...same('0.4.1'), 'package.json': '0.4.2' }, changelog), /package\.json is 0\.4\.2/);
});

test('only v{major}.{minor}.{fix} is a release tag', () => {
  for (const tag of [undefined, '0.4.1', 'v0.4', 'v0.4.1-beta', 'v0.4.1.2', 'v0.04.1', 'v0.4.1\n']) {
    assert.throws(() => releaseNotes(tag, same('0.4.1'), changelog), /not a release tag/, String(tag));
  }
});

test('the command works on this repository, and fails for a wrong tag', () => {
  const run = (tag) => spawnSync(process.execPath, [fileURLToPath(new URL('scripts/release-notes.mjs', root)), tag], { encoding: 'utf8' });
  const ok = run(`v${JSON.parse(read('manifest.json')).version}`);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /^- /);
  const wrong = run('v99.0.0');
  assert.equal(wrong.status, 1);
  assert.equal(wrong.stdout, '');
  assert.match(wrong.stderr, /manifest\.json/);
});

test('the workflow publishes only after the checks, tests and package succeed', () => {
  const workflow = read('.github/workflows/release.yml');
  const [build, publish] = workflow.split(/^  publish:$/m);
  const steps = ['release-notes.mjs', 'npm ci', 'npm test', 'npm run package', 'upload-artifact'].map((s) => build.indexOf(s));
  assert.ok(!steps.includes(-1));
  assert.deepEqual(steps, steps.toSorted((a, b) => a - b));
  assert.match(publish, /needs: build/);
  assert.match(publish, /gh release create/);
  assert.doesNotMatch(build, /contents: write|gh release/);
  assert.doesNotMatch(workflow, /continue-on-error|if: *always/);
});
