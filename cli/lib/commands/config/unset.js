import { lockTimeoutMs, requireTier } from '../../args.js';
import { EXIT_OK } from '../../exitCodes.js';
import { olderInstallNotes, unsetNotes } from '../../globalTarget.js';
import { hasPath, lookupKey } from '../../tierFiles.js';
import { prepareWrite, validateUnset, wasText, writeKey } from '../../writeTier.js';
import { displayFile } from './shared.js';

/** `config unset`'s own flags, beyond the global ones. */
export const options = { force: { type: 'boolean' }, 'lock-timeout': { type: 'string' }, shared: { type: 'boolean' } };

/** `config unset`'s positionals, in order. */
export const positionals = ['key'];

/** Whether `config unset` accepts the tier flags. */
export const acceptsTier = true;

/**
 * `arcanum config unset <key> <tier>`: removes one key from one tier
 * through the shared writer and its lock, after the target, file,
 * registry and skew checks. A key that is not there is a no-op (exit
 * `0`, `"changed": false`); an emptied parent object is kept. A global
 * unset removes from one of the two global files and reports when the
 * other still defines the key; one that changes the shared file may print
 * the older-install note.
 * @param {object} context - the subcommand context (see `applyUnset`).
 * @param {object} context.output - the output helpers.
 * @returns {Promise<number>} the exit code.
 */
export async function run(context) {
  const { args: [key], output } = context;
  const result = await applyUnset(context);
  const { tier, file, origin, targets, previous, changed, forced, remaining, notes, warnings } = result;
  const where = `(${tier}: ${displayFile(tier, file, targets)}`;

  output.result(
    changed ? `unset ${key}   ${where}, was: ${wasText(previous)})` : `${key} was not set   ${where})`,
    { key, tier, file, ...(origin ? { origin, remaining } : {}), changed, previous, value: null, forced }
  );
  warnings.forEach((warning) => context.warn(warning));
  notes.forEach((note) => output.note(note));

  return EXIT_OK;
}

/**
 * The body of `config unset`, without its output, shared with the
 * `config setup` wizard so both run the same checks and write.
 * @param {object} context - the subcommand context.
 * @param {string[]} context.args - `[key]`.
 * @param {(string|undefined)} context.tier - the tier flag.
 * @param {object} context.values - the parsed flags (`force`, `lock-timeout`).
 * @param {object} context.registry - the key registry.
 * @param {object} context.deps - injectable collaborators.
 * @returns {Promise<{tier: string, file: string, origin?: string, targets: object, previous: object, changed: boolean, forced: boolean, remaining: (object|null), notes: string[], warnings: string[]}>}
 *   what was removed, the key's previous state in that file, what the
 *   other global file still holds, and the notes and warnings to print.
 * @throws {Error} the first refusal that applies (a `CliError`).
 */
export async function applyUnset(context) {
  const { args: [key], values, registry, deps } = context;
  const tier = requireTier('unset', context.tier);
  const timeoutMs = lockTimeoutMs(values['lock-timeout']);
  const force = Boolean(values.force);
  const write = await prepareWrite({ ...context, tier, key, op: 'unset' }, force, () => (
    validateUnset({ registry, key, tier, force })
  ));
  const { targets, known, forced } = write;
  const request = {
    op: 'unset', file: write.file, key, known, timeoutMs, timeoutLabel: values['lock-timeout'] || '10', deps,
    global: write.global
  };

  if (tier !== 'global') {
    const previous = lookupKey(write.read.data, key);
    const changed = hasPath(write.read.data, key);

    if (changed) {
      await writeKey(request);
    }

    return { tier, file: write.file, targets, previous, changed, forced, remaining: null, notes: [], warnings: [] };
  }

  const result = await writeKey(request);
  const { changed, remaining } = result;
  const origin = changed || write.folder ? result.origin : 'shared';
  const file = result.file || (origin === 'shared' ? write.paths.shared : write.paths.harness);
  const held = result.previous;
  const previous = held === undefined || held === null ? { set: false, value: null } : { set: true, value: held };
  const { notes, warnings } = unsetNotes(key, result, write.paths);
  notes.push(...await olderInstallNotes(context, { origin, changed, paths: write.paths }));

  return { tier, file, origin, targets, previous, changed, forced, remaining, notes, warnings };
}

export default { name: 'unset', options, positionals, acceptsTier, run, applyUnset };
