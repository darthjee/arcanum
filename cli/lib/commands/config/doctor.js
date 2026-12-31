import { EXIT_FILE, EXIT_OK, EXIT_VALIDATION } from '../../exitCodes.js';
import { OLDER_INSTALL_NOTE } from '../../globalTarget.js';
import { mayBeOlderInstall } from '../../skew.js';
import { isMalformed, tierLabel, tierSources } from '../../tierFiles.js';
import { flatten } from './list.js';
import { displayFile, readTiers } from './shared.js';

/** `config doctor`'s own flags, beyond the global ones. */
export const options = {};

/** `config doctor`'s positionals, in order. */
export const positionals = [];

/** Whether `config doctor` accepts the tier flags. */
export const acceptsTier = false;

/**
 * `arcanum config doctor`: reads every tier like `config list` and reports
 * only the problems: unknown keys, values in a tier their key does not
 * allow, and values the registry rejects. Both global files are scanned,
 * their entries carrying `origin`; a shadowed value is not a problem.
 * Never writes and takes no lock. Exits 7 when a scanned file is
 * malformed, else 3 when there is a problem, else 0.
 * @param {object} context - the subcommand context.
 * @param {object} context.output - the output helpers.
 * @param {object} context.registry - the key registry.
 * @returns {Promise<number>} the exit code.
 */
export async function run(context) {
  const { output, registry, migrationVersions } = context;
  const { targets, tiers } = await readTiers(context, { allTiers: true });
  const files = tiers.flatMap((entry) => tierSources(entry).map((source) => ({ tier: entry.tier, ...source })));
  const problems = [];
  const skipped = [];
  const malformed = [];

  for (const { tier, origin, file, read } of files) {
    const from = origin ? { origin } : {};

    if (file === null) {
      skipped.push({ tier, ...from, reason: 'no target for this tier' });
    } else if (read.state === 'missing') {
      skipped.push({ tier, ...from, reason: 'file does not exist' });
    } else if (isMalformed(read.state)) {
      malformed.push({ tier, ...from, file, error: read.error });
    } else {
      problems.push(...tierProblems({ tier, ...from, file }, read.data, registry));
    }
  }

  const data = { problems, skipped, malformed };

  output.result(humanReport(data, files, targets), data);

  if (hasOlderInstallRisk(files, migrationVersions || {})) {
    output.note(OLDER_INSTALL_NOTE);
  }

  if (malformed.length > 0) {
    return EXIT_FILE;
  }

  return problems.length > 0 ? EXIT_VALIDATION : EXIT_OK;
}

/**
 * @param {object[]} files - the files scanned.
 * @param {object} migrationVersions - the per-scope migration versions.
 * @returns {boolean} whether the shared file holds a preference the
 *   account's arcanum may not read.
 */
function hasOlderInstallRisk(files, migrationVersions) {
  const harness = files.find((source) => source.origin === 'harness');
  const shared = files.find((source) => source.origin === 'shared');
  const holds = flatten(shared.read.data).some(([key, value]) => key.split('.')[0] !== 'migrations' && !isEmpty(value));

  return holds && mayBeOlderInstall(harness.read, migrationVersions);
}

/**
 * @param {unknown} value - a leaf value.
 * @returns {boolean} whether it holds nothing: `null` or an empty object.
 */
function isEmpty(value) {
  return value === null || (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0);
}

/**
 * @param {{tier: string, origin?: string, file: string}} source - the file scanned.
 * @param {object} content - its parsed content.
 * @param {object} registry - the key registry.
 * @returns {object[]} the problems found in it.
 */
function tierProblems(source, content, registry) {
  const found = [];

  for (const [key, value] of flatten(content)) {
    if (isEmpty(value)) {
      continue;
    }

    const problem = classify(key, value, source, registry);

    if (problem !== null) {
      found.push({ ...source, key, value, ...problem });
    }
  }

  return found;
}

/**
 * @param {string} key - the dotted key.
 * @param {unknown} value - its value.
 * @param {{tier: string, origin?: string}} source - the file it is in.
 * @param {object} registry - the key registry.
 * @returns {(object|null)} `{ kind, ..., hint }`, or `null` when fine.
 */
function classify(key, value, { tier, origin }, registry) {
  const entry = registry.lookup(key);
  const flags = origin === 'shared' ? `--${tier} --shared` : `--${tier}`;

  if (entry === null) {
    return { kind: 'unknown', hint: `arcanum config unset ${key} ${flags}` };
  }

  if (!entry.tiers.includes(tier)) {
    const target = registry.defaultTier(key);

    return {
      kind: 'tier',
      allowed_tiers: [...entry.tiers],
      hint: `arcanum config set ${key} ${JSON.stringify(value)} --${target}, then arcanum config unset ${key} ${flags}`
    };
  }

  if (entry.read_only === true) {
    return null;
  }

  const result = registry.check('set', key, tier, value);

  if (result.ok) {
    return null;
  }

  const details = { ...result };

  delete details.ok;
  delete details.key;

  return {
    kind: 'invalid',
    ...details,
    hint: `arcanum config set ${key} <valid value> ${flags}, or arcanum config unset ${key} ${flags}`
  };
}

/**
 * @param {{problems: object[], skipped: object[], malformed: object[]}} data - the report.
 * @param {object[]} files - the files scanned, in resolution order.
 * @param {object} targets - the resolved targets.
 * @returns {string} the human report.
 */
function humanReport({ problems, skipped, malformed }, files, targets) {
  const lines = [];

  for (const { tier, origin, file } of files) {
    const own = problems.filter((problem) => problem.tier === tier && problem.origin === origin);

    if (own.length === 0) {
      continue;
    }

    lines.push(`${tier} (${displayFile(tier, file, targets)}):`);

    for (const problem of own) {
      lines.push(`  ${problem.key} = ${JSON.stringify(problem.value)}   ${problemText(problem)}`);
      lines.push(`    hint: ${problem.hint}`);
    }
  }

  if (problems.length === 0 && malformed.length === 0) {
    lines.push('no problems found');
  }

  for (const { tier, file, error } of malformed) {
    lines.push(`${tier} (${displayFile(tier, file, targets)}): malformed, not scanned${error ? ` (${error})` : ''}`);
  }

  for (const { tier, origin, reason } of skipped) {
    lines.push(`${tierLabel(tier, origin)}: skipped (${reason})`);
  }

  return lines.join('\n');
}

/**
 * @param {object} problem - a problem.
 * @returns {string} its one-line description.
 */
function problemText(problem) {
  if (problem.kind === 'unknown') {
    return 'unknown key';
  }

  if (problem.kind === 'tier') {
    return `ignored: tier not allowed (allowed: ${problem.allowed_tiers.join(', ')})`;
  }

  return `invalid: ${problem.reason}`;
}

export default { name: 'doctor', options, positionals, acceptsTier, run };
