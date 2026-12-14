'use strict';

// Thin client for LeetCode's own endpoints. Same-origin requests with the user's session;
// nothing is sent anywhere else.
globalThis.LCOApi = (() => {
  const isCN = location.hostname.endsWith('leetcode.cn');
  const DIFFICULTY = [null, 'Easy', 'Medium', 'Hard'];
  const POLL_INTERVAL_MS = 1000;
  const POLL_LIMIT = 60;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const csrfToken = () => document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1] ?? '';

  async function request(path, body) {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'x-csrftoken': csrfToken() },
      body: body && JSON.stringify(body),
    });
    if (res.status === 403) throw new Error('沒有權限，請確認已登入 LeetCode');
    if (res.status === 429) throw new Error('請求太頻繁，請稍後再試');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function listProblems() {
    const { stat_status_pairs: pairs } = await request('/api/problems/all/');
    const order = (p) => parseInt(p.id, 10) || 1e9;
    return pairs
      .map(({ stat, difficulty, paid_only, status }) => ({
        id: String(stat.frontend_question_id),
        slug: stat.question__title_slug,
        title: stat.question__title,
        difficulty: DIFFICULTY[difficulty.level],
        paid: paid_only,
        status, // 'ac' | 'notac' | null
        acRate: stat.total_submitted ? stat.total_acs / stat.total_submitted : 0,
      }))
      .sort((a, b) => order(a) - order(b));
  }

  const QUESTION_QUERY = `query lcoQuestion($titleSlug: String!) {
    question(titleSlug: $titleSlug) {
      questionId questionFrontendId titleSlug title content difficulty isPaidOnly exampleTestcases
      topicTags { name }
      codeSnippets { lang langSlug code }
      ${isCN ? 'translatedTitle translatedContent' : ''}
    }
  }`;

  async function getQuestion(titleSlug) {
    const { data, errors } = await request('/graphql/', { query: QUESTION_QUERY, variables: { titleSlug } });
    if (errors?.length) throw new Error(errors[0].message);
    const q = data?.question;
    if (!q) throw new Error('找不到這封郵件');
    return { ...q, title: q.translatedTitle || q.title, content: q.translatedContent || q.content };
  }

  // kind: 'run' (example testcases) | 'submit'
  async function judge(kind, question, lang, code) {
    const base = `/problems/${question.titleSlug}/`;
    const payload = { lang, question_id: question.questionId, typed_code: code };
    const started =
      kind === 'run'
        ? await request(`${base}interpret_solution/`, { ...payload, data_input: question.exampleTestcases })
        : await request(`${base}submit/`, payload);

    const id = started.interpret_id ?? started.submission_id;
    if (!id) throw new Error(started.error || 'Judge 拒絕了這次請求');

    for (let i = 0; i < POLL_LIMIT; i++) {
      await sleep(POLL_INTERVAL_MS);
      const result = await request(`/submissions/detail/${id}/check/`);
      if (result.state === 'SUCCESS') return result;
    }
    throw new Error('Judge 逾時，請稍後再試');
  }

  return { listProblems, getQuestion, judge };
})();
