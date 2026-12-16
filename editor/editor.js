// Source of src/vendor/editor.bundle.js — a CodeMirror 6 editor tuned to feel like VS Code.
// Rebuild with `npm install && npm run build` (only needed when this file changes).
import { Annotation, Compartment, EditorState, Prec } from '@codemirror/state';
import {
  EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars,
  drawSelection, dropCursor, rectangularSelection, crosshairCursor,
} from '@codemirror/view';
import {
  defaultKeymap, history, historyKeymap, indentWithTab, addCursorAbove, addCursorBelow,
} from '@codemirror/commands';
import {
  indentUnit, foldGutter, foldKeymap, bracketMatching, indentOnInput, syntaxHighlighting, HighlightStyle,
  StreamLanguage,
} from '@codemirror/language';
import {
  autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap, completeAnyWord, closeCompletion,
} from '@codemirror/autocomplete';
import { vim, Vim, getCM } from '@replit/codemirror-vim';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { tags as t } from '@lezer/highlight';

import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';
import { rust } from '@codemirror/lang-rust';
import { go } from '@codemirror/lang-go';
import { php } from '@codemirror/lang-php';
import { sql, MySQL, MSSQL, PLSQL, PostgreSQL } from '@codemirror/lang-sql';
import { csharp, kotlin, scala, dart } from '@codemirror/legacy-modes/mode/clike';
import { swift } from '@codemirror/legacy-modes/mode/swift';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { erlang } from '@codemirror/legacy-modes/mode/erlang';
import { scheme } from '@codemirror/legacy-modes/mode/scheme';
import { shell } from '@codemirror/legacy-modes/mode/shell';

// ---------- Languages (keyed by LeetCode's langSlug) ----------
const legacy = (mode) => () => StreamLanguage.define(mode);
const LANGUAGES = {
  cpp, c: cpp, java, rust, golang: go,
  python, python3: python, pythondata: python, pandas: python,
  javascript, typescript: () => javascript({ typescript: true }),
  php: () => php({ plain: true }),
  mysql: () => sql({ dialect: MySQL }),
  mssql: () => sql({ dialect: MSSQL }),
  oraclesql: () => sql({ dialect: PLSQL }),
  postgresql: () => sql({ dialect: PostgreSQL }),
  csharp: legacy(csharp), kotlin: legacy(kotlin), scala: legacy(scala), dart: legacy(dart),
  swift: legacy(swift), ruby: legacy(ruby), erlang: legacy(erlang), racket: legacy(scheme), bash: legacy(shell),
};
const languageFor = (slug) => LANGUAGES[slug]?.() ?? [];

// ---------- VS Code Light+ / Dark+ ----------
const PALETTES = {
  light: {
    bg: '#ffffff', fg: '#000000', gutter: '#237893', gutterActive: '#0b216f', activeLine: '#f3f3f3',
    selection: '#add6ff', cursor: '#000000', match: '#0064001a', matchBorder: '#b9b9b9', panel: '#f3f3f3',
    keyword: '#0000ff', control: '#af00db', string: '#a31515', number: '#098658', comment: '#008000',
    func: '#795e26', type: '#267f99', variable: '#001080', invalid: '#cd3131',
  },
  dark: {
    bg: '#1e1e1e', fg: '#d4d4d4', gutter: '#858585', gutterActive: '#c6c6c6', activeLine: '#2a2d2e',
    selection: '#264f78', cursor: '#aeafad', match: '#0064001a', matchBorder: '#888888', panel: '#252526',
    keyword: '#569cd6', control: '#c586c0', string: '#ce9178', number: '#b5cea8', comment: '#6a9955',
    func: '#dcdcaa', type: '#4ec9b0', variable: '#9cdcfe', invalid: '#f44747',
  },
};

function vscodeTheme(dark) {
  const c = PALETTES[dark ? 'dark' : 'light'];
  const theme = EditorView.theme(
    {
      '&': { color: c.fg, backgroundColor: c.bg, fontSize: '13px' },
      '.cm-scroller': { fontFamily: "Consolas, 'Cascadia Mono', 'SFMono-Regular', Menlo, 'Courier New', monospace", lineHeight: '19px' },
      '.cm-content': { caretColor: c.cursor },
      '.cm-cursor, .cm-dropCursor': { borderLeft: `2px solid ${c.cursor}` },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
        { backgroundColor: c.selection },
      '.cm-activeLine': { backgroundColor: c.activeLine },
      '.cm-gutters': { backgroundColor: c.bg, color: c.gutter, border: 'none' },
      '.cm-activeLineGutter': { backgroundColor: 'transparent', color: c.gutterActive },
      '.cm-lineNumbers .cm-gutterElement': { padding: '0 12px 0 16px' },
      '.cm-foldGutter .cm-gutterElement': { padding: '0 4px', cursor: 'pointer' },
      '&.cm-focused .cm-matchingBracket': { backgroundColor: c.match, outline: `1px solid ${c.matchBorder}` },
      '.cm-selectionMatch': { backgroundColor: dark ? '#3a3d41' : '#e5ebf1' },
      '.cm-searchMatch': { backgroundColor: dark ? '#623315' : '#f8c9ab' },
      '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: dark ? '#515c6a' : '#a8ac94' },
      '.cm-panels': { backgroundColor: c.panel, color: c.fg },
      '.cm-tooltip': { backgroundColor: c.panel, border: `1px solid ${dark ? '#454545' : '#c8c8c8'}` },
      '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: dark ? '#04395e' : '#0060c0', color: '#fff' },
      '.cm-foldPlaceholder': { backgroundColor: 'transparent', border: 'none', color: c.gutter },
    },
    { dark },
  );
  const highlight = HighlightStyle.define([
    { tag: [t.keyword, t.modifier, t.operatorKeyword, t.definitionKeyword, t.self, t.bool, t.null], color: c.keyword },
    { tag: [t.controlKeyword, t.moduleKeyword, t.processingInstruction, t.meta], color: c.control },
    { tag: [t.string, t.special(t.string), t.character, t.regexp], color: c.string },
    { tag: [t.number, t.integer, t.float], color: c.number },
    { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: c.comment },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName], color: c.func },
    { tag: [t.typeName, t.className, t.namespace, t.standard(t.typeName), t.standard(t.variableName)], color: c.type },
    { tag: [t.variableName, t.propertyName, t.attributeName, t.definition(t.variableName), t.labelName], color: c.variable },
    { tag: [t.operator, t.punctuation, t.bracket, t.separator], color: c.fg },
    { tag: t.invalid, color: c.invalid },
  ]);
  return [theme, syntaxHighlighting(highlight)];
}

// Marks programmatic edits so they don't get saved as drafts.
const External = Annotation.define();

// ":q" is global to the Vim extension, so it looks up the handler of the editor it was typed in.
const quitHandlers = new WeakMap();
// Deferred: closing the command line hands the focus back to the editor first.
Vim.defineEx('quit', 'q', (cm) => setTimeout(() => quitHandlers.get(cm.cm6)?.()));

// Off: no pop-ups while typing, but Ctrl+Space still asks for suggestions.
const completion = (auto) => autocompletion({ activateOnTyping: auto });
const vimMode = (on) => (on ? vim({ status: true }) : []);

function create(
  parent,
  { doc = '', lang, dark = false, autoComplete = true, vim: vimOn = false, phrases = {}, onChange, onSubmit, onRun, onQuit } = {},
) {
  const language = new Compartment();
  const undoing = new Compartment();
  const completing = new Compartment();
  const vimming = new Compartment();
  const run = (fn) => () => (fn?.(), true);

  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        EditorState.phrases.of(phrases),
        // App shortcuts win over the editor's own (Mod-Enter would otherwise insert a blank line).
        Prec.highest(keymap.of([
          { key: 'Mod-Enter', run: run(onSubmit) },
          { key: "Mod-'", run: run(onRun) },
          // One Esc both closes the suggestions and reaches Vim, instead of needing two.
          { key: 'Escape', run: (v) => (getCM(v) && closeCompletion(v), false) },
        ])),
        vimming.of(vimMode(vimOn)), // before the other keymaps, so Vim sees the keys first
        lineNumbers(),
        highlightActiveLineGutter(),
        foldGutter({ openText: '⌄', closedText: '›' }),
        highlightSpecialChars(),
        undoing.of(history()),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        EditorView.clickAddsSelectionRange.of((e) => e.altKey), // Alt+Click adds a cursor, like VS Code
        rectangularSelection({ eventFilter: (e) => e.altKey && e.shiftKey }), // Shift+Alt+drag = column select
        crosshairCursor({ key: 'Alt' }),
        indentOnInput(),
        indentUnit.of('    '),
        EditorState.tabSize.of(4),
        bracketMatching(),
        closeBrackets(),
        completing.of(completion(autoComplete)),
        EditorState.languageData.of(() => [{ autocomplete: completeAnyWord }]), // word-based suggestions everywhere
        highlightActiveLine(),
        highlightSelectionMatches(),
        keymap.of([
          { key: 'Mod-Alt-ArrowUp', run: addCursorAbove, preventDefault: true },
          { key: 'Mod-Alt-ArrowDown', run: addCursorBelow, preventDefault: true },
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...completionKeymap,
          indentWithTab,
        ]),
        language.of(languageFor(lang)),
        vscodeTheme(dark),
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !u.transactions.some((tr) => tr.annotation(External))) onChange?.(u.state.doc.toString());
        }),
      ],
    }),
  });
  quitHandlers.set(view, onQuit);

  return {
    getValue: () => view.state.doc.toString(),
    // Replaces the code as an edit: undo brings the previous code back.
    setValue: (text) =>
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, annotations: External.of(true) }),
    // Shows another draft. Undo must not bring the previous one back, so the history starts anew.
    open(slug, text) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
        effects: [language.reconfigure(languageFor(slug)), undoing.reconfigure([])],
        annotations: External.of(true),
      });
      view.dispatch({ effects: undoing.reconfigure(history()) });
    },
    setAutoComplete: (on) => view.dispatch({ effects: completing.reconfigure(completion(on)) }),
    setVim: (on) => view.dispatch({ effects: vimming.reconfigure(vimMode(on)) }),
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
}

globalThis.LCOEditor = { create };
