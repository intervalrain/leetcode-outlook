// Prints the release notes of a version tag, or fails with a reason if it must not be released.
// Usage: node scripts/release-notes.mjs v0.4.1
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const INSTALL = '安裝：下載 zip 並解壓縮，在 `chrome://extensions` 開啟開發人員模式，「載入未封裝項目」選該資料夾。';

// versions: { file name: version in that file }
export function releaseNotes(tag, versions, changelog) {
  const version = tag?.match(/^v((?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2})$/)?.[1];
  if (!version) throw new Error(`"${tag}" is not a release tag: use v{major}.{minor}.{fix}, such as v0.4.1`);
  for (const [file, found] of Object.entries(versions)) {
    if (found !== version) throw new Error(`The tag is ${tag}, but the version in ${file} is ${found}`);
  }
  const section = changelog.split(/^## /m).slice(1).find((s) => s.split(/\s/, 1)[0] === version);
  const changes = section?.slice(section.indexOf('\n') + 1).trim();
  if (!changes) throw new Error(`CHANGELOG.md has no changes under "## ${version}"`);
  return `${changes}\n\n${INSTALL}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const versions = Object.fromEntries(['manifest.json', 'package.json'].map((file) => [file, JSON.parse(read(file)).version]));
  try {
    process.stdout.write(releaseNotes(process.argv[2], versions, read('CHANGELOG.md')));
  } catch (err) {
    console.error(`${process.env.GITHUB_ACTIONS ? '::error::' : ''}${err.message}`);
    process.exitCode = 1;
  }
}
