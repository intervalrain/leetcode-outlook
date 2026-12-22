// The whole interface with one open problem: real scripts from src/, a fake editor and a fake LeetCode.
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { fakeStorage, load } from './load.mjs';

export const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

export const sampleQuestion = (titleSlug, fields) => ({
  titleSlug, questionId: '1', questionFrontendId: '1', title: 'Two Sum', difficulty: 'Easy', topicTags: [], hints: ['Use a map'], content: '<p>Text</p>',
  exampleTestcases: '[2,7]\n9', codeSnippets: [{ lang: 'C++', langSlug: 'cpp', code: '' }], ...fields,
});

// confirms: the answer to every confirmation. editor.doc and editor.lang: what the fake editor shows.
// clock: { now: '2026-12-16T12:00' } sets the local time and can be changed later. solved: slugs of solved problems.
// settings: saved settings other than the language. realEditor: uses the bundled editor instead of the fake one.
// api: replaces functions of the fake LCOApi. storage: pass the same one again to imitate a page reload.
export async function inbox({ slug = 'two-sum', browser = 'en-US', language = 'auto', storage = fakeStorage(), api = {}, confirms = false, realEditor = false, settings = {}, clock = null, solved = [] } = {}) {
  class FakeDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [FakeDate.now()]));
    }
    static now = () => (clock ? new Date(clock.now).getTime() : Date.now());
  }
  const { window } = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: `https://leetcode.com/problems/${slug}/`, runScripts: 'outside-only', pretendToBeVisual: realEditor });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  if (realEditor) {
    window.Range.prototype.getClientRects = () => []; // jsdom has no layout
    window.eval(readFileSync(new URL('../src/vendor/editor.bundle.js', import.meta.url), 'utf8'));
  }
  const problem = (id, name, title) => ({ id, slug: name, title, difficulty: 'Easy', paid: true, status: solved.includes(name) ? 'ac' : null, acRate: 0.5 });
  const asked = [];
  let editor;
  const context = load('src/settings.js', {
    window, document: window.document, history: window.history, MutationObserver: window.MutationObserver, CSS: { escape: String },
    DOMParser: window.DOMParser, localStorage: storage, Date: FakeDate, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {}, innerWidth: 1280, innerHeight: 800,
    navigator: { language: browser }, location: { pathname: `/problems/${slug}/`, reload() {} },
    confirm: (question) => (asked.push(question), confirms),
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    chrome: { storage: { local: { get: async (defaults) => ({ ...defaults, language, ...settings }), set: async () => {} }, onChanged: { addListener() {} } } },
    LCOEditor: window.LCOEditor ?? { create: (_, options) => ((editor = options), { destroy() {}, getValue: () => options.doc, focus() {}, setValue: (text) => (options.doc = text), open: (lang, text) => Object.assign(options, { lang, doc: text }) }) },
    LCOApi: {
      listProblems: async () => [problem('1', 'two-sum', 'Two Sum'), problem('2', 'add-two-numbers', 'Add Two Numbers')],
      listTags: async () => ({ bySlug: {}, names: {} }),
      getDaily: async () => ({ slug: 'two-sum' }),
      getMonth: async () => ({ today: '2026-12-16', days: [] }),
      getLists: async () => [],
      getListProblems: async () => [],
      getPlans: async () => [],
      getPlanProblems: async () => ({ slugs: [], locked: false }),
      getQuestion: async (titleSlug) => sampleQuestion(titleSlug),
      listSubmissions: async () => ({ submissions: [], next: null }),
      getSubmissionCode: async () => 'past code',
      judge: async () => ({ status_msg: 'Accepted', correct_answer: true }),
      ...api,
    },
  });
  for (const file of ['src/ui.js', 'src/timer.js', 'src/review.js', 'src/switch.js', 'src/content.js']) context.run(file);
  await settle();
  const $ = (selector) => window.document.querySelector(selector);
  return {
    window, $, asked, storage, editor, editorOptions: () => editor, // the latest one: each problem mounts its own
    async click(selector) {
      $(selector).click();
      await settle();
    },
    type(selector, text) {
      $(selector).value = text;
      $(selector).dispatchEvent(new window.Event('input', { bubbles: true }));
    },
  };
}
