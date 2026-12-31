// The global tier's two files on the write side (see
// docs/agents/architecture/arcanum-cli/targeting.md#global-files): which
// one a write is expected to change, what `GlobalConfigWriter` needs, and
// the notes a global write prints. The writer itself decides the target
// again under its locks; this preview drives the refusals, which run
// before any lock is taken.

import path from 'node:path';
import { TargetUnavailableError } from './exitCodes.js';
import { formatValue } from './output.js';
import { mayBeOlderInstall } from './skew.js';
import {
  hasPath, lookupKey, readTier, readTierForWrite, sharedPath, tierFile, tierLabel
} from './tierFiles.js';

/** The note about an arcanum install that does not read the shared file. */
export const OLDER_INSTALL_NOTE = 'this account may not read the shared config file until arcanum is updated ' +
  'and migrated (run /arcanum-update, then /arcanum-migrate)';

/**
 * @param {{account: {dir: (string|null)}}} targets - the resolved targets.
 * @param {object} context - the subcommand context.
 * @param {object} context.env - the environment.
 * @param {string} context.cwd - the working directory.
 * @returns {{harness: (string|null), shared: (string|null)}} both global
 *   files' absolute paths, `null` when unresolved.
 */
export function globalPaths(targets, { env, cwd }) {
  return { harness: tierFile('global', targets), shared: sharedPath(env, cwd) };
}

/**
 * @param {{account: {dir: (string|null)}}} targets - the resolved targets.
 * @param {object} context - the subcommand context.
 * @param {object} context.env - the environment.
 * @param {string} context.cwd - the working directory.
 * @returns {object} the environment `GlobalConfigWriter` locates the same
 *   two files from.
 */
export function writerEnv({ account }, { env, cwd }) {
  return {
    ...(account.dir === null ? {} : { CLAUDE_CONFIG_DIR: account.dir }),
    ...(env.HOME ? { HOME: path.resolve(cwd, env.HOME) } : {})
  };
}

/**
 * @returns {TargetUnavailableError} the "no shared file" refusal.
 */
function noSharedFile() {
  return new TargetUnavailableError('no shared config file resolved (HOME is unset)', {
    hint: 'pass --claude-config-dir to write a harness file'
  });
}

/**
 * The file a global `set` or `unset` is expected to change: the shared one
 * with `--shared`, the harness one with `--claude-config-dir`; otherwise a
 * set goes to the harness file when it defines the key, else the shared
 * one, and an unset to the effective file, else the one holding a `null`
 * entry, else the one looked at.
 * @param {object} args - the write.
 * @param {string} args.op - `set` or `unset`.
 * @param {string} args.key - the dotted key.
 * @param {boolean} args.shared - `--shared`.
 * @param {{account: object}} args.targets - the resolved targets.
 * @param {{harness: (string|null), shared: (string|null)}} args.paths - both files.
 * @returns {Promise<{origin: string, file: string, read: object}>} the
 *   file and its current read.
 * @throws {TargetUnavailableError} (exit `4`) when the target is the
 *   shared file and `HOME` is unset.
 * @throws {import('./exitCodes.js').FileError} (exit `7`) for a malformed
 *   file the decision or the write depends on.
 */
export async function planGlobalWrite({ op, key, shared, targets, paths }) {
  const fromShared = async () => {
    if (paths.shared === null) {
      throw noSharedFile();
    }

    return { origin: 'shared', file: paths.shared, read: await readTierForWrite(paths.shared) };
  };

  if (shared) {
    return fromShared();
  }

  const { account } = targets;
  const present = account.state === 'ok';
  const read = present ? await readTierForWrite(paths.harness) : await readTier(null);
  const harness = { origin: 'harness', file: paths.harness, read };

  if (account.source === 'flag' || lookupKey(read.data, key).set) {
    return harness;
  }

  if (op === 'set') {
    return fromShared();
  }

  return planUnset({ key, harness, present, fromShared, sharedFile: paths.shared });
}

/**
 * The default unset of a key the harness file does not define.
 * @param {object} args - the unset.
 * @param {string} args.key - the dotted key.
 * @param {object} args.harness - the harness plan.
 * @param {boolean} args.present - whether the harness folder exists.
 * @param {() => Promise<object>} args.fromShared - plans the shared file.
 * @param {(string|null)} args.sharedFile - the shared file.
 * @returns {Promise<{origin: string, file: string, read: object}>} the plan.
 */
async function planUnset({ key, harness, present, fromShared, sharedFile }) {
  const holds = hasPath(harness.read.data, key);
  const read = await readTier(sharedFile);

  if (lookupKey(read.data, key).set) {
    return fromShared();
  }

  if (holds) {
    return harness;
  }

  // A malformed shared file is refused here; one holding a `null` is the target.
  const shared = sharedFile === null ? null : await fromShared();

  if (shared !== null && (!present || hasPath(shared.read.data, key))) {
    return shared;
  }

  return present ? harness : fromShared();
}

/**
 * The file a global write is expected to change, for a confirmation
 * question; a refusal falls back to the harness file (the write itself
 * reports it).
 * @param {object} context - the subcommand context.
 * @param {object} args - the write.
 * @param {string} args.op - `set` or `unset`.
 * @param {string} args.key - the dotted key.
 * @param {object} args.targets - the resolved targets.
 * @returns {Promise<(string|null)>} the file, `null` when unresolved.
 */
export async function expectedGlobalFile(context, { op, key, targets }) {
  const paths = globalPaths(targets, context);

  try {
    return (await planGlobalWrite({ op, key, shared: false, targets, paths })).file;
  } catch {
    return paths.harness || paths.shared;
  }
}

/**
 * @param {object} context - the subcommand context (`env`, `cwd`,
 *   `migrationVersions`, `resolveTargets`).
 * @param {object} write - the global set done.
 * @param {string} write.key - the key.
 * @param {string} write.origin - the file written.
 * @param {boolean} write.changed - whether it changed.
 * @param {{harness: (string|null)}} write.paths - both files.
 * @returns {Promise<string[]>} the notes: with `--shared`, a harness file
 *   still overriding the key; then the older-install note.
 */
export async function setNotes(context, { key, origin, changed, paths }) {
  const notes = [];

  if (context.values.shared && origin === 'shared' && paths.harness !== null) {
    const found = lookupKey((await readTier(paths.harness)).data, key);

    if (found.set) {
      notes.push(`the harness file ${paths.harness} still overrides ${key} (value: ${formatValue(found.value)})`);
    }
  }

  return [...notes, ...await olderInstallNotes(context, { origin, changed, paths })];
}

/**
 * The note a global `set` or `unset` prints when it changed the shared file
 * and the harness file's account may run an arcanum that does not read it.
 * @param {object} context - the subcommand context.
 * @param {object} context.migrationVersions - the per-scope migration versions.
 * @param {object} write - the global write done.
 * @param {string} write.origin - the file written.
 * @param {boolean} write.changed - whether it changed.
 * @param {{harness: (string|null)}} write.paths - both files.
 * @returns {Promise<string[]>} the older-install note, or nothing.
 */
export async function olderInstallNotes({ migrationVersions }, { origin, changed, paths }) {
  if (!changed || origin !== 'shared' || paths.harness === null) {
    return [];
  }

  const harness = await readTier(paths.harness);

  return mayBeOlderInstall(harness, migrationVersions || {}) ? [OLDER_INSTALL_NOTE] : [];
}

/**
 * @param {string} key - the key.
 * @param {{remaining: (object|null), sharedUnchecked: boolean}} result - the
 *   writer's unset result.
 * @param {{shared: (string|null)}} paths - both files.
 * @returns {{notes: string[], warnings: string[]}} the note naming the
 *   other file when it still defines the key, and the warning for a shared
 *   file that could not be checked.
 */
export function unsetNotes(key, { remaining, sharedUnchecked }, paths) {
  const notes = remaining === null ? [] : [
    `${key} is still set in the ${tierLabel('global', remaining.origin)} file ${remaining.file} ` +
    `(value: ${formatValue(remaining.value)})`
  ];
  const warnings = sharedUnchecked && paths.shared !== null
    ? [`the shared file ${paths.shared} could not be checked`]
    : [];

  return { notes, warnings };
}
