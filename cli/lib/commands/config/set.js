import { lockTimeoutMs, requireTier } from '../../args.js';
import { EXIT_OK } from '../../exitCodes.js';
import { formatValue } from '../../output.js';
import { lookupKey } from '../../tierFiles.js';
import { parseValue } from '../../values.js';
import { setNotes } from '../../globalTarget.js';
import { prepareWrite, validateSet, wasText, writeKey } from '../../writeTier.js';
import { displayFile } from './shared.js';

/** `config set`'s own flags, beyond the global ones. */
export const options = {
  string: { type: 'boolean' }, force: { type: 'boolean' }, 'lock-timeout': { type: 'string' }, shared: { type: 'boolean' }
};

/** `config set`'s positionals, in order. */
export const positionals = ['key', 'value'];

/** Whether `config set` accepts the tier flags. */
export const acceptsTier = true;

/**
 * `arcanum config set <key> <value> <tier>`: writes one key to one tier
 * through the shared writer and its lock, after the target, file,
 * registry and skew checks. Nested keys keep their siblings. A global
 * write picks its file (see `planGlobalWrite`) and names it.
 * @param {object} context - the subcommand context (see `applySet`).
 * @param {object} context.output - the output helpers.
 * @returns {Promise<number>} the exit code.
 */
export async function run(context) {
  const { args: [key], output } = context;
  const { tier, file, origin, targets, previous, value, changed, forced, notes } = await applySet(context);

  output.result(
    `set ${key} = ${formatValue(value)}   (${tier}: ${displayFile(tier, file, targets)}, was: ${wasText(previous)})`,
    { key, tier, file, ...(origin ? { origin } : {}), changed, previous, value, forced }
  );
  notes.forEach((note) => output.note(note));

  return EXIT_OK;
}

/**
 * The body of `config set`, without its output, shared with the
 * `config setup` wizard so both run the same checks and write.
 * @param {object} context - the subcommand context.
 * @param {string[]} context.args - `[key, value]`.
 * @param {(string|undefined)} context.tier - the tier flag.
 * @param {object} context.values - the parsed flags (`string`, `force`,
 *   `lock-timeout`).
 * @param {object} context.registry - the key registry.
 * @param {object} context.deps - injectable collaborators.
 * @param {(raw: string) => object} [context.parseValue] - a value parser
 *   replacing `parseValue` (the shortcuts' boolean tokens and plain
 *   strings); one that throws defers its refusal to the registry check,
 *   so the target and file refusals still win.
 * @returns {Promise<{tier: string, file: string, origin?: string, targets: object, previous: object, value: unknown, changed: boolean, forced: boolean, notes: string[]}>}
 *   what was written, the key's previous state in the written file, and
 *   the stderr notes to print; `origin` only for the global tier.
 * @throws {Error} the first refusal that applies (a `CliError`).
 */
export async function applySet(context) {
  const { args: [key, raw], values, registry, deps } = context;
  const tier = requireTier('set', context.tier);
  const timeoutMs = lockTimeoutMs(values['lock-timeout']);
  const force = Boolean(values.force);
  const string = Boolean(values.string);
  const { parsed, parseError } = parseRaw(context.parseValue || ((text) => parseValue(text, { string })), raw);
  const write = await prepareWrite({ ...context, tier, key, op: 'set' }, force, () => {
    if (parseError !== null) {
      throw parseError;
    }

    return validateSet({ registry, key, tier, parsed, raw, force, string });
  });
  const { targets, known, forced } = write;
  const { value } = parsed;
  const result = await writeKey({
    op: 'set', file: write.file, key, value, known, timeoutMs, timeoutLabel: values['lock-timeout'] || '10', deps,
    global: write.global
  });

  if (tier !== 'global') {
    const previous = lookupKey(write.read.data, key);
    const changed = !previous.set || JSON.stringify(previous.value) !== JSON.stringify(value);

    return { tier, file: write.file, targets, previous, value, changed, forced, notes: [] };
  }

  const { origin, changed } = result;
  const file = result.file || (origin === 'shared' ? write.paths.shared : write.paths.harness);
  const held = result.previous;
  const previous = held === undefined || held === null ? { set: false, value: null } : { set: true, value: held };
  const notes = await setNotes(context, { key, origin, changed, paths: write.paths });

  return { tier, file, origin, targets, previous, value, changed, forced, notes };
}

/**
 * @param {(raw: string) => object} parse - the value parser.
 * @param {string} raw - the value as typed.
 * @returns {{parsed: (object|null), parseError: (unknown|null)}} the
 *   parsed value, or what the parser threw.
 */
function parseRaw(parse, raw) {
  try {
    return { parsed: parse(raw), parseError: null };
  } catch (error) {
    return { parsed: null, parseError: error };
  }
}

export default { name: 'set', options, positionals, acceptsTier, run, applySet };
