'use strict';

// Solved problems that come back for review, kept in localStorage. No DOM here.
globalThis.LCOReview = (() => {
  const KEY = 'lco:reviews';
  const INTERVALS = [1, 3, 7, 14, 30]; // days until each review

  // Calendar days in the user's time zone, as '2026-12-31': these compare like dates.
  function day(offset = 0) {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const two = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  }

  // { slug: { step, due, attempt? } }. step: index of the interval being waited for.
  // attempt: the step for which a fresh attempt was started. Always read again: other tabs write too.
  function read() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) ?? {};
    } catch {
      return {}; // corrupted
    }
  }

  function update(slug, entry) {
    const all = read();
    if (entry) all[slug] = entry;
    else delete all[slug];
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch (err) {
      console.warn('[LeetCode Outlook] reviews:', err); // quota exceeded
    }
  }

  const get = (slug) => read()[slug] ?? null;
  const isDue = (slug) => (get(slug)?.due ?? '9') <= day();

  return {
    get,
    isDue,
    // Slugs of the due problems, the longest waiting first.
    due: () =>
      Object.entries(read())
        .filter(([, entry]) => entry.due <= day())
        .sort(([, a], [, b]) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
        .map(([slug]) => slug),
    // entry: what get() returned before it was removed, to continue there.
    add: (slug, entry = { step: 0, due: day(INTERVALS[0]) }) => get(slug) || update(slug, entry),
    remove: (slug) => update(slug, null),
    postpone: (slug) => isDue(slug) && update(slug, { ...get(slug), due: day(1) }),
    // An Accepted submission. Only counts when the review is due; the last one finishes the problem.
    accept(slug) {
      if (!isDue(slug)) return;
      const step = get(slug).step + 1;
      update(slug, step < INTERVALS.length ? { step, due: day(INTERVALS[step]) } : null);
    },
    // Returns true the first time in each review: then the attempt starts from nothing.
    startAttempt(slug) {
      const entry = get(slug);
      if (!entry || entry.attempt === entry.step) return false;
      update(slug, { ...entry, attempt: entry.step });
      return true;
    },
  };
})();
