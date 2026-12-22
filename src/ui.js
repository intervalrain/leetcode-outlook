'use strict';

// Pure render functions: data in, HTML string out. No state, no events.
globalThis.LCOUi = (() => {
  const { t } = globalThis.LCOI18n;
  const ICONS = {
    grid: '<path d="M5 5h2v2H5zM11 5h2v2h-2zM17 5h2v2h-2zM5 11h2v2H5zM11 11h2v2h-2zM17 11h2v2h-2zM5 17h2v2H5zM11 17h2v2h-2zM17 17h2v2h-2z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.6c2.6.2 4.6 2 5.4 4.9"/>',
    todo: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
    inbox: '<path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 13h5l1 3h6l1-3h5"/>',
    unread: '<rect x="3" y="6" width="15" height="13" rx="2"/><path d="m3 8 7.5 5L18 8"/><circle cx="19" cy="5" r="2.5"/>',
    draft: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    sent: '<path d="M3 11 21 3l-6 18-3-8z"/><path d="m12 13 9-10"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    reply: '<path d="M10 7 4 12l6 5"/><path d="M4 12h10a6 6 0 0 1 6 6v1"/>',
    play: '<path d="M7 5v14l12-7z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5"/><path d="M4 4v4.5h4.5"/>',
    trash: '<path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    new: '<path d="M12 5v14M5 12h14"/>',
    filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    pane: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14"/>',
    suggest: '<path d="M4 6h16M4 11h9M4 16h6"/><path d="m17 12 1.2 2.8L21 16l-2.8 1.2L17 20l-1.2-2.8L13 16l2.8-1.2z"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>',
    attach: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4.5L17 13H5"/>',
    tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  };

  const icon = (name) => `<svg class="lco-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  const esc = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // FNV-1a, so similar slugs still get visibly different avatar colours.
  const hue = (text) =>
    [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 360;
  const initials = (title) =>
    title.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const avatar = (text, seed = text) => `<span class="lco-avatar" style="--hue:${hue(seed)}">${esc(text)}</span>`;
  // day: '2026-12-31', in the user's time zone
  const date = (day) => new Date(`${day}T00:00`).toLocaleDateString(t('locale'), { dateStyle: 'medium' });
  const now = () => new Date().toLocaleTimeString(t('locale'), { hour: '2-digit', minute: '2-digit' });
  // 754000 -> "12:34", from one hour on "1:02:03"
  function duration(ms) {
    const total = Math.floor(ms / 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const hours = Math.floor(total / 3600);
    const rest = `${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
    return hours ? `${hours}:${rest}` : rest;
  }
  const STATUS_TEXT = { ac: 'statusReplied', notac: 'statusDraft' };

  // Problem statements come from LeetCode itself, but strip anything executable anyway.
  function sanitize(html) {
    const doc = new DOMParser().parseFromString(html ?? '', 'text/html');
    doc.querySelectorAll('script, style, iframe, object, embed, link, meta').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((el) => {
      for (const { name, value } of [...el.attributes]) {
        if (/^on/i.test(name) || /^\s*javascript:/i.test(value)) el.removeAttribute(name);
      }
    });
    return doc.body.innerHTML;
  }

  const shell = () => `
    <header class="lco-top">
      <button class="lco-top-btn" title="${t('decoration', t('apps'))}">${icon('grid')}</button>
      <span class="lco-brand">Outlook</span>
      <label class="lco-search">${icon('search')}<input id="lco-search" type="search" placeholder="${t('search')}" autocomplete="off"></label>
      <div class="lco-top-right">
        <button class="lco-top-btn" id="lco-theme-btn" data-action="toggleTheme"></button>
        <button class="lco-top-btn" data-tab="view" title="${t('settingsTitle')}" aria-label="${t('settings')}">${icon('settings')}</button>
        <span class="lco-avatar lco-avatar-me">${t('me')}</span>
      </div>
    </header>
    <nav class="lco-rail">
      <button class="is-active" data-view="mail" title="${t('mailTitle')}" aria-label="${t('mail')}">${icon('mail')}</button>
      <button data-view="calendar" title="${t('calendarTitle')}" aria-label="${t('calendar')}">${icon('calendar')}</button>
      <button title="${t('decoration', t('people'))}">${icon('people')}</button>
      <button data-view="todo" title="${t('todoTitle')}" aria-label="${t('todo')}" id="lco-todo-btn">${icon('todo')}<span class="lco-rail-count" id="lco-todo-count"></span></button>
    </nav>
    <div class="lco-tabs">
      <button class="lco-menu-btn" data-action="toggleFolders" title="${t('toggleFoldersTitle')}" aria-label="${t('toggleFoldersTitle')}">${icon('menu')}</button>
      <button class="lco-tab is-active" data-tab="home" title="${t('homeTitle')}">${t('home')}</button>
      <button class="lco-tab" data-tab="view" title="${t('viewTitle')}">${t('view')}</button>
      <button class="lco-tab" data-tab="help" title="${t('helpTitle')}">${t('help')}</button>
      <div class="lco-timer" id="lco-timer" hidden>
        <button id="lco-timer-toggle" data-action="toggleTimer">${icon('pause')}${icon('play')}<span id="lco-timer-text"></span></button>
        <button data-action="resetTimer" title="${t('resetTimer')}" aria-label="${t('resetTimer')}">${icon('reset')}</button>
      </div>
    </div>
    <div class="lco-ribbon is-active" data-panel="home">
      <button class="lco-primary" data-action="random" title="${t('newMailTitle')}">${icon('new')}${t('newMail')}</button>
      <span class="lco-sep"></span>
      <button data-action="daily" title="${t('dailyTitle')}">${icon('flag')}${t('daily')}</button>
      <span class="lco-sep"></span>
      <button data-action="reply" title="${t('replyTitle')}">${icon('reply')}${t('reply')}</button>
      <button data-action="run" title="${t('runTitle')}">${icon('play')}${t('run')}</button>
      <button data-action="submit" title="${t('submitTitle')}">${icon('sent')}${t('submit')}</button>
      <span class="lco-sep"></span>
      <button data-action="prev" title="${t('previousTitle')}">${icon('up')}${t('previous')}</button>
      <button data-action="next" title="${t('nextTitle')}">${icon('down')}${t('next')}</button>
    </div>
    <div class="lco-ribbon" data-panel="view">
      <button data-action="toggleFolders" title="${t('toggleFoldersTitle')}">${icon('pane')}${t('folderPane')}</button>
      <button data-action="toggleTheme" title="${t('toggleThemeTitle')}">${icon('moon')}${t('darkOrLight')}</button>
      <span class="lco-sep"></span>
      <button data-action="toggleAutoComplete" data-setting="autoComplete" title="${t('autoCompleteTitle')}">${icon('suggest')}${t('autoComplete')}</button>
      <button data-action="toggleVim" data-setting="vimMode" title="${t('vimModeTitle')}">${icon('keyboard')}${t('vimMode')}</button>
    </div>
    <div class="lco-ribbon lco-help" data-panel="help">
      <span><kbd>Ctrl+Enter</kbd>${t('submit')}</span><span><kbd>Ctrl+'</kbd>${t('run')}</span><span><kbd>Ctrl+F</kbd>${t('helpFind')}</span>
      <span><kbd>Ctrl+Space</kbd>${t('helpSuggest')}</span><span><kbd>Esc</kbd>${t('helpEscape')}</span><span><kbd>:q</kbd>${t('helpQuit')}</span>
    </div>
    <div class="lco-main">
      <nav class="lco-folders" id="lco-folders"></nav>
      <section class="lco-list">
        <div class="lco-list-head">
          <span id="lco-folder-title"></span><span id="lco-list-count"></span>
          <div class="lco-filter">
            <button class="lco-filter-btn" id="lco-filter-btn" data-action="toggleFilter" title="${t('filterAndSortTitle')}" aria-label="${t('filterAndSort')}">
              <span class="lco-filter-badge" id="lco-filter-badge"></span>${icon('filter')}
            </button>
            <div class="lco-filter-menu" id="lco-filter-menu"></div>
          </div>
        </div>
        <ul class="lco-rows" id="lco-rows"></ul>
      </section>
      <article class="lco-read" id="lco-read"></article>
      <section class="lco-calendar" id="lco-calendar"></section>
    </div>
    <div class="lco-boss">${icon('inbox')}<p>${t('nothingHere')}</p><small>${t('nothingToShow')}</small></div>`;

  const folders = (groups, activeKey) =>
    groups
      .map(
        (group) => `
      <button class="lco-folder-group" data-group="${esc(group.key)}" aria-expanded="${!group.collapsed}">${icon(group.collapsed ? 'right' : 'down')}${esc(group.title)}</button>
      ${group.collapsed ? '' : group.items
        .map(
          (f) => `
        <button class="lco-folder ${f.key === activeKey ? 'is-active' : ''}" data-folder="${esc(f.key)}" title="${esc(f.title)}">
          ${icon(f.icon)}<span class="lco-folder-name">${esc(f.name)}</span><span class="lco-count">${f.count || ''}</span>
        </button>`,
        )
        .join('')}
      ${group.more && !group.collapsed ? `<button class="lco-folder lco-folder-more" data-action="${group.more.action}" title="${t('moreTagsTitle')}">${esc(group.more.label)}</button>` : ''}
      ${group.error && !group.collapsed ? `<div class="lco-folder-error">${group.error}</div>` : ''}
      ${group.link && !group.collapsed ? `<a class="lco-folder-link" href="${group.link.href}" target="_blank" rel="noopener" title="${esc(group.link.title)}">${esc(group.link.label)}</a>` : ''}`,
      )
      .join('');

  // opts: { selected, daily, review: due date in To Do, position, total, current: the row that Tab reaches }
  function row(p, { selected = false, daily = false, review = null, position = 1, total = 1, current = false } = {}) {
    const status = review ? t('reviewDueSince', date(review)) : t(STATUS_TEXT[p.status] ?? 'statusUnread');
    const label = [p.title, `#${p.id}`, p.difficulty, status, daily && t('daily'), p.paid && 'Premium'].filter(Boolean).join(', ');
    // An option may not contain buttons, so the rows of To Do are plain list items.
    return `
    <li role="${review ? 'listitem' : 'option'}" tabindex="${current ? 0 : -1}" aria-label="${esc(label)}" aria-setsize="${total}" aria-posinset="${position}" ${review ? '' : `aria-selected="${selected}"`} class="lco-row ${p.status !== 'ac' ? 'is-unread' : ''} ${selected ? 'is-selected' : ''} ${daily ? 'is-flagged' : ''}" data-slug="${esc(p.slug)}">
      ${avatar(initials(p.title), p.slug)}
      <div class="lco-row-main">
        <div class="lco-row-line">
          <span class="lco-from">LeetCode #${esc(p.id)}</span>
          <span class="lco-meta">${daily ? `<span class="lco-flag" title="${t('daily')}">${icon('flag')}</span>` : ''}${p.paid ? icon('lock') : ''}${esc(p.difficulty)}</span>
        </div>
        <div class="lco-subject">${esc(p.title)}</div>
        <div class="lco-preview">${review ? status : t('preview', status, (p.acRate * 100).toFixed(1))}</div>
        ${review ? `<div class="lco-review">${reviewButtons(true)}</div>` : ''}
      </div>
    </li>`;
  }

  const attemptNote = (attempt) => `
    <div class="lco-attempt" id="lco-attempt">
      <span>${t(attempt === 'restorable' ? 'attemptKeepsDraft' : 'attemptNote')}</span>
      ${attempt === 'restorable' ? `<button class="lco-secondary" data-action="restoreDraft" title="${t('restoreDraftTitle')}">${icon('reset')}${t('restoreDraft')}</button>` : ''}
    </div>`;

  const compose = (q, snippets, lang, attempt) => `
    <div class="lco-card lco-compose">
      ${attempt ? attemptNote(attempt) : ''}
      <div class="lco-compose-bar">
        <button class="lco-primary" data-action="submit" title="${t('submitTitle')}">${icon('sent')}${t('submit')}</button>
        <button class="lco-secondary" data-action="run" title="${t('runTitle')}">${icon('play')}${t('run')}</button>
        <select id="lco-lang" title="${t('language')}">
          ${snippets.map((s) => `<option value="${esc(s.langSlug)}" ${s.langSlug === lang ? 'selected' : ''}>${esc(s.lang)}</option>`).join('')}
        </select>
        <button class="lco-ghost" data-action="discard" title="${t('discard')}" aria-label="${t('discard')}">${icon('trash')}</button>
      </div>
      <div class="lco-field"><span class="lco-field-name">${t('toField')}</span><span class="lco-pill">${avatar('J', 'submit')}LeetCode Judge</span></div>
      <div class="lco-field">RE: ${esc(q.title)}</div>
      <button class="lco-attach" id="lco-cases-attach" data-action="toggleCases" title="${t('testCasesTitle')}" aria-expanded="false" aria-controls="lco-cases-body">
        ${icon('attach')}<span><b>${t('testCases')}.txt</b><small id="lco-cases-mark"></small></span>
      </button>
      <div id="lco-cases-body" class="lco-cases-body" hidden>
        <div class="lco-cases-head">
          <label for="lco-cases">${t('testCases')}</label><span id="lco-cases-note">${t('testCasesNote')}</span>
          <button class="lco-secondary" data-action="restoreCases" title="${t('restoreCasesTitle')}">${icon('reset')}${t('restoreCases')}</button>
        </div>
        <textarea id="lco-cases" class="lco-cases" rows="5" spellcheck="false" autocapitalize="off" aria-describedby="lco-cases-note lco-cases-error"></textarea>
        <p id="lco-cases-error" class="lco-cases-error" role="alert"></p>
      </div>
      <div id="lco-code" class="lco-code"></div>
    </div>`;

  // LeetCode's hints as attachments: closed at first, so nothing is given away.
  const attachments = (hints) =>
    hints.length
      ? `<div class="lco-attachments">${hints
          .map(
            (_, i) => `
        <button class="lco-attach" data-action="toggleHint" data-hint="${i}" title="${t('hintTitle')}" aria-expanded="false">
          ${icon('attach')}<span><b>${t('hint', i + 1)}.txt</b><small>${i + 1} / ${hints.length}</small></span>
        </button>`,
          )
          .join('')}</div>
      ${hints.map((hint, i) => `<div class="lco-mail-body lco-hint-body" data-hint-body="${i}" hidden><b>${t('hint', i + 1)}</b><div>${sanitize(hint)}</div></div>`).join('')}`
      : '';

  // Earlier submissions: one closed row. Nothing is loaded until it is opened.
  const history = () => `
    <section class="lco-card lco-history">
      <button class="lco-history-row" data-action="toggleHistory" title="${t('historyTitle')}" aria-expanded="false" aria-controls="lco-history-body">
        ${icon('right')}<span>${t('history')}</span>
      </button>
      <div id="lco-history-body" hidden><div id="lco-history-top"></div><div id="lco-history-list"></div></div>
    </section>`;

  const historyLoading = () => `<p class="lco-history-note"><span class="lco-spinner lco-spinner-sm"></span>${t('historyLoading')}</p>`;
  const historyEmpty = () => `<p class="lco-history-note">${t('historyEmpty')}</p>`;
  const historyOlder = () => `<button class="lco-secondary" data-action="loadHistory" title="${t('historyOlderTitle')}">${icon('up')}${t('historyOlder')}</button>`;
  const retry = (action, summary, message) => `
    <p class="lco-history-note is-bad" role="alert">${esc(summary)} ${esc(message)}</p>
    <button class="lco-secondary" data-action="${action}" title="${t('retryTitle')}">${icon('reset')}${t('retry')}</button>`;
  const listsError = (message) => retry('loadLists', t('listsFailed'), message);
  const plansError = (message) => retry('loadPlans', t('plansFailed'), message);
  const listError = (summary, message) => `<div class="lco-list-error">${retry('loadList', summary, message)}</div>`;
  const historyError = (message) => retry('loadHistory', t('historyFailed'), message);

  function pastSubmission(s) {
    const ok = s.statusDisplay === 'Accepted';
    const facts = [s.langName, ok && s.runtime, ok && s.memory].filter(Boolean);
    const date = new Date(Number(s.timestamp) * 1000).toLocaleString(t('locale'), { dateStyle: 'medium', timeStyle: 'short' });
    return `
      <article class="lco-past" data-submission="${esc(s.id)}" data-lang="${esc(s.lang)}">
        <button class="lco-past-head" data-action="toggleSubmission" title="${t('pastTitle')}" aria-expanded="false">
          ${avatar('J', 'submit')}
          <span class="lco-past-text"><b class="${s.statusDisplay ? (ok ? 'is-ok' : 'is-bad') : ''}">${esc(s.statusDisplay || t('judging'))}</b><small>${facts.map(esc).join(' · ')}</small></span>
          <time class="lco-card-meta">${esc(date)}</time>
        </button>
        <div class="lco-past-body" hidden></div>
      </article>`;
  }
  // The line break after <pre> is dropped by HTML. Without it, a code that starts with one would lose it.
  const pastCode = (code, usable) => `
    <pre class="lco-pre">
${esc(code)}</pre>
    ${usable ? `<button class="lco-secondary" data-action="useCode" title="${t('useCodeTitle')}">${icon('reply')}${t('useCode')}</button>` : ''}`;
  const pastError = (message) => retry('loadSubmission', t('pastFailed'), message);

  // attempt: 'fresh' in a review, 'restorable' if there is also an earlier draft.
  const reading = (q, snippets, lang, attempt) => `
    <div class="lco-card lco-read-head">
      <div class="lco-read-title">
        <h1 class="lco-read-subject">${esc(q.title)}</h1>
        <span class="lco-review-check" id="lco-review-check"></span>
        ${q.topicTags?.length ? `<button class="lco-ghost" data-action="toggleTopics" title="${t('topicsTitle')}" aria-label="${t('topics')}" aria-expanded="false">${icon('more')}</button>` : ''}
      </div>
      <div class="lco-review" id="lco-review-date"></div>
      <div class="lco-tags" id="lco-topics" hidden>${(q.topicTags ?? []).map((tag) => `<span class="lco-tag">${esc(tag.name)}</span>`).join('')}</div>
    </div>
    <div class="lco-card">
      <div class="lco-card-head">
        ${avatar('LC', 'leetcode')}
        <div><div class="lco-sender">${t('sender')}</div><div class="lco-to">${t('toMe')}</div></div>
        <div class="lco-card-side">
          <div class="lco-card-actions">
            <button data-action="reply" title="${t('replyTitle')}" aria-label="${t('reply')}">${icon('reply')}</button>
            <button data-action="run" title="${t('runTitle')}" aria-label="${t('run')}">${icon('play')}</button>
            <button data-action="submit" title="${t('submitTitle')}" aria-label="${t('submit')}">${icon('sent')}</button>
          </div>
          <div class="lco-card-meta">#${esc(q.questionFrontendId)} · ${esc(q.difficulty)}</div>
        </div>
      </div>
      ${attachments(q.hints ?? [])}
      <div class="lco-mail-body">${q.content ? sanitize(q.content) : `<p>${t('premiumOnly')}</p>`}</div>
    </div>
    ${history()}
    <div id="lco-thread"></div>
    ${snippets.length ? compose(q, snippets, lang, attempt) : ''}`;

  const judgeHead = (kind, status = now()) => `
    <div class="lco-card-head">
      ${avatar('J', kind)}
      <div><div class="lco-sender">LeetCode Judge</div><div class="lco-to">${t(kind === 'run' ? 'replyToRun' : 'replyToSubmit')}</div></div>
      <div class="lco-card-meta">${status}</div>
    </div>`;

  const pendingCard = (kind) => `
    <div class="lco-card lco-result">${judgeHead(kind, '<span class="lco-spinner lco-spinner-sm"></span>')}
      <div class="lco-result-status">${t(kind === 'run' ? 'running' : 'judging')}</div>
    </div>`;

  // solveMs: time spent on the problem, given only when this submission solved it.
  function resultCard(kind, r, solveMs = null) {
    const verdict = r.status_msg ?? 'Unknown';
    const ok = verdict === 'Accepted' && r.correct_answer !== false;
    // LeetCode reports bad input as a runtime error with this flag; the message is in full_runtime_error.
    const summary = r.invalid_testcase ? t('casesRejected') : kind === 'run' && verdict === 'Accepted' ? t(r.correct_answer ? 'outputMatches' : 'outputDiffers') : verdict;
    const beats = (v) => (typeof v === 'number' ? t('beats', v.toFixed(1)) : '');
    const joinLines = (v) => (Array.isArray(v) ? v.filter((x) => x !== '').join('\n') : v);

    const facts = [
      [t('solveTime'), solveMs != null && duration(solveMs)],
      [t('runtime'), r.status_runtime && r.status_runtime + beats(r.runtime_percentile)],
      [t('memory'), r.status_memory && r.status_memory + beats(r.memory_percentile)],
      [t('passedCases'), r.total_correct != null && r.total_testcases && `${r.total_correct} / ${r.total_testcases}`],
    ].filter(([, v]) => v);
    const blocks = [
      [t('compileError'), r.full_compile_error || r.compile_error],
      [t('runtimeError'), r.full_runtime_error || r.runtime_error],
      [t('lastCase'), r.last_testcase],
      [t('yourOutput'), r.code_answer ?? r.code_output],
      [t('expectedOutput'), r.expected_code_answer ?? r.expected_output],
      [t('stdout'), r.std_output_list ?? r.std_output],
    ]
      .map(([k, v]) => [k, joinLines(v)])
      .filter(([, v]) => v);

    const failedCase = kind === 'submit' && !ok && !(r.full_compile_error || r.compile_error) && r.last_testcase;

    return `
      <div class="lco-card lco-result">${judgeHead(kind)}
        <div class="lco-result-status ${ok ? 'is-ok' : 'is-bad'}">${esc(summary)}</div>
        ${facts.length ? `<dl class="lco-kv">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
        ${blocks.map(([k, v]) => `<div class="lco-label">${k}</div><pre class="lco-pre">${esc(v)}</pre>`).join('')}
        ${failedCase ? `<button class="lco-secondary lco-add-case" data-action="addCase" title="${t('addCaseTitle')}" data-case="${esc(failedCase)}">${icon('new')}<span>${t('addCase')}</span></button>` : ''}
        ${kind === 'submit' && ok ? '<div class="lco-review" data-review></div>' : ''}
      </div>`;
  }

  const errorCard = (message) => `
    <div class="lco-card lco-result">${judgeHead('error')}
      <div class="lco-result-status is-bad">${t('cannotDeliver')}</div><p class="lco-error">${esc(message)}</p>
    </div>`;

  const state = (iconName, title, detail = '') =>
    `<div class="lco-empty">${icon(iconName)}<p>${esc(title)}</p><small>${esc(detail)}</small></div>`;
  const empty = () => state('mail', t('selectItem'), t('nothingSelected'));
  const emptyTodo = () => state('todo', t('todoEmpty'), t('todoEmptyNote'));
  const emptyList = () => state('inbox', t('nothingHere'), t('noMatches'));
  const lockedPlan = () => state('lock', t('planLocked'), t('planLockedNote'));
  const errorState = (message) => state('mail', t('cannotLoad'), message);
  const loading = () => '<div class="lco-empty"><span class="lco-spinner"></span></div>';

  const postponeButton = () => `<button class="lco-secondary" data-action="postponeReview" title="${t('postponeReviewTitle')}">${t('postponeReview')}</button>`;
  const reviewButtons = (due) => `
    ${due ? postponeButton() : ''}
    <button class="lco-secondary" data-action="removeReview" title="${t('removeReviewTitle')}">${t('removeReview')}</button>`;

  // In the reply to a submission. entry: the scheduled review of the open problem, or null.
  const review = (entry, due) =>
    entry
      ? `<span>${due ? t('reviewDue') : t('nextReview', date(entry.due))}</span>${reviewButtons(due)}`
      : `<button class="lco-secondary" data-action="addReview" title="${t('addReviewTitle')}">${icon('todo')}${t('addReview')}</button>`;

  // At the title: a checkbox, and below it the date of a scheduled review.
  const reviewCheck = (entry) =>
    `<input type="checkbox" data-action="toggleReview" title="${t(entry ? 'removeReviewTitle' : 'addReviewTitle')}" aria-label="${t('inTodo')}" ${entry ? 'checked' : ''}>`;
  const reviewDate = (entry, due) => `
    <span>${due ? t('reviewDue') : t('nextReview', date(entry.due))}</span>${due ? postponeButton() : ''}`;

  // month: '2026-12'. days: undefined while loading. status(day): 'completed' | 'solved' | 'missed' | 'open'
  const CALENDAR_ICONS = { completed: 'todo', solved: 'reply', missed: 'flag', open: 'mail' };
  function calendar({ month, first, today, days, error, status }) {
    const [year, number] = month.split('-').map(Number);
    const name = new Date(year, number - 1, 1).toLocaleDateString(t('locale'), { year: 'numeric', month: 'long' });
    const weekday = (i) => new Date(2023, 0, 1 + i).toLocaleDateString(t('locale'), { weekday: 'short' }); // a Sunday
    const byDate = new Map(days?.map((d) => [d.date, d]));
    const cell = (n) => {
      if (n < 1 || n > new Date(year, number, 0).getDate()) return '<td></td>';
      const date = `${month}-${String(n).padStart(2, '0')}`;
      const day = byDate.get(date);
      const state = day && status(day);
      return `
        <td class="${date === today ? 'is-today' : ''}">
          <div class="lco-day"><time datetime="${date}">${n}</time>${date === today ? `<b>${t('today')}</b>` : ''}</div>
          ${day ? `<button class="lco-event is-${state}" data-challenge="${esc(day.slug)}" title="${esc(t('challengeTitle', day.title))}">
            <b>${esc(day.title)}</b><small>${icon(CALENDAR_ICONS[state])}${t(`challenge_${state}`)}</small><small>${esc(day.difficulty)}</small>
          </button>` : ''}
        </td>`;
    };
    const offset = new Date(year, number - 1, 1).getDay();
    const weeks = Math.ceil((offset + new Date(year, number, 0).getDate()) / 7);
    const row = (w) => `<tr>${[0, 1, 2, 3, 4, 5, 6].map((d) => cell(w * 7 + d - offset + 1)).join('')}</tr>`;
    return `
      <div class="lco-calendar-head">
        <button class="lco-secondary" data-month="today" title="${t('todayTitle')}">${t('today')}</button>
        <button class="lco-ghost" data-month="-1" title="${t('previousMonth')}" aria-label="${t('previousMonth')}" ${month <= first ? 'disabled' : ''}>${icon('up')}</button>
        <button class="lco-ghost" data-month="1" title="${t('nextMonth')}" aria-label="${t('nextMonth')}">${icon('down')}</button>
        <h1>${name}</h1>
        ${days || error ? '' : '<span class="lco-spinner lco-spinner-sm"></span>'}
      </div>
      ${error
        ? `<div class="lco-calendar-error">${retry('loadMonth', t('calendarFailed'), error)}</div>`
        : `<table><thead><tr>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<th scope="col">${weekday(i)}</th>`).join('')}</tr></thead>
        <tbody>${Array.from({ length: weeks }, (_, w) => row(w)).join('')}</tbody></table>`}`;
  }

  const themeIcon = (dark) => icon(dark ? 'sun' : 'moon');

  // tags: [[slug, name]] most common first; empty while they are still loading.
  function filterMenu(f, tags = [], inPlan = false) {
    const radio = (name, value, label) =>
      `<label class="lco-opt"><input type="radio" name="lco-${name}" data-filter="${name}" value="${value}" ${f[name] === value ? 'checked' : ''}>${label}</label>`;
    const check = (name, value, label, checked) =>
      `<label class="lco-opt"><input type="checkbox" data-filter="${name}" value="${value}" ${checked ? 'checked' : ''}>${label}</label>`;
    return `
      <div class="lco-filter-section">${t('filterStatus')}</div>
      ${radio('status', 'all', t('filterAll'))}${radio('status', 'unread', t('filterUnread'))}${radio('status', 'notac', t('filterDraft'))}${radio('status', 'ac', t('filterReplied'))}
      <div class="lco-filter-section">${t('filterDifficulty')}</div>
      ${['Easy', 'Medium', 'Hard'].map((d) => check('difficulty', d, d, f.difficulty.includes(d))).join('')}
      <div class="lco-filter-section">${t(f.tags.length > 1 ? 'filterAllTags' : 'filterTags')}</div>
      ${
        tags.length
          ? `<div class="lco-chips">${tags
              .map(
                ([slug, name]) =>
                  `<label class="lco-chip"><input type="checkbox" data-filter="tags" value="${esc(slug)}" ${f.tags.includes(slug) ? 'checked' : ''}>${esc(name)}</label>`,
              )
              .join('')}</div>`
          : `<div class="lco-opt lco-muted"><span class="lco-spinner lco-spinner-sm"></span>${t('filterTagsLoading')}</div>`
      }
      <div class="lco-filter-section">${t('filterOther')}</div>
      ${check('hidePaid', '1', t('filterHidePaid'), f.hidePaid)}
      <div class="lco-filter-section">${t('filterSort')}</div>
      ${radio('sort', 'id', inPlan ? t('sortPlan') : t('sortId'))}${radio('sort', 'id-desc', t('sortIdDesc'))}
      ${radio('sort', 'difficulty-asc', t('sortDifficultyAsc'))}${radio('sort', 'difficulty-desc', t('sortDifficultyDesc'))}
      ${radio('sort', 'rate-desc', t('sortRateDesc'))}${radio('sort', 'rate-asc', t('sortRateAsc'))}
      ${radio('sort', 'title', t('sortTitle'))}
      <div class="lco-filter-foot"><button class="lco-secondary" data-action="clearFilters">${t('filterClear')}</button></div>`;
  }

  return { shell, duration, review, reviewCheck, reviewDate, emptyTodo, calendar, folders, filterMenu, themeIcon, row, reading, pendingCard, resultCard, historyLoading, historyEmpty, historyOlder, historyError, pastSubmission, pastCode, pastError, errorCard, listsError, plansError, listError, lockedPlan, empty, emptyList, errorState, loading };
})();
