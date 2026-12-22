# LeetCode Outlook

English | [繁體中文](README.zh-TW.md)

[![Test](https://github.com/intervalrain/leetcode-outlook/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/intervalrain/leetcode-outlook/actions/workflows/test.yml)
[![Latest release](https://img.shields.io/github/v/release/intervalrain/leetcode-outlook)](https://github.com/intervalrain/leetcode-outlook/releases/latest)
[![License](https://img.shields.io/github/license/intervalrain/leetcode-outlook)](LICENSE)

A Chrome and Edge extension that disguises LeetCode as an Outlook inbox: the problems are your mail, and writing code is replying.

**[Download the latest release](https://github.com/intervalrain/leetcode-outlook/releases/latest)**, then load it as described in [Install](#install).

![The inbox](docs/en/inbox.png)

Hints are attachments, and the judge's reply includes your solve time:

![A judge result and a hint](docs/en/accepted.png)

Dark theme and Vim mode:

![Dark theme with Vim mode](docs/en/dark-vim.png)

## Features

| LeetCode | In the Outlook interface |
| --- | --- |
| Problem list | Inbox (unsolved = unread, in bold blue) |
| Solved / attempted | Sent Items / Drafts |
| Easy / Medium / Hard | Folders under "Categories" |
| Topic tags | Folders under "Tags", those with the most problems first. The first 12 are shown, and "More" shows the rest. |
| Your lists | Folders under "My Lists", for the lists you created or saved, with the number of unsolved problems. They are read-only here: "Manage on LeetCode" opens LeetCode's own page, and changes appear after a reload |
| Study plans | Folders under "Study Plans", for the plans you have in progress, with the number of unsolved problems. Problems are in the order of the plan unless you choose another. Join or leave plans on LeetCode: "Browse on LeetCode" opens its page |
| Daily Challenge | A "Daily Challenge" folder and ribbon button. The problem has a red flag in the list |
| Past daily challenges | "Calendar" in the left rail: one page per month. Icons and text show which challenges are completed, missed, solved on another day, or today's. Choose one to open it in the mail view |
| Problem statement | The body of the mail, without its topics, which may give away the solution: "…" at the right of the title shows them |
| Hints | Attachments named "Hint 1.txt" and so on. They are closed at first, so nothing is spoiled |
| Writing code | An inline reply: a CodeMirror 6 editor with the colors and shortcuts of VS Code. Drafts are saved in localStorage |
| Filter / sort | The filter button at the top right of the list: status, difficulty (several), tags (several, all must match) and hiding Premium. Sort by number, difficulty, acceptance rate (both ways) or title. Your choice is remembered |
| Dark / light | The sun or moon button at the top right switches at once, without a reload |
| Solve timer | The stopwatch at the right of the tabs. It starts when you open a problem, and each problem has its own time. You can pause or reset it. It stops on Accepted, and the judge's reply shows your time |
| Original look | A floating button, like AssistiveTouch on an iPhone, switches between Outlook and the original LeetCode. Drag it anywhere: it snaps to the left or right edge and stays there |
| Custom test cases | The "Test cases.txt" attachment between the subject and the editor. It starts with the problem's examples. Edit them freely and "Run" uses them; the attachment is then marked "Edited". They are remembered per problem, and "Restore examples" brings the originals back. When a submission fails, "Add to test cases" in the judge's reply adds the failing case |
| Past submissions | "Show earlier messages" above the editor. It loads only when opened, and lists your submissions from old to new. Open one to see its code, or to load that code into the editor and continue from it. It loads 20 at a time, and older ones on request |
| Reviews | "To Do" in the left rail. Check the box after the title of a solved problem, or choose "Add to To Do" in an Accepted reply, and it comes back for review after 1, 3, 7, 14 and 30 days. The button shows how many are due today. Opening one from there starts again from the default code with a new solve time, and your earlier draft is kept. Accepted on a due problem schedules the next review. You can also postpone it a day, or uncheck the box to remove it |
| Run / Submit | "Run" / "Send". The result arrives as a reply in the thread |

## Install

1. Download the zip from [Releases](https://github.com/intervalrain/leetcode-outlook/releases/latest) and extract it to a folder you will keep (or clone this repository).
2. Open `chrome://extensions` (`edge://extensions` in Edge) and turn on "Developer mode".
3. Choose "Load unpacked" and select that folder.
4. Sign in to leetcode.com, the only supported site, and open `/problemset/` or any `/problems/<slug>/`.

There is nothing to build: the editor is already bundled in `src/vendor/editor.bundle.js`.
Only after changing `editor/editor.js` do you need to bundle it again: `npm ci && npm run build` (esbuild, some tens of milliseconds).

## Shortcuts

Interface:

- `Ctrl/⌘ + Enter`: Send (submit). `Ctrl/⌘ + '`: Run (on the content of "Test cases")
- Mail list: reach it with `Tab`, move with `↑` `↓` `Home` `End`, and open a problem with `Enter`
- Vim mode: `Esc` belongs to Vim, and the boss key becomes `:q` (press `Esc` to come back)
- `Esc`, one step at a time: closes the filter menu, or the search or suggestions of the editor → leaves the editor → switches the boss key, an empty inbox

Editor (the same as VS Code):

| Action | Shortcut |
| --- | --- |
| Multiple cursors: select the next match / all matches | `Ctrl+D` / `Ctrl+Shift+L` |
| Multiple cursors: add above / below | `Ctrl+Alt+↑` / `Ctrl+Alt+↓` |
| Multiple cursors: mouse / column selection | `Alt+Click` / `Shift+Alt+Drag` |
| Move line / copy line | `Alt+↑↓` / `Shift+Alt+↑↓` |
| Delete line / select line | `Ctrl+Shift+K` / `Ctrl+L` |
| Toggle comment | `Ctrl+/` |
| Indent / outdent | `Tab`, `Ctrl+]` / `Shift+Tab`, `Ctrl+[` |
| Fold / unfold | `Ctrl+Shift+[` / `Ctrl+Shift+]` |
| Find / replace | `Ctrl+F` / `Ctrl+H` (`⌘+Alt+F` on a Mac) |
| Suggest | `Ctrl+Space`, or `⌥+I` on a Mac (words of the document and keywords of the language are also suggested while typing; turn this off on the "View" tab) |
| Undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z`, `Ctrl+Y` |

Also included: syntax highlighting (all LeetCode languages, such as C++, C#, Go, Rust, Kotlin and SQL), line numbers, highlighting of the current line and of matching words, bracket matching, automatic closing brackets, and automatic indentation.

## Settings (click the extension's icon in the browser toolbar)

On or off, tab disguise (title and icon), the Esc boss key, theme (follow the system, light or dark) and language (follow the browser, Traditional Chinese or English). The editor's suggestions and Vim mode can be switched there too, or on the "View" tab of the interface. Theme and editor settings apply at once. Other changes reload the tab.

## Architecture

Manifest V3, without a build step. The approach comes from [threads-themes](https://github.com/letaidowaht/threads-themes): hide the original page at startup, then render our own mail interface.

```
editor/editor.js CodeMirror 6 setup (VS Code colors, shortcuts, languages), bundled into src/vendor/editor.bundle.js
src/settings.js  defaults, loading and saving of the settings (the only copy, shared by the content script and the popup)
src/i18n.js      every text of the interface, in Chinese and English; add a new text in both
src/boot.js      runs synchronously at document_start: reads a localStorage cache and sets classes on <html>, so the original page never flashes
src/api.js       LeetCode's own endpoints: /api/problems/all/, /graphql/ (problems, tags, daily challenge, challenges of a month, your lists, study plans, past submissions), interpret_solution, submit, polling check
src/ui.js        pure rendering (data → HTML string); problem statements are sanitized first
src/timer.js     the stopwatch of each problem (localStorage); does not touch the DOM
src/review.js    the schedule of reviews (localStorage); does not touch the DOM
src/switch.js    the floating button: dragging, snapping, remembering its place; loaded in both looks
src/content.js   state, event delegation, routing (replaceState), tab disguise
src/outlook.css  styles; the rules that hide the original page hang under html.lco-on
```

Every request goes to LeetCode itself, from the same origin and with the session you are signed in to. Nothing is sent anywhere else.

## Tests

You need Node.js 24:

```
npm ci
npm test
```

The tests use fake LeetCode answers. They need no account and never contact LeetCode. `npm test` also checks that `src/vendor/editor.bundle.js` matches `editor/editor.js`.
GitHub Actions runs the same tests on every pull request, and checks that the package can be built.

## Contributing

All steps from picking an issue to the merge: [CONTRIBUTING.md](CONTRIBUTING.md)

This project follows [GitHub Flow](https://docs.github.com/en/get-started/using-github/github-flow). `main` is the only permanent branch.

1. Create a short-lived branch from `main`, named `<type>/<issue number>-<short description>`, such as `feat/12-custom-test-cases` or `fix/34-timer-reset`.
2. Cover one issue per pull request, and include its tests. Changes to documentation alone need none.
3. Open the pull request against `main`. It is squashed into a single commit when merged.
4. Versions are `{major}.{minor}.{fix}` and are released from tags. The third number is only for fixes.

Two checks run on every pull request. It can be merged only when both pass and all review conversations are resolved:

- `test`: runs the tests and builds the package.
- `rules`: checks the branch name, the linked issue (`Closes #12`), the completed template and the included tests (not needed when only documentation or the version number changes). If a rule is broken, a bot requests changes and explains how to fix it. It withdraws the request once every rule is met.

If `main` already has unfinished features, make a hotfix like this (from v0.5.0 to v0.5.1):

1. Branch from the latest release tag: `git switch -c fix/34-timer-reset v0.5.0`.
2. Fix the bug with a test, update the version in `manifest.json`, `package.json` and `CHANGELOG.md`, and run `npm ci && npm test`.
3. Tag that commit `v0.5.1` and release it, without the unfinished features on `main`.
4. Merge `main` into the branch, resolve any conflicts, and open a pull request against `main` to bring the fix back.

Exception: v0.4.1 and earlier have no tests and no release workflow. For a hotfix from one of them, check the fix by hand in step 2, run `npm run package` and create the GitHub Release yourself in step 3, and add the test in step 4, after merging `main`.

## Releasing

1. Update the version in `manifest.json` and `package.json`, add a `## <version> (<date>)` section to `CHANGELOG.md`, and merge that into `main`.
2. Tag that commit and push the tag: `git tag v<version> && git push origin v<version>`.

GitHub Actions runs the tests, builds the package and publishes a GitHub Release with the zip. Its text is that version's section of `CHANGELOG.md`. Nothing is published if a test fails, the section is missing, or the tag does not match the version in both files.
`npm run package` builds the same `dist/leetcode-outlook-<version>.zip` on your computer.

## Privacy and disclaimer

No data is collected. See [PRIVACY.md](PRIVACY.md).

This is an independent, unofficial project. It is not affiliated with, authorized or endorsed by LeetCode or Microsoft. LeetCode and Outlook are trademarks of their respective owners.

## Known limitations

- Timer: it stops while you switch problems, close the tab, use the boss key or let the computer sleep. It keeps counting in a background tab, since looking something up is part of solving. If the same problem is open in two tabs, the last one to save wins.
- The editor is CodeMirror 6, not Monaco: about 1 MB instead of at least 4 MB and a Web Worker. Shortcuts and colors follow VS Code, but there is no IntelliSense. Only keywords and words of the document are suggested.
- Tags: the API of the problem list has none, so they come from the GraphQL problem list. The server returns at most 100 problems per page, so the first time takes about 45 requests (a few seconds). They are then cached in localStorage for 7 days. The list works normally while they load.
- If LeetCode changes its internal API, `api.js` has to follow. The interface does not depend on the DOM of LeetCode.
- It only runs on `/problemset*` and `/problems/*`. Contests, discussions and other pages stay as they are.
- The browser's Back button leaves the whole interface. This is on purpose: it uses replaceState so that the Next.js router is not woken up.

## License

[MIT](LICENSE). The licenses of the bundled third-party packages are in [src/vendor/LICENSES.txt](src/vendor/LICENSES.txt).
