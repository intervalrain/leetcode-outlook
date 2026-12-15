# Contributing

Thank you for helping. These are the steps from an issue to a merged pull request.

## 1. Pick an issue

Choose one from the [nearest open milestone](https://github.com/intervalrain/leetcode-outlook/milestones), or one labelled [good first issue](https://github.com/intervalrain/leetcode-outlook/labels/good%20first%20issue). Comment on it so that nobody else starts the same work.

If there is no issue for your idea or bug yet, [open one](https://github.com/intervalrain/leetcode-outlook/issues/new/choose) first. Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## 2. Set up

You need Git, Chrome or Edge, and Node.js 24. Fork the repository, then:

```
git clone https://github.com/<your account>/leetcode-outlook.git
cd leetcode-outlook
npm ci
npm test
```

To load the extension:

1. Open `chrome://extensions` (`edge://extensions` in Edge) and turn on Developer mode.
2. Choose "Load unpacked" and select the `leetcode-outlook` folder.
3. Sign in to LeetCode and open <https://leetcode.com/problemset/>.

After a change, press the reload button of the extension on that page, then reload the LeetCode tab.

## 3. Create a branch

Branch from `main` and name it `<type>/<issue number>-<short description>`, in lower case:

```
git switch -c feat/12-custom-test-cases
```

The type is one of `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor` or `test`.

## 4. Write the test first

Work through the acceptance criteria of the issue one at a time:

1. **Write a failing test** in `test/` that describes the criterion. Run `npm test` and see it fail for the reason you expect.
2. **Make it pass** with the simplest change that works.
3. **Clean up** the code while the tests stay green.

Good to know:

- Tests never contact LeetCode. `test/load.mjs` loads a file from `src/` with fake globals; see `test/api.test.mjs` for fake responses.
- The code in `src/` runs as it is, without a build step. Only after changing `editor/editor.js`, run `npm run build` and commit the new files in `src/vendor/`.
- [README.md](README.md#architecture) describes what each file does.
- The README exists in English (`README.md`) and Traditional Chinese (`README.zh-TW.md`). Change both. Pictures are in `docs/en/` and `docs/zh-TW/`, and show sample data only.
- Also try the change on the real site, in the light and the dark theme.

## 5. Commit

Write the subject as an instruction, such as "Remember the filter of each folder", in at most 72 characters if you can. Explain why in the body when it is not obvious. You may commit as often as you like: the pull request becomes a single commit when it is merged.

Add a line for users under `## Unreleased` at the top of `CHANGELOG.md` if they will notice the change. Add that heading if it is missing.

## 6. Open a pull request

Open it against `main` and fill in the template: the issue it closes, and the test that covers each acceptance criterion. One pull request covers one issue. A change to documentation alone needs no test.

GitHub runs the same tests on it. On your first pull request, a maintainer has to approve that run. A reviewer then checks it against the acceptance criteria. Push fixes to the same branch. Once the checks pass and all conversations are resolved, it is squashed into `main`.
