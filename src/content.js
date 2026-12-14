'use strict';

// Wires settings, state and events together. Rendering lives in ui.js, network in api.js.
(async () => {
  const { LCOSettings: Settings, LCOApi: api, LCOUi: ui } = globalThis;
  if (!Settings.isActivePath()) return;

  const html = document.documentElement;
  const settings = await Settings.load();
  const dark =
    settings.theme === 'dark' || (settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);

  // Keep boot.js's synchronous cache in step, and apply any settings change with a reload (KISS).
  localStorage.setItem('lco:boot', JSON.stringify({ enabled: settings.enabled, dark }));
  Settings.onChange(() => location.reload());
  html.classList.toggle('lco-on', settings.enabled);
  html.classList.toggle('lco-dark', dark);
  if (!settings.enabled) return;
  if (settings.tabDisguise) disguiseTab();

  // ---------- Folders ----------
  const isUnread = (p) => p.status !== 'ac';
  const FOLDER_GROUPS = [
    {
      title: '資料夾',
      items: [
        { key: 'inbox', name: '收件匣', icon: 'inbox', test: () => true, badge: isUnread },
        { key: 'unread', name: '未讀郵件', icon: 'unread', test: isUnread },
        { key: 'drafts', name: '草稿', icon: 'draft', test: (p) => p.status === 'notac' },
        { key: 'sent', name: '寄件備份', icon: 'sent', test: (p) => p.status === 'ac' },
      ],
    },
    {
      title: '分類',
      items: ['Easy', 'Medium', 'Hard'].map((d) => ({
        key: d.toLowerCase(),
        name: d,
        icon: 'folder',
        test: (p) => p.difficulty === d,
      })),
    },
  ];
  const FOLDERS = FOLDER_GROUPS.flatMap((g) => g.items);

  // ---------- Filters (stack on top of the current folder) ----------
  const DEFAULT_FILTERS = Object.freeze({ status: 'all', difficulty: [], hidePaid: false, sort: 'id' });
  const STATUS_TESTS = {
    all: () => true,
    unread: isUnread,
    notac: (p) => p.status === 'notac',
    ac: (p) => p.status === 'ac',
  };
  const SORTS = {
    id: null, // API order is already by id
    'rate-desc': (a, b) => b.acRate - a.acRate,
    'rate-asc': (a, b) => a.acRate - b.acRate,
  };
  function loadFilters() {
    try {
      return { ...DEFAULT_FILTERS, ...JSON.parse(localStorage.getItem('lco:filters')) };
    } catch {
      return { ...DEFAULT_FILTERS };
    }
  }
  const matchesFilters = (p, f) =>
    STATUS_TESTS[f.status](p) &&
    (!f.difficulty.length || f.difficulty.includes(p.difficulty)) &&
    !(f.hidePaid && p.paid);
  const activeFilterCount = (f) =>
    (f.status !== 'all') + (f.difficulty.length > 0) + f.hidePaid + (f.sort !== 'id');
  const PAGE_SIZE = 100;

  // ---------- State ----------
  const slugFromPath = () => location.pathname.match(/^\/problems\/([^/]+)/)?.[1] ?? null;
  const state = {
    problems: [],
    visible: [], // problems in the current folder + search
    shown: 0, // rows rendered so far (list grows on scroll)
    folder: 'inbox',
    query: '',
    slug: slugFromPath(),
    question: null,
    preferredLang: localStorage.getItem('lco:lang') || 'cpp',
    lang: null,
    editor: null, // LCOEditor instance for the open problem
    busy: false,
    filters: loadFilters(),
  };

  // ---------- Mount ----------
  const root = Object.assign(document.createElement('div'), { id: 'lco-root', innerHTML: ui.shell() });
  document.body.append(root);
  const $ = (selector) => root.querySelector(selector);
  const els = {
    folders: $('#lco-folders'),
    rows: $('#lco-rows'),
    read: $('#lco-read'),
    title: $('#lco-folder-title'),
    count: $('#lco-list-count'),
    filterBtn: $('#lco-filter-btn'),
    filterBadge: $('#lco-filter-badge'),
    filterMenu: $('#lco-filter-menu'),
  };

  // ---------- List ----------
  function renderFolders() {
    const count = (f) => (state.problems.length ? state.problems.filter(f.badge ?? f.test).length : '');
    const groups = FOLDER_GROUPS.map((g) => ({ ...g, items: g.items.map((f) => ({ ...f, count: count(f) })) }));
    els.folders.innerHTML = ui.folders(groups, state.folder);
  }

  function renderList() {
    const folder = FOLDERS.find((f) => f.key === state.folder);
    const query = state.query.trim().toLowerCase();
    const filters = state.filters;
    state.visible = state.problems.filter(
      (p) =>
        folder.test(p) &&
        matchesFilters(p, filters) &&
        (!query || p.id === query || p.title.toLowerCase().includes(query)),
    );
    const sort = SORTS[filters.sort];
    if (sort) state.visible.sort(sort);

    const active = activeFilterCount(filters);
    state.shown = 0;
    els.title.textContent = folder.name;
    els.count.textContent = `${state.visible.length} 封${active ? '（已篩選）' : ''}`;
    els.filterBadge.textContent = active || '';
    els.filterBtn.classList.toggle('is-active', active > 0);
    els.rows.scrollTop = 0;
    els.rows.innerHTML = state.visible.length ? '' : `<li class="lco-list-state">${ui.emptyList()}</li>`;
    showMore();
  }

  function showMore() {
    const next = state.visible.slice(state.shown, state.shown + PAGE_SIZE);
    els.rows.insertAdjacentHTML('beforeend', next.map((p) => ui.row(p, p.slug === state.slug)).join(''));
    state.shown += next.length;
  }

  function markSelected() {
    root.querySelectorAll('.lco-row.is-selected').forEach((r) => r.classList.remove('is-selected'));
    const index = state.visible.findIndex((p) => p.slug === state.slug);
    if (index < 0) return;
    while (state.shown <= index) showMore();
    const row = root.querySelector(`.lco-row[data-slug="${CSS.escape(state.slug)}"]`);
    row?.classList.add('is-selected');
    row?.scrollIntoView({ block: 'nearest' });
  }

  function updateStatus(slug, status) {
    const problem = state.problems.find((p) => p.slug === slug);
    if (!problem || problem.status === 'ac') return; // never downgrade a solved problem
    problem.status = status;
    const row = root.querySelector(`.lco-row[data-slug="${CSS.escape(slug)}"]`);
    if (row) row.outerHTML = ui.row(problem, slug === state.slug);
    renderFolders();
  }

  // ---------- Reading pane ----------
  const draftKey = () => `lco:draft:${state.question.titleSlug}:${state.lang}`;
  const snippetFor = (lang) => state.question.codeSnippets?.find((s) => s.langSlug === lang)?.code ?? '';
  const loadCode = () => localStorage.getItem(draftKey()) ?? snippetFor(state.lang);

  function mountEditor() {
    state.editor?.destroy();
    state.editor = null;
    const host = $('#lco-code');
    if (!host) return; // premium question without code snippets
    state.editor = globalThis.LCOEditor.create(host, {
      doc: loadCode(),
      lang: state.lang,
      dark,
      onChange: (code) => localStorage.setItem(draftKey(), code),
      onSubmit: () => judge('submit'),
      onRun: () => judge('run'),
    });
  }

  async function openProblem(slug) {
    state.slug = slug;
    // replaceState, not pushState: a popstate would wake up LeetCode's own router underneath.
    history.replaceState(history.state, '', `/problems/${slug}/`);
    markSelected();
    state.editor?.destroy();
    state.editor = null;
    els.read.innerHTML = ui.loading();
    try {
      const question = await api.getQuestion(slug);
      if (state.slug !== slug) return; // user moved on while loading
      state.question = question;
      renderReading();
    } catch (err) {
      if (state.slug === slug) els.read.innerHTML = ui.errorState(err.message);
    }
  }

  function renderReading() {
    const snippets = state.question.codeSnippets ?? [];
    state.lang = snippets.some((s) => s.langSlug === state.preferredLang)
      ? state.preferredLang
      : snippets[0]?.langSlug ?? null;
    els.read.innerHTML = ui.reading(state.question, snippets, state.lang);
    els.read.scrollTop = 0;
    mountEditor();
  }

  async function judge(kind) {
    const question = state.question;
    const code = state.editor?.getValue();
    if (!question || code == null || state.busy) return;

    state.busy = true;
    root.classList.add('is-busy');
    const thread = $('#lco-thread');
    thread.insertAdjacentHTML('beforeend', ui.pendingCard(kind));
    const card = thread.lastElementChild;
    card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    const show = (markup) => card.isConnected && (card.outerHTML = markup);
    try {
      const result = await api.judge(kind, question, state.lang, code);
      show(ui.resultCard(kind, result));
      if (kind === 'submit') updateStatus(question.titleSlug, result.status_msg === 'Accepted' ? 'ac' : 'notac');
    } catch (err) {
      show(ui.errorCard(err.message));
    } finally {
      state.busy = false;
      root.classList.remove('is-busy');
    }
  }

  function step(delta) {
    const index = state.visible.findIndex((p) => p.slug === state.slug);
    const target = index < 0 ? state.visible[0] : state.visible[index + delta];
    if (target) openProblem(target.slug);
  }

  function applyFilters() {
    localStorage.setItem('lco:filters', JSON.stringify(state.filters));
    renderList();
    markSelected();
  }

  // Returns true if it actually closed something (lets Esc close the menu before acting as boss key).
  function closeFilterMenu() {
    return els.filterMenu.classList.contains('is-open') && !els.filterMenu.classList.remove('is-open');
  }

  // ---------- Actions & events ----------
  const actions = {
    random() {
      const pool = state.visible.filter((p) => p.status !== 'ac' && !p.paid);
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick) openProblem(pick.slug);
    },
    reply() {
      $('#lco-code')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      state.editor?.focus();
    },
    run: () => judge('run'),
    submit: () => judge('submit'),
    toggleFilter() {
      if (closeFilterMenu()) return;
      els.filterMenu.innerHTML = ui.filterMenu(state.filters);
      els.filterMenu.classList.add('is-open');
    },
    clearFilters() {
      state.filters = { ...DEFAULT_FILTERS, difficulty: [] };
      els.filterMenu.innerHTML = ui.filterMenu(state.filters);
      applyFilters();
    },
    prev: () => step(-1),
    next: () => step(1),
    discard() {
      if (!state.editor || !confirm('要捨棄這份草稿，還原成預設程式碼嗎？')) return;
      localStorage.removeItem(draftKey());
      state.editor.setValue(loadCode());
    },
  };

  root.addEventListener('click', (e) => {
    if (!e.target.closest('.lco-filter')) closeFilterMenu();
    const target = e.target.closest('[data-folder], [data-slug], [data-action]');
    if (!target) return;
    if (target.dataset.folder) {
      state.folder = target.dataset.folder;
      renderFolders();
      renderList();
    } else if (target.dataset.slug) {
      openProblem(target.dataset.slug);
    } else {
      actions[target.dataset.action]?.();
    }
  });

  let searchTimer;
  root.addEventListener('input', (e) => {
    if (e.target.id === 'lco-search') {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.query = e.target.value;
        renderList();
        markSelected();
      }, 150);
    }
  });

  root.addEventListener('change', (e) => {
    const filterKey = e.target.dataset.filter;
    if (filterKey) {
      const f = state.filters;
      if (filterKey === 'difficulty') {
        f.difficulty = [...els.filterMenu.querySelectorAll('[data-filter="difficulty"]:checked')].map((i) => i.value);
      } else if (filterKey === 'hidePaid') {
        f.hidePaid = e.target.checked;
      } else {
        f[filterKey] = e.target.value;
      }
      applyFilters();
      return;
    }
    if (e.target.id !== 'lco-lang') return;
    state.preferredLang = state.lang = e.target.value;
    localStorage.setItem('lco:lang', state.lang);
    state.editor?.setLanguage(state.lang);
    state.editor?.setValue(loadCode());
  });

  root.addEventListener('keydown', (e) => {
    e.stopPropagation(); // keep LeetCode's global shortcuts out of our UI
  });

  els.rows.addEventListener('scroll', () => {
    const r = els.rows;
    if (state.shown < state.visible.length && r.scrollTop + r.clientHeight > r.scrollHeight - 300) showMore();
  });

  if (settings.bossKey) {
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape') return;
        if (closeFilterMenu()) return;
        const active = document.activeElement;
        // Let the editor close its own search panel / suggestion list first, like VS Code.
        if (active?.closest?.('.cm-editor')?.querySelector('.cm-panels, .cm-tooltip-autocomplete')) return;
        if (active && root.contains(active) && (active.isContentEditable || /^(INPUT|SELECT)$/.test(active.tagName))) {
          active.blur(); // first Esc leaves the editor, second one hides
          return;
        }
        html.classList.toggle('lco-boss');
      },
      true,
    );
  }

  // ---------- Boot ----------
  renderFolders();
  els.title.textContent = '收件匣';
  els.rows.innerHTML = `<li class="lco-list-state">${ui.loading()}</li>`;
  if (state.slug) openProblem(state.slug);
  else els.read.innerHTML = ui.empty();

  try {
    state.problems = await api.listProblems();
    renderFolders();
    renderList();
    markSelected();
  } catch (err) {
    els.rows.innerHTML = `<li class="lco-list-state">${ui.errorState(err.message)}</li>`;
  }

  // ---------- Tab disguise ----------
  function disguiseTab() {
    const TITLE = '郵件 - Outlook';
    const ICON =
      'data:image/svg+xml,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0f6cbd"/><rect x="6" y="9" width="20" height="14" rx="2" fill="none" stroke="#fff" stroke-width="2"/><path d="m6 11 10 7 10-7" fill="none" stroke="#fff" stroke-width="2"/></svg>',
      );
    const apply = () => {
      if (document.title !== TITLE) document.title = TITLE;
      const icons = document.querySelectorAll('link[rel~="icon"]');
      icons.forEach((link) => link.href !== ICON && (link.href = ICON));
      if (!icons.length) document.head.append(Object.assign(document.createElement('link'), { rel: 'icon', href: ICON }));
    };
    apply();
    // Next.js rewrites <title> on its own; put ours back whenever that happens.
    new MutationObserver(apply).observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['href'],
    });
  }
})();
