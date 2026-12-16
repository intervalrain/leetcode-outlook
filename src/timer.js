'use strict';

// Per-problem stopwatch, kept in localStorage. No DOM here: content.js draws what onChange reports.
globalThis.LCOTimer = (() => {
  const TICK_MS = 1000;
  // Background tabs may tick only once a minute. A longer gap means the computer was asleep: don't count it.
  const MAX_GAP_MS = 90 * 1000;
  const keyFor = (slug) => `lco:time:${slug}`;

  // paused: stopped by the user or by an Accepted, so reopening the problem must not restart it.
  function read(slug) {
    try {
      const saved = JSON.parse(localStorage.getItem(keyFor(slug)));
      return { ms: Number(saved?.ms) || 0, paused: Boolean(saved?.paused) };
    } catch {
      return { ms: 0, paused: false };
    }
  }

  function write(slug, record) {
    try {
      localStorage.setItem(keyFor(slug), JSON.stringify(record));
    } catch {
      // Quota exceeded: keep counting in memory for this visit.
    }
  }

  // onChange receives { ms, running }, or null when no problem is open.
  function create(onChange) {
    let slug = null;
    let record = null;
    let away = false; // boss key: stopped for now, without touching the saved paused flag
    let last = 0;
    let interval = null;

    function collect() {
      if (interval === null) return;
      const now = Date.now();
      record.ms += Math.min(Math.max(now - last, 0), MAX_GAP_MS);
      last = now;
      write(slug, record);
    }

    const notify = () => onChange(slug && { ms: record.ms, running: interval !== null });

    function tick() {
      collect();
      notify();
    }

    // Start or stop the interval so that it matches the state above.
    function sync() {
      const shouldRun = slug !== null && !record.paused && !away;
      if (shouldRun && interval === null) {
        last = Date.now();
        interval = setInterval(tick, TICK_MS);
      } else if (!shouldRun && interval !== null) {
        clearInterval(interval);
        interval = null;
      }
      notify();
    }

    function close() {
      collect();
      slug = record = null;
      sync();
    }

    return {
      close,
      open(nextSlug) {
        close();
        slug = nextSlug;
        record = read(slug);
        sync();
      },
      toggle() {
        if (!slug) return;
        collect();
        record.paused = !record.paused;
        write(slug, record);
        sync();
      },
      reset() {
        if (!slug) return;
        collect();
        record = { ms: 0, paused: false };
        write(slug, record);
        sync();
      },
      setAway(value) {
        collect();
        away = value;
        sync();
      },
      elapsed() {
        collect();
        return record?.ms ?? 0;
      },
      // Only for a problem that is not open.
      forget: (forgotten) => localStorage.removeItem(keyFor(forgotten)),
      // Solved: freeze at the time of submission. The user may have opened another problem since.
      finish(solvedSlug, ms) {
        const solved = { ms, paused: true };
        write(solvedSlug, solved);
        if (solvedSlug !== slug) return;
        record = solved;
        sync();
      },
    };
  }

  return { create };
})();
