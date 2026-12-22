'use strict';

// Thin client for LeetCode's own endpoints. Same-origin requests with the user's session;
// nothing is sent anywhere else.
globalThis.LCOApi = (() => {
  const { t } = globalThis.LCOI18n;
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
    if (res.status === 403) throw new Error(t('errorForbidden'));
    if (res.status === 429) throw new Error(t('errorTooMany'));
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
      questionId questionFrontendId titleSlug title content difficulty isPaidOnly exampleTestcases hints
      topicTags { name }
      codeSnippets { lang langSlug code }
    }
  }`;

  async function getQuestion(titleSlug) {
    const { data, errors } = await request('/graphql/', { query: QUESTION_QUERY, variables: { titleSlug } });
    if (errors?.length) throw new Error(errors[0].message);
    if (!data?.question) throw new Error(t('errorNotFound'));
    return data.question;
  }

  // /api/problems/all/ has no topic tags, so they come from the GraphQL problem list. The server
  // caps a page at 100 questions, so fetch the pages a few at a time.
  const TAG_PAGE = 100;
  const TAG_CONCURRENCY = 6;
  const TAG_QUERY = `query lcoTags($skip: Int!, $limit: Int!) {
    list: questionList(categorySlug: "", limit: $limit, skip: $skip, filters: {}) {
      total: totalNum
      questions: data { titleSlug topicTags { name slug } }
    }
  }`;

  async function tagPage(skip) {
    const { data, errors } = await request('/graphql/', { query: TAG_QUERY, variables: { skip, limit: TAG_PAGE } });
    if (errors?.length) throw new Error(errors[0].message);
    return data.list;
  }

  // Returns { bySlug: { problemSlug: [tagSlug] }, names: { tagSlug: displayName } }.
  async function listTags() {
    const first = await tagPage(0);
    const pages = [first];
    const offsets = [];
    for (let skip = TAG_PAGE; skip < first.total; skip += TAG_PAGE) offsets.push(skip);
    for (let i = 0; i < offsets.length; i += TAG_CONCURRENCY) {
      pages.push(...(await Promise.all(offsets.slice(i, i + TAG_CONCURRENCY).map(tagPage))));
    }
    const bySlug = {};
    const names = {};
    for (const q of pages.flatMap((p) => p.questions)) {
      bySlug[q.titleSlug] = q.topicTags.map((tag) => {
        names[tag.slug] = tag.name;
        return tag.slug;
      });
    }
    return { bySlug, names };
  }

  const DAILY_QUERY = 'query lcoDaily { activeDailyCodingChallengeQuestion { date question { titleSlug } } }';

  // Returns { date, slug } of today's daily challenge.
  async function getDaily() {
    const { data, errors } = await request('/graphql/', { query: DAILY_QUERY });
    if (errors?.length) throw new Error(errors[0].message);
    const record = data?.activeDailyCodingChallengeQuestion;
    if (!record?.question) throw new Error(t('errorNoDaily'));
    return { date: record.date, slug: record.question.titleSlug };
  }

  const MONTH_QUERY = `query lcoMonth($year: Int!, $month: Int!) {
    today: activeDailyCodingChallengeQuestion { date }
    month: dailyCodingChallengeV2(year: $year, month: $month) {
      challenges { date userStatus question { title titleSlug difficulty } }
    }
  }`;

  // The daily challenges of a month (1-12) and LeetCode's date of today: { today, days: [{ date, slug, title, difficulty, finished }] }.
  async function getMonth(year, month) {
    const { data, errors } = await request('/graphql/', { query: MONTH_QUERY, variables: { year, month } });
    if (errors?.length) throw new Error(errors[0].message);
    if (!data?.today) throw new Error(t('errorNoDaily'));
    return {
      today: data.today.date,
      days: (data.month?.challenges ?? []).map(({ date, userStatus, question }) => ({
        date, slug: question.titleSlug, title: question.title, difficulty: question.difficulty, finished: userStatus === 'Finish',
      })),
    };
  }

  const LISTS_QUERY = `query lcoLists {
    created: myCreatedFavoriteList { favorites { name slug } }
    saved: myCollectedFavoriteList { favorites { name slug } }
  }`;

  // The lists the user created, then the ones saved from others: [{ slug, name }]. Empty when signed out.
  async function getLists() {
    const { data, errors } = await request('/graphql/', { query: LISTS_QUERY });
    if (errors?.length) throw new Error(errors[0].message);
    const lists = [...(data.created?.favorites ?? []), ...(data.saved?.favorites ?? [])];
    return [...new Map(lists.map(({ slug, name }) => [slug, { slug, name }])).values()];
  }

  const LIST_QUERY = `query lcoList($slug: String!, $skip: Int, $limit: Int) {
    list: favoriteQuestionList(favoriteSlug: $slug, skip: $skip, limit: $limit) { questions { titleSlug } hasMore }
  }`;

  // The slugs of all problems in a list. LeetCode sends the whole list at once today, whatever the limit;
  // hasMore is followed in case that changes.
  async function getListProblems(slug) {
    const slugs = new Set();
    for (;;) {
      const { data, errors } = await request('/graphql/', { query: LIST_QUERY, variables: { slug, skip: slugs.size, limit: 100 } });
      if (errors?.length) throw new Error(errors[0].message);
      const before = slugs.size;
      for (const q of data.list.questions) slugs.add(q.titleSlug);
      if (!data.list.hasMore || slugs.size === before) return [...slugs];
    }
  }

  const PLANS_QUERY = `query lcoPlans($offset: Int!, $limit: Int!) {
    progress: studyPlanV2UserProgresses(progressType: ON_GOING, offset: $offset, limit: $limit) {
      hasMore planUserProgresses { plan { slug name } }
    }
  }`;

  // The study plans the user has in progress: [{ slug, name }]. Empty when signed out.
  async function getPlans() {
    const plans = new Map();
    for (;;) {
      const { data, errors } = await request('/graphql/', { query: PLANS_QUERY, variables: { offset: plans.size, limit: 20 } });
      if (errors?.length) throw new Error(errors[0].message);
      const before = plans.size;
      for (const { plan } of data.progress?.planUserProgresses ?? []) plans.set(plan.slug, { slug: plan.slug, name: plan.name });
      if (!data.progress?.hasMore || plans.size === before) return [...plans.values()];
    }
  }

  const PLAN_QUERY = `query lcoPlan($slug: String!) {
    plan: studyPlanV2Detail(planSlug: $slug) { premiumOnly planSubGroups { questions { titleSlug } } }
  }`;

  // { slugs: all problems in the order of the plan, locked: they need Premium }. LeetCode sends no problems then.
  async function getPlanProblems(slug) {
    const { data, errors } = await request('/graphql/', { query: PLAN_QUERY, variables: { slug } });
    if (errors?.length) throw new Error(errors[0].message);
    if (!data?.plan) throw new Error(t('errorNotFound'));
    const slugs = [...new Set(data.plan.planSubGroups.flatMap((group) => group.questions.map((q) => q.titleSlug)))];
    return { slugs, locked: data.plan.premiumOnly && !slugs.length };
  }

  const HISTORY_PAGE = 20;
  const HISTORY_QUERY = `query lcoHistory($slug: String!, $offset: Int!, $limit: Int!, $lastKey: String) {
    userStatus { isSignedIn }
    list: questionSubmissionList(questionSlug: $slug, offset: $offset, limit: $limit, lastKey: $lastKey) {
      lastKey hasNext
      submissions { id statusDisplay lang langName runtime memory timestamp }
    }
  }`;

  // One page of the user's submissions, newest first. Pass the returned next for the page before it; null means no more.
  async function listSubmissions(slug, { offset, lastKey } = { offset: 0, lastKey: null }) {
    const { data, errors } = await request('/graphql/', { query: HISTORY_QUERY, variables: { slug, offset, limit: HISTORY_PAGE, lastKey } });
    if (errors?.length) throw new Error(errors[0].message);
    if (!data.userStatus?.isSignedIn) throw new Error(t('errorForbidden')); // the list is just empty then
    return {
      submissions: (data.list?.submissions ?? []).map((s) => ({ ...s, id: String(s.id) })),
      next: data.list?.hasNext ? { offset: offset + HISTORY_PAGE, lastKey: data.list.lastKey } : null,
    };
  }

  const CODE_QUERY = `query lcoSubmission($id: ID!) {
    detail: submissionDetails(submissionIdV2: $id) { code }
  }`;

  async function getSubmissionCode(id) {
    const { data, errors } = await request('/graphql/', { query: CODE_QUERY, variables: { id } });
    if (errors?.length) throw new Error(errors[0].message);
    if (data.detail?.code == null) throw new Error(t('errorNotFound'));
    return data.detail.code;
  }

  // kind: 'run' (on testCases) | 'submit' (on LeetCode's own cases)
  // onStart gets the id of the run or submission, before it is judged.
  async function judge(kind, question, lang, code, testCases, onStart) {
    const base = `/problems/${question.titleSlug}/`;
    const payload = { lang, question_id: question.questionId, typed_code: code };
    const started =
      kind === 'run'
        ? await request(`${base}interpret_solution/`, { ...payload, data_input: testCases })
        : await request(`${base}submit/`, payload);

    const id = started.interpret_id ?? started.submission_id;
    if (!id) throw Object.assign(new Error(started.error || t('errorRejected')), { refused: true });
    onStart?.(String(id));

    for (let i = 0; i < POLL_LIMIT; i++) {
      await sleep(POLL_INTERVAL_MS);
      const result = await request(`/submissions/detail/${id}/check/`);
      if (result.state === 'SUCCESS') return result;
    }
    throw new Error(t('errorTimeout'));
  }

  return { listProblems, listTags, getDaily, getMonth, getLists, getListProblems, getPlans, getPlanProblems, getQuestion, listSubmissions, getSubmissionCode, judge };
})();
