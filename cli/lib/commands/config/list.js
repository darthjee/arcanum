import { EXIT_OK } from '../../exitCodes.js';
import { lookupKey, tierLabel, tierSources } from '../../tierFiles.js';
import { readTiers } from './shared.js';

/** `config list`'s own flags, beyond the global ones. */
export const options = { shared: { type: 'boolean' } };

/** `config list`'s positionals, in order. */
export const positionals = [];

/** Whether `config list` accepts the tier flags. */
export const acceptsTier = true;

/**
 * `arcanum config list [tier]`: every key set in every tier (or only the
 * given one), flattened to dotted keys, one entry per key per file, with
 * the registry description of known keys. The global tier lists both of
 * its files (`--shared`: the shared one only), shared entries labelled
 * `global (shared)` and marked `shadowed` when the harness file overrides
 * them. An entry in a tier the registry does not allow for its key is
 * marked `ignored: tier not allowed`. Reads take no lock.
 * @param {object} context - the subcommand context.
 * @param {(string|undefined)} context.tier - the tier flag, if any.
 * @param {object} context.output - the output helpers.
 * @param {object} context.registry - the key registry.
 * @returns {Promise<number>} the exit code.
 */
export async function run(context) {
  const { tier, output, registry } = context;
  const { tiers } = await readTiers(context);
  const entries = tiers.flatMap((entry) => tierEntries(entry, registry));
  const labelled = tier === undefined || entries.some((entry) => entry.origin === 'shared');
  const width = Math.max('global'.length, ...entries.map((entry) => tierLabel(entry.tier, entry.origin).length));

  output.result(entries.map((entry) => entryText(entry, labelled ? width : null)).join('\n'), { entries });

  return EXIT_OK;
}

/**
 * @param {object} tierEntry - a tier read.
 * @param {object} registry - the key registry.
 * @returns {object[]} its list entries, file by file.
 */
function tierEntries(tierEntry, registry) {
  const { tier: name, sources } = tierEntry;
  const harness = tierEntry.overrides || (sources && sources[0].read.data) || {};

  return tierSources(tierEntry).flatMap(({ origin, read }) => flatten(read.data).map(([key, value]) => {
    const entry = registry.lookup(key);
    const allowed = registry.allowsTier(key, name);
    const shadowed = origin === 'shared' && value !== null && lookupKey(harness, key).set;

    return {
      key,
      tier: name,
      value,
      known: entry !== null,
      description: entry ? entry.description : null,
      ...(origin ? { origin, shadowed } : {}),
      ...(typeof allowed === 'boolean' ? { allowed } : {})
    };
  }));
}

/**
 * Flattens a tier's content into dotted leaf keys. Non-empty objects are
 * walked; anything else (scalars, arrays, `null`, empty objects) is a leaf.
 * @param {object} data - the tier's parsed content.
 * @param {string} [prefix] - the dotted path walked so far.
 * @returns {Array<[string, unknown]>} `[key, value]` pairs, in file order.
 */
export function flatten(data, prefix = '') {
  return Object.entries(data).flatMap(([segment, value]) => {
    const key = prefix === '' ? segment : `${prefix}.${segment}`;

    if (value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0) {
      return flatten(value, key);
    }

    return [[key, value]];
  });
}

/**
 * @param {object} entry - a list entry.
 * @param {(number|null)} width - the tier label column's width, or `null`
 *   for no tier prefix.
 * @returns {string} the human line, e.g. `engine.mode = "native"   <description>`.
 */
function entryText(entry, width) {
  const prefix = width === null ? '' : `${tierLabel(entry.tier, entry.origin).padEnd(width)}  `;
  const ignored = entry.allowed === false ? '   (ignored: tier not allowed)' : '';
  const shadowed = entry.shadowed ? '   (shadowed)' : '';
  const line = `${prefix}${entry.key} = ${JSON.stringify(entry.value)}${ignored}${shadowed}`;

  return entry.description === null ? line : `${line}   ${entry.description}`;
}

export default { name: 'list', options, positionals, acceptsTier, run };
