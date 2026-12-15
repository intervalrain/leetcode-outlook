import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { root } from './load.mjs';

const read = (file) => readFileSync(new URL(file, root), 'utf8');
const manifest = JSON.parse(read('manifest.json'));

test('src/vendor/editor.bundle.js matches editor/editor.js', async () => {
  const committed = read('src/vendor/editor.bundle.js');
  // Same options as "npm run build"; the check below fails if that script changes.
  const flags = JSON.parse(read('package.json')).scripts.build.split('&&')[0];
  assert.match(flags, /--bundle --minify --format=iife --legal-comments=none /, 'update the options in this test too');
  const { outputFiles } = await build({
    absWorkingDir: fileURLToPath(root), entryPoints: ['editor/editor.js'],
    bundle: true, minify: true, format: 'iife', legalComments: 'none', write: false, logLevel: 'silent',
  });
  // Not assert.equal: its diff would print the whole bundle.
  assert.ok(outputFiles[0].text === committed, 'src/vendor/editor.bundle.js is outdated: run "npm ci && npm run build" and commit the result');
});

test('every file named in manifest.json exists', () => {
  const files = [
    ...Object.values(manifest.icons), manifest.action.default_popup,
    ...manifest.content_scripts.flatMap((s) => [...(s.js ?? []), ...(s.css ?? [])]),
  ];
  assert.deepEqual(files.filter((f) => !existsSync(new URL(f, root))), []);
});

test('manifest.json and package.json have the same version', () => {
  assert.equal(JSON.parse(read('package.json')).version, manifest.version);
});

test('the extension runs on leetcode.com only', () => {
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.equal(manifest.host_permissions, undefined);
  for (const { matches } of manifest.content_scripts) {
    assert.deepEqual(matches, ['https://leetcode.com/problemset*', 'https://leetcode.com/problems/*']);
  }
});

test('only the changelog still names the Chinese site', () => {
  const site = ['leetcode', 'cn'].join('.');
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter((f) => f && existsSync(new URL(f, root)));
  assert.deepEqual(files.filter((f) => read(f).includes(site)), ['CHANGELOG.md']);
  for (const file of ['README.md', 'README.zh-TW.md', 'PRIVACY.md']) assert.match(read(file), /leetcode\.com/, file);
});
