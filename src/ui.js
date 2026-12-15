'use strict';

// Pure render functions: data in, HTML string out. No state, no events.
globalThis.LCOUi = (() => {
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
  const now = () => new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
  // 754000 -> "12:34", from one hour on "1:02:03"
  function duration(ms) {
    const total = Math.floor(ms / 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const hours = Math.floor(total / 3600);
    const rest = `${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
    return hours ? `${hours}:${rest}` : rest;
  }
  const STATUS_TEXT = { ac: '已回覆', notac: '草稿' };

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
      <button class="lco-top-btn" title="應用程式">${icon('grid')}</button>
      <span class="lco-brand">Outlook</span>
      <label class="lco-search">${icon('search')}<input id="lco-search" type="search" placeholder="搜尋" autocomplete="off"></label>
      <div class="lco-top-right">
        <button class="lco-top-btn" id="lco-theme-btn" data-action="toggleTheme"></button>
        <button class="lco-top-btn" data-tab="view" title="設定">${icon('settings')}</button>
        <span class="lco-avatar lco-avatar-me">我</span>
      </div>
    </header>
    <nav class="lco-rail">
      <button class="is-active" title="郵件">${icon('mail')}</button>
      <button title="行事曆">${icon('calendar')}</button>
      <button title="人員">${icon('people')}</button>
      <button title="待辦事項">${icon('todo')}</button>
    </nav>
    <div class="lco-tabs">
      <button class="lco-menu-btn" data-action="toggleFolders" title="隱藏或顯示資料夾窗格" aria-label="隱藏或顯示資料夾窗格">${icon('menu')}</button>
      <button class="lco-tab is-active" data-tab="home">常用</button>
      <button class="lco-tab" data-tab="view">檢視</button>
      <button class="lco-tab" data-tab="help">說明</button>
      <div class="lco-timer" id="lco-timer" hidden>
        <button id="lco-timer-toggle" data-action="toggleTimer">${icon('pause')}${icon('play')}<span id="lco-timer-text"></span></button>
        <button data-action="resetTimer" title="重新計時" aria-label="重新計時">${icon('reset')}</button>
      </div>
    </div>
    <div class="lco-ribbon is-active" data-panel="home">
      <button class="lco-primary" data-action="random" title="隨機開啟一封未讀郵件">${icon('new')}新郵件</button>
      <span class="lco-sep"></span>
      <button data-action="daily" title="開啟今天的每日挑戰">${icon('flag')}每日挑戰</button>
      <span class="lco-sep"></span>
      <button data-action="reply">${icon('reply')}回覆</button>
      <button data-action="run" title="Ctrl+'">${icon('play')}測試</button>
      <button data-action="submit" title="Ctrl+Enter">${icon('sent')}傳送</button>
      <span class="lco-sep"></span>
      <button data-action="prev">${icon('up')}上一封</button>
      <button data-action="next">${icon('down')}下一封</button>
    </div>
    <div class="lco-ribbon" data-panel="view">
      <button data-action="toggleFolders">${icon('pane')}資料夾窗格</button>
      <button data-action="toggleTheme">${icon('moon')}深色／淺色</button>
      <span class="lco-sep"></span>
      <button data-action="toggleAutoComplete" data-setting="autoComplete" title="打字時自動跳出建議（關閉後仍可按 Ctrl+Space，Mac 也可按 Option+I）">${icon('suggest')}自動補全</button>
      <button data-action="toggleVim" data-setting="vimMode" title="編輯器使用 Vim 按鍵">${icon('keyboard')}Vim 模式</button>
    </div>
    <div class="lco-ribbon lco-help" data-panel="help">
      <span><kbd>Ctrl+Enter</kbd>傳送</span><span><kbd>Ctrl+'</kbd>測試</span><span><kbd>Ctrl+F</kbd>尋找</span>
      <span><kbd>Ctrl+Space</kbd>建議</span><span><kbd>Esc</kbd>離開編輯器／清空畫面</span><span><kbd>:q</kbd>清空畫面（Vim）</span>
    </div>
    <div class="lco-main">
      <nav class="lco-folders" id="lco-folders"></nav>
      <section class="lco-list">
        <div class="lco-list-head">
          <span id="lco-folder-title"></span><span id="lco-list-count"></span>
          <div class="lco-filter">
            <button class="lco-filter-btn" id="lco-filter-btn" data-action="toggleFilter" title="篩選與排序" aria-label="篩選與排序">
              <span class="lco-filter-badge" id="lco-filter-badge"></span>${icon('filter')}
            </button>
            <div class="lco-filter-menu" id="lco-filter-menu"></div>
          </div>
        </div>
        <ul class="lco-rows" id="lco-rows"></ul>
      </section>
      <article class="lco-read" id="lco-read"></article>
    </div>
    <div class="lco-boss">${icon('inbox')}<p>這裡空空如也</p><small>沒有可顯示的項目</small></div>`;

  const folders = (groups, activeKey) =>
    groups
      .map(
        (group) => `
      <button class="lco-folder-group" data-group="${esc(group.title)}" aria-expanded="${!group.collapsed}">${icon(group.collapsed ? 'right' : 'down')}${esc(group.title)}</button>
      ${group.collapsed ? '' : group.items
        .map(
          (f) => `
        <button class="lco-folder ${f.key === activeKey ? 'is-active' : ''}" data-folder="${esc(f.key)}" title="${esc(f.name)}">
          ${icon(f.icon)}<span class="lco-folder-name">${esc(f.name)}</span><span class="lco-count">${f.count || ''}</span>
        </button>`,
        )
        .join('')}
      ${group.more && !group.collapsed ? `<button class="lco-folder lco-folder-more" data-action="${group.more.action}">${esc(group.more.label)}</button>` : ''}`,
      )
      .join('');

  // opts: { selected, daily, tags: [display names] }
  const row = (p, { selected = false, daily = false, tags = [] } = {}) => `
    <li class="lco-row ${p.status !== 'ac' ? 'is-unread' : ''} ${selected ? 'is-selected' : ''} ${daily ? 'is-flagged' : ''}" data-slug="${esc(p.slug)}">
      ${avatar(initials(p.title), p.slug)}
      <div class="lco-row-main">
        <div class="lco-row-line">
          <span class="lco-from">LeetCode #${esc(p.id)}</span>
          <span class="lco-meta">${daily ? `<span class="lco-flag" title="每日挑戰">${icon('flag')}</span>` : ''}${p.paid ? icon('lock') : ''}${esc(p.difficulty)}</span>
        </div>
        <div class="lco-subject">${esc(p.title)}</div>
        <div class="lco-preview">${STATUS_TEXT[p.status] ?? '未讀'} · 通過率 ${(p.acRate * 100).toFixed(1)}%</div>
        ${tags.length ? `<div class="lco-row-tags">${tags.map((t) => `<span class="lco-tag">${esc(t)}</span>`).join('')}</div>` : ''}
      </div>
    </li>`;

  const compose = (q, snippets, lang) => `
    <div class="lco-card lco-compose">
      <div class="lco-compose-bar">
        <button class="lco-primary" data-action="submit" title="Ctrl+Enter">${icon('sent')}傳送</button>
        <button class="lco-secondary" data-action="run" title="Ctrl+'">${icon('play')}測試</button>
        <select id="lco-lang" title="語言">
          ${snippets.map((s) => `<option value="${esc(s.langSlug)}" ${s.langSlug === lang ? 'selected' : ''}>${esc(s.lang)}</option>`).join('')}
        </select>
        <button class="lco-ghost" data-action="discard" title="捨棄草稿" aria-label="捨棄草稿">${icon('trash')}</button>
      </div>
      <div class="lco-field"><span class="lco-field-name">收件者</span><span class="lco-pill">${avatar('J', 'submit')}LeetCode Judge</span></div>
      <div class="lco-field">RE: ${esc(q.title)}</div>
      <div id="lco-code" class="lco-code"></div>
    </div>`;

  // LeetCode's hints as attachments: closed at first, so nothing is given away.
  const attachments = (hints) =>
    hints.length
      ? `<div class="lco-attachments">${hints
          .map(
            (_, i) => `
        <button class="lco-attach" data-action="toggleHint" data-hint="${i}" aria-expanded="false">
          ${icon('attach')}<span><b>提示 ${i + 1}.txt</b><small>${i + 1} / ${hints.length}</small></span>
        </button>`,
          )
          .join('')}</div>
      ${hints.map((hint, i) => `<div class="lco-mail-body lco-hint-body" data-hint-body="${i}" hidden><b>提示 ${i + 1}</b><div>${sanitize(hint)}</div></div>`).join('')}`
      : '';

  const reading = (q, snippets, lang) => `
    <div class="lco-card lco-read-head">
      <h1 class="lco-read-subject">${esc(q.title)}</h1>
      <div class="lco-tags">${(q.topicTags ?? []).map((t) => `<span class="lco-tag">${esc(t.name)}</span>`).join('')}</div>
    </div>
    <div class="lco-card">
      <div class="lco-card-head">
        ${avatar('LC', 'leetcode')}
        <div><div class="lco-sender">LeetCode 題庫</div><div class="lco-to">收件者：我</div></div>
        <div class="lco-card-side">
          <div class="lco-card-actions">
            <button data-action="reply" title="回覆" aria-label="回覆">${icon('reply')}</button>
            <button data-action="run" title="測試" aria-label="測試">${icon('play')}</button>
            <button data-action="submit" title="傳送" aria-label="傳送">${icon('sent')}</button>
          </div>
          <div class="lco-card-meta">#${esc(q.questionFrontendId)} · ${esc(q.difficulty)}</div>
        </div>
      </div>
      ${attachments(q.hints ?? [])}
      <div class="lco-mail-body">${q.content ? sanitize(q.content) : '<p>這封郵件受到保護，需要 Premium 才能檢視。</p>'}</div>
    </div>
    <div id="lco-thread"></div>
    ${snippets.length ? compose(q, snippets, lang) : ''}`;

  const judgeHead = (kind, status = now()) => `
    <div class="lco-card-head">
      ${avatar('J', kind)}
      <div><div class="lco-sender">LeetCode Judge</div><div class="lco-to">回覆：${kind === 'run' ? '測試' : '提交'}</div></div>
      <div class="lco-card-meta">${status}</div>
    </div>`;

  const pendingCard = (kind) => `
    <div class="lco-card lco-result">${judgeHead(kind, '<span class="lco-spinner lco-spinner-sm"></span>')}
      <div class="lco-result-status">${kind === 'run' ? '測試中…' : '評測中…'}</div>
    </div>`;

  // solveMs: time spent on the problem, given only when this submission solved it.
  function resultCard(kind, r, solveMs = null) {
    const verdict = r.status_msg ?? 'Unknown';
    const ok = verdict === 'Accepted' && r.correct_answer !== false;
    const summary = kind === 'run' && verdict === 'Accepted' ? (r.correct_answer ? '輸出與預期相符' : '輸出與預期不符') : verdict;
    const beats = (v) => (typeof v === 'number' ? ` · 勝過 ${v.toFixed(1)}%` : '');
    const joinLines = (v) => (Array.isArray(v) ? v.filter((x) => x !== '').join('\n') : v);

    const facts = [
      ['解題時間', solveMs != null && duration(solveMs)],
      ['執行時間', r.status_runtime && r.status_runtime + beats(r.runtime_percentile)],
      ['記憶體', r.status_memory && r.status_memory + beats(r.memory_percentile)],
      ['通過測資', r.total_correct != null && r.total_testcases && `${r.total_correct} / ${r.total_testcases}`],
    ].filter(([, v]) => v);
    const blocks = [
      ['編譯錯誤', r.full_compile_error || r.compile_error],
      ['執行錯誤', r.full_runtime_error || r.runtime_error],
      ['最後執行的測資', r.last_testcase],
      ['你的輸出', r.code_answer ?? r.code_output],
      ['預期輸出', r.expected_code_answer ?? r.expected_output],
      ['stdout', r.std_output_list ?? r.std_output],
    ]
      .map(([k, v]) => [k, joinLines(v)])
      .filter(([, v]) => v);

    return `
      <div class="lco-card lco-result">${judgeHead(kind)}
        <div class="lco-result-status ${ok ? 'is-ok' : 'is-bad'}">${esc(summary)}</div>
        ${facts.length ? `<dl class="lco-kv">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
        ${blocks.map(([k, v]) => `<div class="lco-label">${k}</div><pre class="lco-pre">${esc(v)}</pre>`).join('')}
      </div>`;
  }

  const errorCard = (message) => `
    <div class="lco-card lco-result">${judgeHead('error')}
      <div class="lco-result-status is-bad">無法傳遞郵件</div><p class="lco-error">${esc(message)}</p>
    </div>`;

  const state = (iconName, title, detail = '') =>
    `<div class="lco-empty">${icon(iconName)}<p>${esc(title)}</p><small>${esc(detail)}</small></div>`;
  const empty = () => state('mail', '選取要閱讀的項目', '沒有選取任何項目');
  const emptyList = () => state('inbox', '這裡空空如也', '沒有符合的郵件');
  const errorState = (message) => state('mail', '無法載入郵件', message);
  const loading = () => '<div class="lco-empty"><span class="lco-spinner"></span></div>';

  const themeIcon = (dark) => icon(dark ? 'sun' : 'moon');

  // tags: [[slug, name]] most common first; empty while they are still loading.
  function filterMenu(f, tags = []) {
    const radio = (name, value, label) =>
      `<label class="lco-opt"><input type="radio" name="lco-${name}" data-filter="${name}" value="${value}" ${f[name] === value ? 'checked' : ''}>${label}</label>`;
    const check = (name, value, label, checked) =>
      `<label class="lco-opt"><input type="checkbox" data-filter="${name}" value="${value}" ${checked ? 'checked' : ''}>${label}</label>`;
    return `
      <div class="lco-filter-section">狀態</div>
      ${radio('status', 'all', '全部')}${radio('status', 'unread', '未讀（未解）')}${radio('status', 'notac', '草稿（嘗試過）')}${radio('status', 'ac', '已回覆（已解）')}
      <div class="lco-filter-section">難度</div>
      ${['Easy', 'Medium', 'Hard'].map((d) => check('difficulty', d, d, f.difficulty.includes(d))).join('')}
      <div class="lco-filter-section">標籤${f.tags.length > 1 ? '（需全部符合）' : ''}</div>
      ${
        tags.length
          ? `<div class="lco-chips">${tags
              .map(
                ([slug, name]) =>
                  `<label class="lco-chip"><input type="checkbox" data-filter="tags" value="${esc(slug)}" ${f.tags.includes(slug) ? 'checked' : ''}>${esc(name)}</label>`,
              )
              .join('')}</div>`
          : '<div class="lco-opt lco-muted"><span class="lco-spinner lco-spinner-sm"></span>標籤載入中…</div>'
      }
      <div class="lco-filter-section">其他</div>
      ${check('hidePaid', '1', '隱藏受保護郵件（Premium）', f.hidePaid)}
      <div class="lco-filter-section">排序</div>
      ${radio('sort', 'id', '編號：小 → 大')}${radio('sort', 'id-desc', '編號：大 → 小')}
      ${radio('sort', 'difficulty-asc', '難度：Easy → Hard')}${radio('sort', 'difficulty-desc', '難度：Hard → Easy')}
      ${radio('sort', 'rate-desc', '通過率：高 → 低')}${radio('sort', 'rate-asc', '通過率：低 → 高')}
      ${radio('sort', 'title', '標題：A → Z')}
      <div class="lco-filter-foot"><button class="lco-secondary" data-action="clearFilters">清除篩選</button></div>`;
  }

  return { shell, duration, folders, filterMenu, themeIcon, row, reading, pendingCard, resultCard, errorCard, empty, emptyList, errorState, loading };
})();
