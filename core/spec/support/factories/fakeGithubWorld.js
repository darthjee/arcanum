const REPO = 'darthjee/arcanum';
const API = `https://api.github.com/repos/${REPO}`;
const DB_ID_OFFSET = 5000;

/**
 * An in-memory GitHub the split commands can run against end to end:
 * a recording `fetch` (issues, issue lookup, "blocked by" dependencies)
 * and a recording `execFileAsync` standing in for `gh` (labels, comments,
 * sub-issue linking). Every call is appended to `calls`, in order. Headers
 * (which carry the token) are never recorded.
 * @param {object} [opts] - behavior.
 * @param {string[]} [opts.labels] - the labels the repo already has.
 * @param {{[blocked: number]: number[]}} [opts.blockers] - dependencies
 *   that already exist, by blocked issue number.
 * @param {number[]} [opts.failDependencyFor] - blocked issue numbers whose
 *   dependency POSTs answer `500`; edit the array to stop the failure.
 * @param {{[number: number]: object}} [opts.issueData] - what `GET
 *   /issues/<n>` (and a blocker listing) reports about existing issues:
 *   `{ title, body, state, state_reason, labels: string[], repository }`.
 * @param {{[number: number]: number}} [opts.parents] - the parent issue
 *   number of each issue (`GET /issues/<n>/parent`; `404` when absent).
 * @param {number[]} [opts.failReadFor] - issue numbers whose `GET
 *   /issues/<n>` answers `500`.
 * @param {number[]} [opts.failUpdateFor] - issue numbers whose `PATCH`
 *   answers `500`; edit the array to stop the failure.
 * @param {number} [opts.firstId] - the first number a created issue gets.
 * @returns {object} the world: `fetchFn`, `execFileAsync`, `calls`,
 *   `issues`, `blockers`, `dependencyPosts`, `labelAdds`, `labels`.
 */
export function createFakeGithubWorld({
  labels = [], blockers = {}, failDependencyFor = [], firstId = 101, issueData = {}, parents = {}, failUpdateFor = [], failReadFor = []
} = {}) {
  const world = {
    calls: [],
    issues: [],
    labels: [...labels],
    blockers: new Map(Object.entries(blockers).map(([blocked, list]) => [Number(blocked), new Set(list)])),
    dependencyPosts: [],
    labelAdds: [],
    failDependencyFor,
    issueData,
    parents,
    failUpdateFor,
    failReadFor,
    updates: []
  };
  let nextId = firstId;

  world.fetchFn = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    const body = options.body === undefined ? null : JSON.parse(options.body);

    world.calls.push({ kind: 'fetch', method, url: url.replace(API, ''), body });

    return respond(world, { method, url: url.replace(API, ''), body }, () => {
      const number = nextId;

      nextId += 1;
      world.issues.push({ number, title: body.title, body: body.body });

      return { number, html_url: `https://github.com/${REPO}/issues/${number}` };
    });
  };

  world.execFileAsync = async (file, args) => {
    world.calls.push({ kind: 'exec', file, args });

    return { stdout: execOutput(world, args), stderr: '' };
  };

  return world;
}

/**
 * @param {object} world - the fake world.
 * @param {{method: string, url: string, body: (object|null)}} request - the request.
 * @param {() => object} createIssue - creates an issue and returns its payload.
 * @returns {{ok: boolean, status: number, json: () => Promise<unknown>}} the response.
 */
function respond(world, { method, url, body }, createIssue) {
  const reply = (payload, status = 200) => ({ ok: status < 300, status, json: async () => payload });
  const dependency = /^\/issues\/(\d+)\/dependencies\/blocked_by/.exec(url);
  const issue = /^\/issues\/(\d+)$/.exec(url);
  const parent = /^\/issues\/(\d+)\/parent$/.exec(url);

  if (method === 'POST' && url === '/issues') {
    return reply(createIssue(), 201);
  }

  if (dependency && method === 'GET') {
    return reply([...(world.blockers.get(Number(dependency[1])) ?? [])].map((number) => ({
      number, ...issueJson(world, number)
    })));
  }

  if (dependency && method === 'POST') {
    return postDependency(world, Number(dependency[1]), body.issue_id - DB_ID_OFFSET, reply);
  }

  if (issue && method === 'PATCH') {
    return patchIssue(world, Number(issue[1]), body, reply);
  }

  if (parent && method === 'GET') {
    const number = world.parents[Number(parent[1])];

    return number === undefined ? reply({ message: 'not found' }, 404) : reply({ number, ...issueJson(world, number) });
  }

  if (issue && method === 'GET' && world.failReadFor.includes(Number(issue[1]))) {
    return reply({ message: 'server error' }, 500);
  }

  if (issue && method === 'GET') {
    const { repository } = world.issueData[Number(issue[1])] ?? {};

    return reply({
      id: DB_ID_OFFSET + Number(issue[1]),
      number: Number(issue[1]),
      repository_url: `${API.replace(`/${REPO}`, '')}/${repository ?? REPO}`,
      ...createdJson(world, Number(issue[1])),
      ...issueJson(world, issue[1])
    });
  }

  return reply({ message: 'not found' }, 404);
}

/**
 * @param {object} world - the fake world.
 * @param {number} number - the issue number.
 * @param {{title: (string|undefined), body: string}} body - the PATCH payload.
 * @param {(payload: object, status?: number) => object} reply - builds a response.
 * @returns {object} `500` when failing, else `200`; the update is recorded
 *   in `world.updates` and applied to `issueData`.
 */
function patchIssue(world, number, body, reply) {
  if (world.failUpdateFor.includes(number)) {
    return reply({ message: 'server error' }, 500);
  }

  world.updates.push({ number, ...body });
  world.issueData[number] = { ...world.issueData[number], ...body };

  return reply({ number });
}

/**
 * @param {object} world - the fake world.
 * @param {number} number - the issue number.
 * @returns {object} the title and body of an issue created in this world,
 *   `{}` when it was not.
 */
function createdJson(world, number) {
  const created = world.issues.find((candidate) => candidate.number === number);

  return created ? { title: created.title, body: created.body } : {};
}

/**
 * @param {object} world - the fake world.
 * @param {number|string} number - the issue number.
 * @returns {object} the configured fields of the issue in the API's shape
 *   (labels as `{name}` objects, `repository.full_name`), `{}` when none.
 */
function issueJson(world, number) {
  const { labels, repository, ...rest } = world.issueData[Number(number)] ?? {};

  return {
    ...rest,
    ...(labels === undefined ? {} : { labels: labels.map((name) => ({ name })) }),
    ...(repository === undefined ? {} : { repository: { full_name: repository } })
  };
}

/**
 * @param {object} world - the fake world.
 * @param {number} blocked - the blocked issue number.
 * @param {number} blocker - the blocker's issue number.
 * @param {(payload: object, status?: number) => object} reply - builds a response.
 * @returns {object} the response: `500` when failing, `422` for an existing edge, else `201`.
 */
function postDependency(world, blocked, blocker, reply) {
  if (world.failDependencyFor.includes(blocked)) {
    return reply({ message: 'server error' }, 500);
  }

  const existing = world.blockers.get(blocked) ?? new Set();

  if (existing.has(blocker)) {
    return reply({ message: 'Validation Failed' }, 422);
  }

  world.blockers.set(blocked, existing.add(blocker));
  world.dependencyPosts.push({ blocked, blocker });

  return reply({}, 201);
}

/**
 * @param {object} world - the fake world.
 * @param {string[]} args - the `gh` arguments.
 * @returns {string} the stdout `gh` would print.
 */
function execOutput(world, args) {
  const [group, action] = args;

  if (group === 'label' && action === 'list') {
    return `${world.labels.join('\n')}\n`;
  }

  if (group === 'label' && action === 'create') {
    world.labels.push(args[2]);
  }

  if (group === 'issue' && action === 'edit') {
    world.labelAdds.push({
      issue: Number(args[2]),
      labels: args.flatMap((arg, index) => (args[index - 1] === '--add-label' ? [arg] : []))
    });
  }

  if (group === 'issue' && action === 'view' && args.includes('id')) {
    return `NODE_${args[2]}\n`;
  }

  return '';
}
