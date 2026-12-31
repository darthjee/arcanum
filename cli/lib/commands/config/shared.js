// Helpers shared by the `arcanum config` subcommand modules: resolving
// the targets a read needs and reading its tier files.

import path from 'node:path';
import { TargetUnavailableError } from '../../exitCodes.js';
import { readWarning, sharedSkew, tierSkew } from '../../skew.js';
import { TIERS, readGlobalSources, readTier, readTierTolerant, sharedPath, tierFile, tierLabel } from '../../tierFiles.js';

/**
 * @param {{path: string}} repo - the resolved repo target.
 * @returns {TargetUnavailableError} the "no repo" refusal for an explicit
 *   `--repo`/`--local`.
 */
export function noRepoError(repo) {
  return new TargetUnavailableError(`no repo at ${repo.path}; --repo and --local need a git repo`);
}

/**
 * Checks the account for a read of the global tier. A missing directory
 * named by `CLAUDE_CONFIG_DIR` warns that only the shared file is read (a
 * missing default one is silent); a path that is not a directory is an
 * error.
 * @param {{dir: (string|null), state: string, source: string}} account - the resolved account.
 * @param {(message: string) => void} warn - prints a stderr warning.
 * @throws {TargetUnavailableError} when the path is not a directory.
 */
export function checkAccountForRead(account, warn) {
  if (account.state === 'unresolved') {
    warn('no claude config dir resolved (CLAUDE_CONFIG_DIR and HOME are unset); the global tier is empty');
  } else if (account.state === 'missing' && account.source !== 'default') {
    warn(`claude config dir ${account.dir} does not exist; only the shared file is read`);
  } else if (account.state === 'not_directory') {
    throw new TargetUnavailableError(`claude config dir ${account.dir} is not a directory`);
  }
}

/**
 * Warns about a read file whose pointer is skewed.
 * @param {(message: string) => void} warn - prints a stderr warning.
 * @param {string} label - the file's tier label.
 * @param {(object|null)} skew - its skew.
 * @param {string} version - the CLI's version.
 */
function warnSkew(warn, label, skew, version) {
  const warning = readWarning(label, skew, version);

  if (warning !== null) {
    warn(warning);
  }
}

/**
 * @param {object} context - the subcommand context.
 * @param {(message: string) => void} context.warn - prints a stderr warning.
 * @param {string} context.version - the CLI's version.
 * @param {object} context.migrationVersions - the per-scope migration versions.
 * @param {{state: string, data: object}} read - the shared file's read.
 * @param {{state: string}} account - the resolved account.
 */
function warnSharedSkew({ warn, version, migrationVersions }, read, account) {
  if (read.state !== 'ok') {
    return;
  }

  const skew = sharedSkew(read, { cliVersion: version, migrationVersions, harnessFolder: account.state === 'ok' });

  warnSkew(warn, tierLabel('global', 'shared'), skew, version);
}

/**
 * The global tier narrowed to the shared file (`--global --shared`).
 * @param {object} context - the subcommand context.
 * @param {object} targets - the resolved targets.
 * @returns {Promise<Array<object>>} the global tier entry, or none without
 *   `HOME`; `overrides` is the harness file's content, for shadow marks.
 */
async function readSharedOnly(context, targets) {
  const { warn, env, cwd } = context;
  const file = sharedPath(env, cwd);

  if (file === null) {
    warn('HOME is unset; the shared config file is unresolved');

    return [];
  }

  const read = await readTierTolerant(file, warn);

  warnSharedSkew(context, read, targets.account);

  const harness = await readTier(tierFile('global', targets));

  return [{ tier: 'global', file, read, sources: [{ origin: 'shared', file, read }], overrides: harness.data }];
}

/**
 * Resolves the targets for a read and reads the tiers it covers: the
 * given tier, or every tier that has a target (local → repo → global).
 * With no tier and no repo, only the global tier is read, with a note.
 * Malformed files warn and read as empty; a tier ahead of the CLI, or
 * behind it with migrations pending, warns too. The global tier's `file`
 * and `read` are the harness file's and its `sources` add the shared one
 * (see `lookupTier`); with `--shared` it is the shared file alone.
 * @param {object} context - the subcommand context.
 * @param {(string|undefined)} context.tier - the tier flag, if any.
 * @param {object} [context.values] - the parsed flags (`shared`).
 * @param {() => Promise<object>} context.resolveTargets - resolves the account and repo.
 * @param {(message: string) => void} context.warn - prints a stderr warning.
 * @param {string} context.version - the CLI's version.
 * @param {object} context.migrationVersions - the per-scope migration versions.
 * @param {object} context.env - the environment.
 * @param {string} context.cwd - the working directory.
 * @param {object} [options] - read options.
 * @param {boolean} [options.allTiers] - report every tier, a tier with
 *   no target included (with `file: null`).
 * @returns {Promise<{targets: object, tiers: Array<{tier: string, file: (string|null), read: object, sources?: object[]}>}>}
 *   the resolved targets and the tiers read, in resolution order.
 * @throws {TargetUnavailableError} for an explicit `--repo`/`--local`
 *   with no repo, or a Claude config dir that is not a directory.
 */
export async function readTiers(context, { allTiers = false } = {}) {
  const { tier, values, resolveTargets, warn, version, migrationVersions, env, cwd } = context;
  const targets = await resolveTargets();
  const { repo, account } = targets;

  if (tier === 'global' && values && values.shared) {
    return { targets, tiers: await readSharedOnly(context, targets) };
  }

  if (tier !== undefined && tier !== 'global' && repo.root === null) {
    throw noRepoError(repo);
  }

  if (tier === undefined && repo.root === null) {
    warn(`no repo at ${repo.path}; reading the global tier only`);
  }

  const wanted = tier === undefined ? TIERS : [tier];

  if (wanted.includes('global')) {
    checkAccountForRead(account, warn);
  }

  const tiers = [];

  for (const name of wanted) {
    const file = tierFile(name, targets);

    if (file === null && !allTiers) {
      continue;
    }

    const read = await readTierTolerant(file, warn);

    if (read.state === 'ok') {
      warnSkew(warn, name, tierSkew(name, read, { cliVersion: version, migrationVersions }), version);
    }

    if (name !== 'global') {
      tiers.push({ tier: name, file, read });
      continue;
    }

    const sources = await readGlobalSources({ file, read }, { env, cwd, warn });

    warnSharedSkew(context, sources[1].read, account);
    tiers.push({ tier: name, file, read, sources });
  }

  return { targets, tiers };
}

/**
 * @param {string} tier - the tier.
 * @param {(string|null)} file - its file.
 * @param {{repo: {root: (string|null)}}} targets - the resolved targets.
 * @returns {string} the file for human output: repo-relative for the
 *   repo and local tiers, absolute for the global one.
 */
export function displayFile(tier, file, { repo }) {
  if (file === null) {
    return '-';
  }

  return tier === 'global' || repo.root === null ? file : path.relative(repo.root, file);
}

/**
 * @param {(object|null)} entry - a registry entry.
 * @returns {unknown} its default, or `null` when it has none.
 */
export function registryDefault(entry) {
  return entry && Object.hasOwn(entry, 'default') ? entry.default : null;
}
