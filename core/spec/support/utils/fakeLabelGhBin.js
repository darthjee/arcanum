import { chmod, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTempDir, removeTempDir } from './tempDir.js';

// A stateful `gh` stand-in for the label migrations: repo labels and
// labeled issues/PRs live in a JSON file that every call reads and updates,
// so a spec can assert the resulting repo, not only the calls made. Handles
// `label list|create|edit|delete`, the paginated `api` issue listing
// (only 30 items without `--paginate`) and the `api -X POST` label add.
// `failRelabel` lists the numbers whose label add fails; `failList` fails
// the issue listing. No network.
const GH_SOURCE = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

const file = path.join(__dirname, 'state.json');
const state = JSON.parse(fs.readFileSync(file, 'utf8'));
const args = process.argv.slice(2);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const find = (name) => state.labels.find((label) => same(label.name, name));
const flag = (name) => args[args.indexOf(name) + 1];
const save = () => fs.writeFileSync(file, JSON.stringify(state));
const done = (code, out = '', err = '') => {
  save();
  process.stdout.write(out);
  process.stderr.write(err);
  process.exit(code);
};
const lines = (values) => values.map((value) => value + '\\n').join('');
const eachItem = (change) => state.issues.forEach((issue) => { issue.labels = change(issue.labels); });

state.calls.push(args.join(' '));

if (args[0] === 'label') {
  const [, action, name] = args;

  if (action === 'list') {
    done(0, lines(state.labels.map((label) => label.name)));
  }

  if (action === 'create') {
    if (find(name)) done(1, '', 'label already exists\\n');
    state.labels.push({ name, color: flag('--color') });
    done(0);
  }

  const label = find(name);

  if (!label) done(1, '', 'label not found\\n');

  if (action === 'edit') {
    const old = label.name;

    Object.assign(label, { name: flag('--name'), color: flag('--color') });
    eachItem((names) => names.map((entry) => (entry === old ? label.name : entry)));
    done(0);
  }

  if (action === 'delete' && args.includes('--yes')) {
    state.labels = state.labels.filter((entry) => entry !== label);
    eachItem((names) => names.filter((entry) => entry !== label.name));
    done(0);
  }
}

if (args[0] === 'api') {
  const url = args.find((arg) => arg.startsWith('repos/'));

  if (args.includes('POST')) {
    const number = Number(url.split('/')[4]);

    if (state.failRelabel.includes(number)) done(1, '', 'HTTP 500\\n');

    const issue = state.issues.find((entry) => entry.number === number);

    issue.labels = [...new Set([...issue.labels, flag('-f').replace('labels[]=', '')])];
    done(0, '[]\\n');
  }

  if (state.failList) done(1, '', 'HTTP 502\\n');

  const query = new URL(url, 'https://api.invalid/').searchParams;
  const matches = state.issues.filter((issue) =>
    (query.get('state') === 'all' || issue.state === 'open') &&
    issue.labels.some((entry) => same(entry, query.get('labels'))));
  const page = args.includes('--paginate') ? matches : matches.slice(0, 30);

  done(0, lines(page.map((issue) => issue.number)));
}

done(1, '', 'fake gh: unrecognized invocation: ' + args.join(' ') + '\\n');
`;

/**
 * Build a temp directory holding the stateful `gh` stand-in, to be
 * prepended to `PATH`.
 * @returns {Promise<{binDir: string, seed: Function, read: Function, cleanup: Function}>}
 *   the directory; `seed({labels, issues, failRelabel, failList})` replaces
 *   the fake repo (keeping recorded calls), `read()` returns it.
 */
export async function createFakeLabelGhBin() {
  const binDir = await createTempDir('arcanum-core-fake-label-gh-');
  const ghPath = path.join(binDir, 'gh');
  const statePath = path.join(binDir, 'state.json');
  const read = async () => JSON.parse(await readFile(statePath, 'utf8'));
  const write = (state) => writeFile(statePath, JSON.stringify(state));

  await writeFile(ghPath, GH_SOURCE);
  await chmod(ghPath, 0o755);
  await write({ labels: [], issues: [], failRelabel: [], failList: false, calls: [] });

  return {
    binDir,
    read,
    seed: async (changes) => write({ ...await read(), ...changes }),
    cleanup: () => removeTempDir(binDir)
  };
}
