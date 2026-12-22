'use strict';

// Wires settings, state and events together. Rendering lives in ui.js, network in api.js.
(async () => {
  const { LCOSettings: Settings, LCOApi: api, LCOUi: ui, LCOTimer: Timer, LCOReview: reviews, LCOSwitch: Switch, LCOI18n: I18n } = globalThis;
  if (!Settings.isActivePath()) return;

  const html = document.documentElement;
  const settings = await Settings.load();
  const { t } = I18n;
  I18n.use(settings.language);
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => settings.theme === 'dark' || (settings.theme === 'auto' && systemDark.matches);
  let dark = isDark();
  // Keep boot.js's synchronous cache in step, so the next load paints in the right theme.
  const writeBootCache = () => localStorage.setItem('lco:boot', JSON.stringify({ enabled: settings.enabled, dark }));

  let mounted = false; // applyTheme needs the UI below to exist
  writeBootCache();
  html.classList.toggle('lco-on', settings.enabled);
  html.classList.toggle('lco-dark', dark);
  // These settings apply live; anything else reloads the tab (KISS).
  const LIVE = {
    theme: () => applyTheme(),
    autoComplete() {
      state.editor?.setAutoComplete(settings.autoComplete);
      renderToggles();
    },
    vimMode() {
      state.editor?.setVim(settings.vimMode);
      renderToggles();
    },
  };
  Settings.onChange((changes) => {
    if (!mounted || Object.keys(changes).some((k) => !LIVE[k])) {
      // boot.js reads this cache before the first paint: update it now, or the old look flashes first.
      if (changes.enabled) settings.enabled = changes.enabled.newValue;
      writeBootCache();
      return location.reload();
    }
    for (const [key, { newValue }] of Object.entries(changes)) {
      settings[key] = newValue;
      LIVE[key]();
    }
  });
  Switch.mount({
    enabled: settings.enabled,
    onToggle: () => Settings.save({ enabled: !settings.enabled }), // onChange reloads, in every open tab
    isVisiblePath: () => Settings.isActivePath(),
  });
  if (!settings.enabled) return;
  systemDark.addEventListener('change', () => mounted && settings.theme === 'auto' && applyTheme());
  if (settings.tabDisguise) disguiseTab();

  // ---------- Folders ----------
  const isUnread = (p) => p.status !== 'ac';
  const isDaily = (p) => p.slug === state.daily?.slug;
  const TAGS_PREVIEW = 12; // tag folders shown before "More"
  const FOLDER_GROUPS = [
    {
      key: 'folders',
      title: t('folders'),
      items: [
        { key: 'inbox', name: t('inbox'), title: t('inboxTitle'), icon: 'inbox', test: () => true, badge: isUnread },
        { key: 'daily', name: t('daily'), title: t('dailyFolderTitle'), icon: 'flag', test: isDaily, badge: (p) => isDaily(p) && isUnread(p) },
        { key: 'unread', name: t('unread'), title: t('unreadTitle'), icon: 'unread', test: isUnread },
        { key: 'drafts', name: t('drafts'), title: t('draftsTitle'), icon: 'draft', test: (p) => p.status === 'notac' },
        { key: 'sent', name: t('sent'), title: t('sentTitle'), icon: 'sent', test: (p) => p.status === 'ac' },
      ],
    },
    {
      key: 'categories',
      title: t('categories'),
      items: ['Easy', 'Medium', 'Hard'].map((d) => ({
        key: d.toLowerCase(),
        name: d,
        title: t('difficultyTitle', d),
        icon: 'folder',
        test: (p) => p.difficulty === d,
      })),
    },
  ];
  const tagFolder = (slug) => ({
    key: `tag:${slug}`,
    name: state.tags?.names[slug] ?? slug,
    title: t('tagTitle', state.tags?.names[slug] ?? slug),
    icon: 'tag',
    test: (p) => p.tags.includes(slug),
  });
  // A LeetCode list or study plan
  const listFolder = (list) => ({
    key: list.key,
    name: list.name,
    title: t(list.kind === 'plan' ? 'planTitle' : 'listTitle', list.name),
    icon: list.kind === 'plan' ? 'todo' : 'list',
    test: (p) => Boolean(list.problems?.has(p.slug)),
    badge: (p) => Boolean(list.problems?.has(p.slug)) && isUnread(p),
  });
  const openList = () => [...state.lists, ...state.plans].find((list) => list.key === state.folder);
  const findFolder = (key) =>
    key.startsWith('tag:') ? tagFolder(key.slice(4)) : /^(list|plan):/.test(key) ? listFolder(openList()) : FOLDER_GROUPS.flatMap((g) => g.items).find((f) => f.key === key);

  // ---------- Filters (stack on top of the current folder) ----------
  const DEFAULT_FILTERS = Object.freeze({ status: 'all', difficulty: [], tags: [], hidePaid: false, sort: 'id' });
  const LEVEL = { Easy: 1, Medium: 2, Hard: 3 };
  const byId = (a, b) => (parseInt(a.id, 10) || 1e9) - (parseInt(b.id, 10) || 1e9);
  const STATUS_TESTS = {
    all: () => true,
    unread: isUnread,
    notac: (p) => p.status === 'notac',
    ac: (p) => p.status === 'ac',
  };
  // Ties fall back to id order, so the list never shuffles between renders.
  const SORTS = {
    id: null, // API order is already by id. In a study plan: the order of the plan
    'id-desc': (a, b) => byId(b, a),
    'rate-desc': (a, b) => b.acRate - a.acRate || byId(a, b),
    'rate-asc': (a, b) => a.acRate - b.acRate || byId(a, b),
    'difficulty-asc': (a, b) => LEVEL[a.difficulty] - LEVEL[b.difficulty] || byId(a, b),
    'difficulty-desc': (a, b) => LEVEL[b.difficulty] - LEVEL[a.difficulty] || byId(a, b),
    title: (a, b) => a.title.localeCompare(b.title) || byId(a, b),
  };
  function loadFilters() {
    try {
      const saved = { ...DEFAULT_FILTERS, ...JSON.parse(localStorage.getItem('lco:filters')) };
      return SORTS[saved.sort] === undefined ? { ...saved, sort: 'id' } : saved;
    } catch {
      return { ...DEFAULT_FILTERS };
    }
  }
  const matchesFilters = (p, f) =>
    STATUS_TESTS[f.status](p) &&
    (!f.difficulty.length || f.difficulty.includes(p.difficulty)) &&
    // Like LeetCode, several tags mean "has all of them". Ignored until the tags have loaded.
    (!f.tags.length || !state.tags || f.tags.every((tag) => p.tags.includes(tag))) &&
    !(f.hidePaid && p.paid);
  const activeFilterCount = (f) =>
    (f.status !== 'all') + (f.difficulty.length > 0) + (f.tags.length > 0) + f.hidePaid + (f.sort !== 'id');
  const PAGE_SIZE = 100;
  // Up to 0.4 the groups were saved by their Chinese title.
  const OLD_GROUP_TITLES = { 資料夾: 'folders', 分類: 'categories', 標籤: 'tags' };
  const loadCollapsed = () =>
    new Set(JSON.parse(localStorage.getItem('lco:collapsed') || '[]').map((saved) => OLD_GROUP_TITLES[saved] ?? saved));

  // ---------- State ----------
  const slugFromPath = () => location.pathname.match(/^\/problems\/([^/]+)/)?.[1] ?? null;
  const state = {
    problems: [],
    visible: [], // problems in the current folder + search
    current: 0, // index of the row that has, or gets, the keyboard focus
    shown: 0, // rows rendered so far (list grows on scroll)
    view: 'mail', // 'mail' | 'todo' (what the list shows) | 'calendar' (instead of the list and the reading pane)
    calendar: null, // { month: '2026-12', today, days, error }
    folder: 'inbox',
    query: '',
    slug: slugFromPath(),
    question: null,
    unchecked: null, // { slug, entry }: the review removed last with the checkbox
    attempt: false, // the open problem is a review, with its own draft and solve time
    preferredLang: localStorage.getItem('lco:lang') || 'cpp',
    lang: null,
    editor: null, // LCOEditor instance for the open problem
    busy: false,
    filters: loadFilters(),
    tags: null, // { bySlug, names } once loaded
    // { key, kind: 'list' | 'plan', slug, name, problems: Map of slug to position once loaded, locked, loading, error }
    lists: [], // LeetCode lists
    listsError: null,
    plans: [], // LeetCode study plans in progress
    plansError: null,
    tagCounts: [], // [[tagSlug, count]], most common first
    collapsed: loadCollapsed(), // folder group keys
    showAllTags: localStorage.getItem('lco:allTags') === '1',
    daily: null, // { date, slug }
  };

  // ---------- Mount ----------
  const root = Object.assign(document.createElement('div'), { id: 'lco-root', lang: I18n.htmlLang(), innerHTML: ui.shell() });
  document.body.append(root);
  const $ = (selector) => root.querySelector(selector);
  const els = {
    folders: $('#lco-folders'),
    rows: $('#lco-rows'),
    read: $('#lco-read'),
    calendar: $('#lco-calendar'),
    title: $('#lco-folder-title'),
    count: $('#lco-list-count'),
    filterBtn: $('#lco-filter-btn'),
    filterBadge: $('#lco-filter-badge'),
    filterMenu: $('#lco-filter-menu'),
    themeBtn: $('#lco-theme-btn'),
    timer: $('#lco-timer'),
    timerToggle: $('#lco-timer-toggle'),
    timerText: $('#lco-timer-text'),
    todoBtn: $('#lco-todo-btn'),
    todoCount: $('#lco-todo-count'),
  };
  root.classList.toggle('is-folders-hidden', localStorage.getItem('lco:foldersHidden') === '1');
  mounted = true;
  const timer = Timer.create(renderTimer);

  // ---------- List ----------
  function renderFolders() {
    const count = (f) => (state.problems.length ? state.problems.filter(f.badge ?? f.test).length : '');
    const groups = FOLDER_GROUPS.map((g) => ({ ...g, items: g.items.map((f) => ({ ...f, count: count(f) })) }));
    const listItems = (lists) => lists.map(listFolder).map((f) => ({ ...f, count: count(f) }));
    groups.splice(1, 0, {
      key: 'plans',
      title: t('plans'),
      items: listItems(state.plans),
      error: state.plansError && ui.plansError(state.plansError),
      link: { href: 'https://leetcode.com/studyplan/', label: t('managePlans'), title: t('managePlansTitle') },
    });
    if (state.lists.length || state.listsError) {
      groups.splice(1, 0, {
        key: 'lists',
        title: t('lists'),
        items: listItems(state.lists),
        error: state.listsError && ui.listsError(state.listsError),
        link: { href: 'https://leetcode.com/problem-list/', label: t('manageLists'), title: t('manageListsTitle') },
      });
    }
    if (state.tagCounts.length) {
      const shown = state.showAllTags ? state.tagCounts : state.tagCounts.slice(0, TAGS_PREVIEW);
      // Keep the open tag folder visible even when it is outside the preview.
      const open = state.folder.startsWith('tag:') && state.folder.slice(4);
      if (open && !shown.some(([slug]) => slug === open)) shown.push(state.tagCounts.find(([slug]) => slug === open));
      groups.push({
        key: 'tags',
        title: t('tags'),
        items: shown.filter(Boolean).map(([slug, n]) => ({ ...tagFolder(slug), count: n })),
        more: state.tagCounts.length > TAGS_PREVIEW && {
          action: 'toggleTags',
          label: state.showAllTags ? t('fewer') : t('more', state.tagCounts.length - TAGS_PREVIEW),
        },
      });
    }
    for (const g of groups) g.collapsed = state.collapsed.has(g.key);
    // Lists and tags arrive late: do not take the focus from someone who is already in the pane.
    const focused = els.folders.contains(document.activeElement) && document.activeElement.dataset;
    els.folders.innerHTML = ui.folders(groups, state.view === 'mail' && state.folder);
    if (focused) [...els.folders.querySelectorAll('[data-folder], [data-group]')].find((b) => b.dataset.folder === focused.folder && b.dataset.group === focused.group)?.focus();
  }

  const matchesQuery = (p) => {
    const query = state.query.trim().toLowerCase();
    return !query || p.id === query || p.title.toLowerCase().includes(query);
  };
  const problemOf = (slug) => state.problems.find((p) => p.slug === slug);

  function renderList() {
    const todo = state.view === 'todo';
    const folder = todo ? { name: t('todo') } : findFolder(state.folder);
    els.title.textContent = els.title.title = folder.name;
    els.filterBtn.parentElement.hidden = todo;
    if (!state.problems.length) return; // still loading, or failed: keep that message
    const filters = state.filters;
    const list = !todo && openList();
    if (todo) {
      state.visible = reviews.due().map(problemOf).filter(Boolean).filter(matchesQuery);
    } else {
      state.visible = state.problems.filter((p) => folder.test(p) && matchesFilters(p, filters) && matchesQuery(p));
      const sort = SORTS[filters.sort];
      if (sort) state.visible.sort(sort);
      else if (list?.kind === 'plan') state.visible.sort((a, b) => list.problems.get(a.slug) - list.problems.get(b.slug));
    }

    const focused = focusedRow()?.dataset.slug;
    const active = todo ? 0 : activeFilterCount(filters);
    state.shown = 0;
    state.current = 0;
    els.rows.setAttribute('role', todo || !state.visible.length ? 'list' : 'listbox');
    els.rows.setAttribute('aria-label', folder.name);
    els.count.textContent =
      list && (!list.problems || list.locked)
        ? '' // not known (yet)
        : t('count', state.visible.length) + (active ? t('filtered') : '') + (!todo && filters.tags.length && !state.tags ? t('tagsLoading') : '');
    els.filterBadge.textContent = active || '';
    els.filterBtn.classList.toggle('is-active', active > 0);
    els.rows.scrollTop = 0;
    const emptyState = () => {
      if (list?.error) return ui.listError(t(list.kind === 'plan' ? 'planFailed' : 'listFailed'), list.error);
      if (list && !list.problems) return ui.loading();
      if (list?.locked) return ui.lockedPlan();
      return todo && !state.query.trim() ? ui.emptyTodo() : ui.emptyList();
    };
    els.rows.innerHTML = state.visible.length ? '' : `<li class="lco-list-state">${emptyState()}</li>`;
    showMore();
    // The same problem keeps the focus. If it is gone, so is the focus: then the first row gets it.
    if (focused) moveTo(Math.max(state.visible.findIndex((p) => p.slug === focused), 0));
  }

  function showView(view) {
    state.view = view;
    root.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
    closeFilterMenu();
    root.classList.toggle('is-calendar', view === 'calendar');
    // These act on a problem that cannot be seen now.
    root.querySelectorAll('.lco-ribbon :is([data-action="reply"], [data-action="run"], [data-action="submit"], [data-action="prev"], [data-action="next"])').forEach((b) => (b.disabled = view === 'calendar'));
    if (view === 'calendar') loadMonth(null);
    renderFolders();
    renderList();
    markSelected();
  }

  // ---------- LeetCode lists and study plans (read-only, loaded anew on every visit) ----------
  const LIST_CONCURRENCY = 3;

  const loadLists = () => loadAll('list', 'lists', api.getLists);
  const loadPlans = () => loadAll('plan', 'plans', api.getPlans);

  async function loadAll(kind, name, get) {
    state[`${name}Error`] = null;
    renderFolders();
    try {
      state[name] = (await get()).map((list) => ({ ...list, kind, key: `${kind}:${list.slug}` }));
    } catch (err) {
      state[`${name}Error`] = err.message;
    }
    renderFolders();
    const waiting = [...state[name]];
    const worker = async () => {
      while (waiting.length) await loadList(waiting.shift());
    };
    await Promise.all(Array.from({ length: LIST_CONCURRENCY }, worker));
  }

  async function loadList(list) {
    if (list.problems || list.loading) return;
    Object.assign(list, { loading: true, error: null });
    if (list === openList()) renderList();
    try {
      const { slugs, locked } = list.kind === 'plan' ? await api.getPlanProblems(list.slug) : { slugs: await api.getListProblems(list.slug), locked: false };
      Object.assign(list, { problems: new Map(slugs.map((slug, i) => [slug, i])), locked });
    } catch (err) {
      list.error = err.message;
    }
    list.loading = false;
    renderFolders();
    if (list !== openList() || state.view !== 'mail') return;
    renderList();
    markSelected();
  }

  // ---------- Calendar ----------
  const FIRST_MONTH = '2020-04'; // the first daily challenges

  // LeetCode knows which day is completed on time. A problem solved on another day is told apart,
  // so that a day one has caught up with is not "missed" for ever.
  function challengeStatus(day) {
    if (day.finished) return 'completed';
    if (day.date === state.calendar.today) return 'open';
    return problemOf(day.slug)?.status === 'ac' ? 'solved' : 'missed';
  }

  const renderCalendar = () => (els.calendar.innerHTML = ui.calendar({ ...state.calendar, first: FIRST_MONTH, status: challengeStatus }));

  // month: '2026-12', or null for the current one. A new challenge starts at midnight UTC.
  async function loadMonth(month) {
    const calendar = { month: month ?? new Date().toISOString().slice(0, 7) };
    state.calendar = calendar;
    renderCalendar();
    try {
      const { today, days } = await api.getMonth(...calendar.month.split('-').map(Number));
      if (state.calendar !== calendar) return; // another month was chosen while loading
      if (month === null && !today.startsWith(calendar.month)) return loadMonth(today.slice(0, 7)); // the clock is wrong
      Object.assign(calendar, { today, days });
    } catch (err) {
      calendar.error = err.message;
    }
    if (state.calendar === calendar) renderCalendar();
  }

  function stepMonth(delta) {
    const [year, month] = state.calendar.month.split('-').map(Number);
    return loadMonth(new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7));
  }

  // ---------- Reviews ----------
  // Everything that shows the schedule. Call it after each change.
  function renderReviews() {
    const due = reviews.due().filter((slug) => !state.problems.length || problemOf(slug)).length;
    els.todoCount.textContent = due || '';
    els.todoBtn.setAttribute('aria-label', due ? `${t('todo')}: ${t('todoCount', due)}` : t('todo'));
    const slug = state.question?.titleSlug;
    if (slug) {
      const entry = reviews.get(slug);
      const offered = entry || problemOf(slug)?.status === 'ac' || state.unchecked?.slug === slug;
      const focused = document.activeElement?.dataset.action === 'toggleReview';
      $('#lco-review-check').innerHTML = offered ? ui.reviewCheck(entry) : '';
      if (focused) $('#lco-review-check input')?.focus();
      $('#lco-review-date').innerHTML = entry ? ui.reviewDate(entry, reviews.isDue(slug)) : '';
      els.read.querySelectorAll('[data-review]').forEach((el) => (el.innerHTML = ui.review(entry, reviews.isDue(slug))));
    }
    if (state.view !== 'todo') return;
    renderList();
    markSelected();
  }

  const focusedRow = () => document.activeElement?.closest?.('.lco-row');

  // Makes a row the one that Tab reaches.
  function setCurrent(index) {
    while (state.shown <= index && state.shown < state.visible.length) showMore();
    els.rows.children[state.current]?.setAttribute('tabindex', '-1');
    state.current = index;
    els.rows.children[index]?.setAttribute('tabindex', '0');
  }

  function moveTo(index) {
    if (!state.visible.length) return;
    setCurrent(Math.min(Math.max(index, 0), state.visible.length - 1));
    const row = els.rows.children[state.current];
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'nearest' });
  }

  const rowHtml = (p, index) =>
    ui.row(p, {
      position: index + 1,
      total: state.visible.length,
      current: index === state.current,
      selected: p.slug === state.slug,
      daily: isDaily(p),
      review: state.view === 'todo' && reviews.get(p.slug)?.due,
    });

  function showMore() {
    const next = state.visible.slice(state.shown, state.shown + PAGE_SIZE);
    els.rows.insertAdjacentHTML('beforeend', next.map((p, i) => rowHtml(p, state.shown + i)).join(''));
    state.shown += next.length;
  }

  function markSelected() {
    const select = (row, selected) => {
      row.classList.toggle('is-selected', selected);
      if (row.hasAttribute('aria-selected')) row.setAttribute('aria-selected', selected);
    };
    root.querySelectorAll('.lco-row.is-selected').forEach((row) => select(row, false));
    const index = state.visible.findIndex((p) => p.slug === state.slug);
    if (index < 0) return;
    while (state.shown <= index) showMore();
    const row = els.rows.children[index];
    select(row, true);
    if (focusedRow()) return; // someone is moving through the list: leave the focus and the scrolling alone
    setCurrent(index);
    row.scrollIntoView({ block: 'nearest' });
  }

  function updateStatus(slug, status) {
    const problem = state.problems.find((p) => p.slug === slug);
    if (!problem || problem.status === 'ac') return; // never downgrade a solved problem
    problem.status = status;
    const index = state.visible.indexOf(problem);
    const row = index >= 0 && els.rows.children[index];
    if (row) {
      const focused = row === focusedRow();
      row.outerHTML = rowHtml(problem, index);
      if (focused) moveTo(index);
    }
    renderFolders();
  }

  // ---------- Reading pane ----------
  // The draft of each language. A review has its own ones, so that the earlier drafts are kept.
  const draftKey = (lang, attempt = state.attempt) => `lco:${attempt ? 'review' : 'draft'}:${state.question.titleSlug}:${lang}`;
  const timerKey = () => (state.attempt ? `review:${state.question.titleSlug}` : state.question.titleSlug);
  const snippet = (lang) => state.question.codeSnippets?.find((s) => s.langSlug === lang);
  const snippetFor = (lang) => snippet(lang)?.code ?? '';
  const loadCode = () => localStorage.getItem(draftKey(state.lang)) ?? snippetFor(state.lang);

  // Test cases for Run, per problem. Only saved while they differ from the problem's examples.
  const casesKey = () => `lco:cases:${state.question.titleSlug}`;
  const exampleCases = () => (state.question.exampleTestcases ?? '').replace(/\r\n/g, '\n');
  const loadCases = () => localStorage.getItem(casesKey()) ?? exampleCases();

  function saveCases(text) {
    if (text === exampleCases()) localStorage.removeItem(casesKey());
    else localStorage.setItem(casesKey(), text);
    $('#lco-cases-error').textContent = '';
    markCases();
  }

  function markCases() {
    const edited = $('#lco-cases').value !== exampleCases();
    $('#lco-cases-mark').textContent = t(edited ? 'casesEdited' : 'casesExamples');
    $('#lco-cases-mark').classList.toggle('is-edited', edited);
  }

  // Appends a case unless it is already there. Every case of a problem has the same number of lines.
  function withCase(cases, added) {
    const lines = (text) => text.trimEnd().split('\n').map((line) => line.trimEnd());
    const wanted = lines(added);
    if (!cases.trim()) return wanted.join('\n');
    const present = lines(cases);
    for (let i = 0; i < present.length; i += wanted.length) {
      if (wanted.every((line, j) => line === present[i + j])) return cases;
    }
    return `${cases.trimEnd()}\n${wanted.join('\n')}`;
  }

  function showCases() {
    const input = $('#lco-cases');
    if (!input) return; // locked premium question
    input.value = loadCases();
    markCases();
  }

  function openCases(open) {
    $('#lco-cases-body').hidden = !open;
    $('#lco-cases-attach').setAttribute('aria-expanded', open);
  }

  function mountEditor() {
    state.editor?.destroy();
    state.editor = null;
    const host = $('#lco-code');
    if (!host) return; // premium question without code snippets
    state.editor = globalThis.LCOEditor.create(host, {
      doc: loadCode(),
      lang: state.lang,
      dark,
      autoComplete: settings.autoComplete,
      vim: settings.vimMode,
      phrases: t('editor'),
      onQuit: () => settings.bossKey && toggleBoss(),
      onChange: (code) => localStorage.setItem(draftKey(state.lang), code),
      onSubmit: () => judge('submit'),
      onRun: () => judge('run'),
    });
  }

  // Shows the draft of that language, or its default code.
  function switchLanguage(lang) {
    state.preferredLang = state.lang = lang;
    localStorage.setItem('lco:lang', lang);
    state.editor?.open(lang, loadCode());
  }

  // A language with an earlier draft: the current one if possible.
  const earlierLang = () =>
    [state.lang, ...(state.question.codeSnippets ?? []).map((s) => s.langSlug)].find((lang) => localStorage.getItem(draftKey(lang, false)) != null);

  // The first time in each review, forget what is left of the previous one.
  function startAttempt() {
    const { titleSlug, codeSnippets } = state.question;
    if (!reviews.startAttempt(titleSlug)) return;
    for (const { langSlug } of codeSnippets ?? []) localStorage.removeItem(draftKey(langSlug));
    timer.forget(timerKey());
  }

  // review: opened from To Do
  async function openProblem(slug, { review = false } = {}) {
    if (state.view === 'calendar') showView('mail');
    state.slug = slug;
    state.attempt = review && reviews.isDue(slug);
    // replaceState, not pushState: a popstate would wake up LeetCode's own router underneath.
    history.replaceState(history.state, '', `/problems/${slug}/`);
    markSelected();
    timer.close();
    state.editor?.destroy();
    state.editor = null;
    els.read.innerHTML = ui.loading();
    try {
      const question = await api.getQuestion(slug);
      if (state.slug !== slug) return; // user moved on while loading
      state.question = question;
      if (state.attempt) startAttempt();
      renderReading();
      if (state.editor) timer.open(timerKey()); // nothing to solve in a locked premium question
    } catch (err) {
      if (state.slug === slug) els.read.innerHTML = ui.errorState(err.message);
    }
  }

  function renderReading() {
    const snippets = state.question.codeSnippets ?? [];
    state.lang = snippets.some((s) => s.langSlug === state.preferredLang)
      ? state.preferredLang
      : snippets[0]?.langSlug ?? null;
    els.read.innerHTML = ui.reading(state.question, snippets, state.lang, state.attempt && (earlierLang() ? 'restorable' : 'fresh'));
    els.read.scrollTop = 0;
    state.history = { known: new Set(), next: undefined, loading: false };
    showCases();
    mountEditor();
    renderReviews();
  }

  // Earlier submissions, newest page first. state.history.known holds the ids already on screen,
  // here or as a reply in the thread, so that nothing is listed twice.
  async function loadHistory() {
    const history = state.history; // replaced when a problem is opened
    if (history.loading) return;
    history.loading = true;
    const top = $('#lco-history-top');
    const list = $('#lco-history-list');
    const focused = top.contains(document.activeElement);
    top.innerHTML = ui.historyLoading();
    try {
      const { submissions, next } = await api.listSubmissions(state.question.titleSlug, history.next);
      const added = submissions.filter((s) => !history.known.has(s.id));
      added.forEach((s) => history.known.add(s.id));
      history.next = next;
      const isFirstPage = !list.childElementCount;
      const below = els.read.scrollHeight - els.read.scrollTop;
      list.insertAdjacentHTML('afterbegin', added.reverse().map(ui.pastSubmission).join(''));
      top.innerHTML = next ? ui.historyOlder() : list.childElementCount ? '' : ui.historyEmpty();
      if (!isFirstPage) els.read.scrollTop = els.read.scrollHeight - below; // older ones go above: stay at the same message
    } catch (err) {
      top.innerHTML = ui.historyError(err.message);
    } finally {
      history.loading = false;
    }
    if (focused) top.querySelector('button')?.focus({ preventScroll: true });
  }

  async function loadSubmission(item) {
    const body = item.querySelector('.lco-past-body');
    body.innerHTML = ui.historyLoading();
    try {
      const code = await api.getSubmissionCode(item.dataset.submission);
      if (!item.isConnected) return; // user moved on while loading
      body.innerHTML = ui.pastCode(code, snippet(item.dataset.lang)); // some old languages are no longer offered
    } catch (err) {
      body.innerHTML = ui.pastError(err.message);
    }
  }

  // Opens or closes what a row controls. Returns true if it is open now.
  function toggleRow(button, body) {
    body.hidden = !body.hidden;
    button.setAttribute('aria-expanded', !body.hidden);
    return !body.hidden;
  }

  async function judge(kind) {
    const question = state.question;
    const code = state.editor?.getValue();
    if (!question || code == null || state.busy) return;
    const cases = $('#lco-cases').value;
    if (kind === 'run' && !cases.trim()) {
      openCases(true);
      $('#lco-cases-error').textContent = t('casesEmpty');
      $('#lco-cases').scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }

    const timed = timerKey();
    const spent = timer.elapsed(); // before judging, so the queue doesn't count
    state.busy = true;
    root.classList.add('is-busy');
    const thread = $('#lco-thread');
    thread.insertAdjacentHTML('beforeend', ui.pendingCard(kind));
    const card = thread.lastElementChild;
    card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    const { known } = state.history;
    const inThread = (id) => {
      known.add(id);
      thread.parentElement?.querySelector(`[data-submission="${CSS.escape(id)}"]`)?.remove(); // listed before LeetCode answered
    };
    const show = (markup) => card.isConnected && (card.outerHTML = markup);
    try {
      const result = await api.judge(kind, question, state.lang, code, cases, (id) => kind === 'submit' && inThread(id));
      const solved = kind === 'submit' && result.status_msg === 'Accepted';
      if (solved) {
        timer.finish(timed, spent);
        reviews.accept(question.titleSlug);
      }
      show(ui.resultCard(kind, result, solved ? spent : null));
      if (kind === 'run' && result.invalid_testcase && state.question === question) openCases(true);
      if (kind === 'submit') {
        updateStatus(question.titleSlug, solved ? 'ac' : 'notac');
        renderReviews();
      }
    } catch (err) {
      show(ui.errorCard(err.message));
      if (kind === 'run' && err.refused && state.question === question) openCases(true);
    } finally {
      state.busy = false;
      root.classList.remove('is-busy');
    }
  }

  function step(delta) {
    const index = state.visible.findIndex((p) => p.slug === state.slug);
    const target = index < 0 ? state.visible[0] : state.visible[index + delta];
    if (target) openProblem(target.slug, { review: state.view === 'todo' });
  }

  function applyTheme() {
    dark = isDark();
    html.classList.toggle('lco-dark', dark);
    writeBootCache();
    renderThemeButton();
    if (state.editor) mountEditor(); // the draft is saved on every keystroke, so nothing is lost
  }

  function renderThemeButton() {
    els.themeBtn.innerHTML = ui.themeIcon(dark);
    els.themeBtn.title = t(dark ? 'toLight' : 'toDark');
  }

  // Runs every second: update in place, since replacing the button mid-click would swallow the click.
  function renderTimer(time) {
    els.timer.hidden = !time;
    if (!time) return;
    els.timerText.textContent = ui.duration(time.ms);
    els.timer.classList.toggle('is-paused', !time.running);
    els.timerToggle.title = t(time.running ? 'pauseTimer' : 'resumeTimer');
  }

  function renderToggles() {
    root.querySelectorAll('[data-setting]').forEach((b) => b.setAttribute('aria-pressed', settings[b.dataset.setting]));
  }

  function toggleBoss() {
    document.activeElement?.blur(); // nothing typed while hidden may end up in the draft
    timer.setAway(html.classList.toggle('lco-boss'));
  }

  function showTab(name) {
    root.querySelectorAll('.lco-tab').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.tab === name));
    root.querySelectorAll('.lco-ribbon').forEach((r) => r.classList.toggle('is-active', r.dataset.panel === name));
  }

  function toggleGroup(key) {
    if (!state.collapsed.delete(key)) state.collapsed.add(key);
    localStorage.setItem('lco:collapsed', JSON.stringify([...state.collapsed]));
    renderFolders();
  }

  function applyFilters() {
    localStorage.setItem('lco:filters', JSON.stringify(state.filters));
    renderList();
    markSelected();
  }

  function renderFilterMenu() {
    const scroll = els.filterMenu.querySelector('.lco-chips')?.scrollTop ?? 0;
    els.filterMenu.innerHTML = ui.filterMenu(state.filters, state.tagCounts.map(([slug]) => [slug, state.tags.names[slug]]), openList()?.kind === 'plan');
    const chips = els.filterMenu.querySelector('.lco-chips');
    if (chips) chips.scrollTop = scroll;
  }

  // Returns true if it actually closed something (lets Esc close the menu before acting as boss key).
  function closeFilterMenu() {
    return els.filterMenu.classList.contains('is-open') && !els.filterMenu.classList.remove('is-open');
  }

  // ---------- Actions & events ----------
  // The buttons are in a row of To Do, or on the open problem.
  const reviewOf = (button) => button.closest('[data-slug]')?.dataset.slug ?? state.question.titleSlug;

  const actions = {
    random() {
      if (state.view !== 'mail') showView('mail');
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
      renderFilterMenu();
      els.filterMenu.classList.add('is-open');
    },
    clearFilters() {
      state.filters = { ...DEFAULT_FILTERS, difficulty: [], tags: [] };
      renderFilterMenu();
      applyFilters();
    },
    daily() {
      if (state.daily) openProblem(state.daily.slug);
    },
    toggleTopics(button) {
      toggleRow(button, $('#lco-topics'));
    },
    toggleHint(button) {
      toggleRow(button, els.read.querySelector(`[data-hint-body="${button.dataset.hint}"]`));
    },
    loadLists,
    loadPlans,
    loadList: () => loadList(openList()),
    loadMonth: () => loadMonth(state.calendar.month),
    // Checking the box again right away continues the schedule: a slip must not cost the progress.
    toggleReview() {
      const slug = state.question.titleSlug;
      const entry = reviews.get(slug);
      if (entry) reviews.remove(slug);
      else reviews.add(slug, state.unchecked?.slug === slug ? state.unchecked.entry : undefined);
      state.unchecked = entry && { slug, entry };
      renderReviews();
    },
    addReview() {
      reviews.add(state.question.titleSlug);
      renderReviews();
    },
    postponeReview(button) {
      reviews.postpone(reviewOf(button));
      renderReviews();
    },
    removeReview(button) {
      reviews.remove(reviewOf(button));
      renderReviews();
    },
    // Leaves the attempt as it is: opening the problem from To Do continues it.
    restoreDraft() {
      const lang = earlierLang();
      state.attempt = false;
      $('#lco-attempt').remove();
      $('#lco-lang').value = lang;
      switchLanguage(lang);
      timer.open(timerKey());
    },
    toggleHistory(button) {
      if (toggleRow(button, $('#lco-history-body')) && state.history.next === undefined) loadHistory();
    },
    loadHistory: () => loadHistory(),
    toggleSubmission(button) {
      const item = button.closest('[data-submission]');
      const body = item.querySelector('.lco-past-body');
      if (toggleRow(button, body) && !body.childElementCount) loadSubmission(item);
    },
    loadSubmission: (button) => loadSubmission(button.closest('[data-submission]')),
    useCode(button) {
      const { lang } = button.closest('[data-submission]').dataset;
      // The editor only knows \n, so other line ends would look like a difference.
      const code = button.parentElement.querySelector('pre').textContent.replace(/\r\n?/g, '\n');
      const draft = localStorage.getItem(draftKey(lang));
      if (draft != null && draft !== code && !confirm(t('confirmUseCode', snippet(lang).lang))) return;
      localStorage.setItem(draftKey(lang), code);
      if (lang === state.lang) {
        state.editor?.setValue(code); // the same draft, so undo can bring back what it replaces
      } else {
        $('#lco-lang').value = lang;
        switchLanguage(lang);
      }
      actions.reply();
    },
    toggleTags() {
      state.showAllTags = !state.showAllTags;
      localStorage.setItem('lco:allTags', state.showAllTags ? '1' : '0');
      renderFolders();
    },
    toggleFolders() {
      const hidden = root.classList.toggle('is-folders-hidden');
      localStorage.setItem('lco:foldersHidden', hidden ? '1' : '0');
    },
    toggleAutoComplete: () => Settings.save({ autoComplete: !settings.autoComplete }),
    toggleVim: () => Settings.save({ vimMode: !settings.vimMode }),
    toggleTheme() {
      // An explicit choice from here; "Follow the system" stays available in the toolbar popup.
      Settings.save({ theme: dark ? 'light' : 'dark' }); // onChange applies it, in every open tab
    },
    toggleTimer: () => timer.toggle(),
    resetTimer() {
      if (confirm(t('confirmResetTimer'))) timer.reset();
    },
    prev: () => step(-1),
    next: () => step(1),
    toggleCases: () => openCases($('#lco-cases-body').hidden),
    restoreCases() {
      $('#lco-cases').value = exampleCases();
      saveCases(exampleCases());
    },
    addCase(button) {
      const input = $('#lco-cases');
      const cases = withCase(input.value, button.dataset.case);
      if (cases !== input.value) saveCases((input.value = cases));
      button.querySelector('span').textContent = t('caseAdded');
    },
    discard() {
      if (!state.editor || !confirm(t('confirmDiscard'))) return;
      localStorage.removeItem(draftKey(state.lang));
      state.editor.setValue(loadCode());
    },
  };

  root.addEventListener('click', (e) => {
    if (!e.target.closest('.lco-filter')) closeFilterMenu();
    const target = e.target.closest('[data-folder], [data-group], [data-tab], [data-view], [data-month], [data-challenge], [data-slug], [data-action]');
    if (!target) return;
    if (target.dataset.folder) {
      state.folder = target.dataset.folder;
      showView('mail');
      if (openList()) loadList(openList()); // before the ones still waiting, or again after a failure
    } else if (target.dataset.view) {
      showView(target.dataset.view);
    } else if (target.dataset.month) {
      if (target.dataset.month === 'today') loadMonth(null);
      else stepMonth(Number(target.dataset.month));
    } else if (target.dataset.challenge) {
      showView('mail');
      openProblem(target.dataset.challenge);
    } else if (target.dataset.group) {
      toggleGroup(target.dataset.group);
    } else if (target.dataset.tab) {
      showTab(target.dataset.tab);
    } else if (target.dataset.slug) {
      openProblem(target.dataset.slug, { review: state.view === 'todo' });
    } else {
      actions[target.dataset.action]?.(target);
    }
  });

  let searchTimer;
  root.addEventListener('input', (e) => {
    if (e.target.id === 'lco-cases') saveCases(e.target.value);
    if (e.target.id === 'lco-search') {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.query = e.target.value;
        if (state.view === 'calendar') showView('mail'); // where the matches are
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
      } else if (filterKey === 'tags') {
        f.tags = [...els.filterMenu.querySelectorAll('[data-filter="tags"]:checked')].map((i) => i.value);
      } else if (filterKey === 'hidePaid') {
        f.hidePaid = e.target.checked;
      } else {
        f[filterKey] = e.target.value;
      }
      applyFilters();
      return;
    }
    if (e.target.id !== 'lco-lang') return;
    switchLanguage(e.target.value);
  });

  root.addEventListener('keydown', (e) => {
    e.stopPropagation(); // keep LeetCode's global shortcuts out of our UI
    // The editor has these two shortcuts itself; give them to the test cases as well.
    const kind = { Enter: 'submit', "'": 'run' }[e.key];
    if (e.target.id === 'lco-cases' && kind && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      judge(kind);
    }
  });

  // Only for a row itself, not for the buttons in it.
  els.rows.addEventListener('keydown', (e) => {
    if (!e.target.matches('.lco-row') || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const target = { ArrowUp: state.current - 1, ArrowDown: state.current + 1, Home: 0, End: state.visible.length - 1 }[e.key];
    if (target !== undefined) moveTo(target);
    else if (e.key === 'Enter') e.target.click();
    else return;
    e.preventDefault();
  });
  // Also when a row gets the focus from a click.
  els.rows.addEventListener('focusin', (e) => {
    const index = [...els.rows.children].indexOf(e.target.closest('.lco-row'));
    if (index >= 0 && index !== state.current) setCurrent(index);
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
        if (html.classList.contains('lco-boss')) return toggleBoss(); // hidden: Esc always brings it back
        if (closeFilterMenu()) return;
        const active = document.activeElement;
        // In Vim, Esc always belongs to the editor; ":q" is the boss key there.
        if (settings.vimMode && active?.closest?.('.cm-editor')) return;
        // Let the editor close its own search panel / suggestion list first, like VS Code.
        if (active?.closest?.('.cm-editor')?.querySelector('.cm-panels, .cm-tooltip-autocomplete')) return;
        if (active && root.contains(active) && (active.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName))) {
          active.blur(); // first Esc leaves the editor, second one hides
          return;
        }
        toggleBoss();
      },
      true,
    );
  }

  // ---------- Boot ----------
  renderThemeButton();
  renderToggles();
  renderFolders();
  els.title.textContent = t('inbox');
  els.rows.innerHTML = `<li class="lco-list-state">${ui.loading()}</li>`;
  if (state.slug) openProblem(state.slug);
  else els.read.innerHTML = ui.empty();

  // Reviews may become due overnight, or change in another tab.
  renderReviews();
  document.addEventListener('visibilitychange', () => document.hidden || renderReviews());

  // Lists, study plans, tags and the daily challenge are extras: the inbox works without them.
  loadLists();
  loadPlans();
  const tagsReady = loadTags().catch((err) => console.warn('[LeetCode Outlook] tags:', err));
  const dailyReady = api.getDaily().then(
    (daily) => (state.daily = daily),
    (err) => console.warn('[LeetCode Outlook] daily:', err),
  );

  try {
    state.problems = (await api.listProblems()).map((p) => ({ ...p, tags: [] }));
  } catch (err) {
    els.rows.innerHTML = `<li class="lco-list-state">${ui.errorState(err.message)}</li>`;
    return;
  }
  await dailyReady; // a single small request; the daily flag should be there on the first paint
  attachTags();
  renderFolders();
  renderList();
  markSelected();
  renderReviews(); // now it is known which problems are solved
  if (state.view === 'calendar') renderCalendar();

  tagsReady.then(() => {
    if (!state.tags) return;
    attachTags();
    renderFolders();
    renderList();
    markSelected();
    if (els.filterMenu.classList.contains('is-open')) renderFilterMenu();
  });

  // ---------- Tags (cached: they change rarely, and a full fetch is ~45 requests) ----------
  async function loadTags() {
    const KEY = 'lco:tags';
    const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
    let cached = null;
    try {
      cached = JSON.parse(localStorage.getItem(KEY));
    } catch {
      // Corrupted cache: refetch.
    }
    if (cached?.bySlug && Date.now() - cached.at < MAX_AGE_MS) {
      state.tags = cached;
      return;
    }
    const tags = await api.listTags();
    state.tags = tags;
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...tags, at: Date.now() }));
    } catch {
      // Quota exceeded: keep it in memory for this visit.
    }
  }

  function attachTags() {
    if (!state.tags || !state.problems.length) return;
    const counts = {};
    for (const p of state.problems) {
      p.tags = state.tags.bySlug[p.slug] ?? [];
      for (const tag of p.tags) counts[tag] = (counts[tag] ?? 0) + 1;
    }
    state.tagCounts = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }

  // ---------- Tab disguise ----------
  function disguiseTab() {
    const TITLE = t('pageTitle');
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
