import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { harnessFile, sharedFile } from './globalFiles.js';
import KeyRegistry, { assertRegisteredConfigKey } from './KeyRegistry.js';

const TIER_NAMES = ['local', 'repo', 'global'];

/**
 * Native equivalent of `arcanum/_lib/config_chain.sh`'s
 * `config_chain_read`: resolves a namespaced config key across the
 * three arcanum config tiers, in precedence order — local state
 * (`.claude/state/arcanum-config.json`), repo config
 * (`.claude/configuration/arcanum-repo-config.json`), then global
 * config. The `global` tier is two files (located by `globalFiles.js`):
 * the harness one (`${CLAUDE_CONFIG_DIR:-$HOME/.claude}/arcanum-config.json`),
 * then the shared one (`$HOME/.arcanum/config.json`). Resolution is key
 * by key: values are never merged across files, and reading never
 * creates a file or a directory.
 * Which tiers a key is read from comes from its `keys.json` entry's
 * `tiers` (through `KeyRegistry#allowsTier`): a tier the entry does not
 * list is skipped on read and flagged `allowed: false` by `#readTiers`.
 * `tiers` only filters, it never reorders: precedence is always local,
 * repo, global. A key with no registry entry reads every tier.
 * Extracted as a standalone, reusable module (see
 * `core/lib/utils/issue/Tags.js`/`core/lib/utils/github/GithubToken.js`
 * for the same
 * one-entrypoint-then-exported-for-reuse precedent) rather than
 * embedded in whichever entrypoint needed it first.
 */
class ConfigChain {
  /**
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {object} [deps.env] - the environment to resolve
   *   `CLAUDE_CONFIG_DIR`/`HOME` from (defaults to `process.env`).
   *   Without `HOME` the shared global file is unresolved and skipped.
   * @param {import('../../context/RepoContext.js').default} [deps.repoContext] -
   *   the target repo's context, whose `repoPath` `#read` falls back to
   *   when its own `repoPath` argument is omitted. Optional, core-only —
   *   the CLI never passes it (this JSDoc type reference pulls nothing
   *   into the bundle); `RepoContext.js` itself still builds
   *   `ConfigChain` zero-arg internally and passes `repoPath` explicitly
   *   on every `#read` call.
   * @param {KeyRegistry} [deps.registry] - the key registry whose
   *   `allowsTier` decides which tiers each key is read from (defaults
   *   to the bundled `keys.json`).
   */
  constructor({ env = process.env, repoContext, registry = new KeyRegistry() } = {}) {
    this._env = env;
    this._repoContext = repoContext;
    this._registry = registry;
  }

  /**
   * Reads `<namespace>.<key1>[, <namespace>.<key2>, ...]` across the
   * config tiers each key's `keys.json` entry allows, in order (local,
   * repo, global), returning the first present-and-non-null value
   * found. A key is never tried in a tier its entry's `tiers` leaves
   * out; a key with no registry entry is tried in every tier. Within each tier, `keys` are tried in order
   * and the first one that resolves there wins; only once every key
   * has been tried and found absent/null in the current tier does the
   * chain advance to the next tier — a tier is always fully resolved
   * before the next one is consulted. In the `global` tier every key is
   * tried in the harness file before the shared one. Each key may itself be a
   * dot-separated nested path (e.g. `"agents.architect"`), resolved as
   * a nested lookup under `namespace`. A JSON `null` value at any
   * tier/key is treated the same as absent and falls through; an
   * explicit empty string (`""`) is a real value and stops the chain
   * there. A missing file, an unreadable file, or malformed JSON at
   * any tier never throws — it's treated as "no value at this tier"
   * and the chain continues, matching every other native config
   * reader's fail-open convention (`RepoConfig.js`, `AutoFixAllConfig.js`).
   * @param {string} [repoPath] - the target repo's local checkout path.
   *   When omitted (falsy/`undefined`), falls back to the constructor-
   *   injected `repoContext`'s `repoPath` — an explicit `repoPath` here
   *   always wins over a constructor-injected `repoContext`, unlike
   *   `GithubIssue.js`'s `#info`/`#create`, which unconditionally
   *   overwrite `repoPath` for their CLI entrypoint's sake.
   * @param {string} namespace - the top-level config namespace.
   * @param {...string} keys - one or more keys (each possibly a
   *   dot-separated nested path) to try, in order, within each tier.
   * @returns {Promise<*>} the raw resolved value, or `undefined` when
   *   every key in every tier is absent/null.
   * @throws {Error} when `ARCANUM_STRICT_CONFIG_KEYS=1` (specs only) and
   *   some `<namespace>.<key>` matches no `keys.json` entry.
   */
  async read(repoPath, namespace, ...keys) {
    return (await this.readWithSource(repoPath, namespace, ...keys))?.value;
  }

  /**
   * Same resolution as `#read` (it is the single resolution loop `#read`
   * wraps), but also reports where the winning value came from: which
   * tier, which tier file, and which of `keys` resolved there. An
   * explicit empty string (`""`) is reported like any other value.
   * Tiers are filtered per key from `keys.json`, like `#read`; a tier
   * file is only read when at least one of `keys` allows that tier.
   * @param {string} [repoPath] - the target repo's local checkout path.
   *   Falls back to the constructor-injected `repoContext`'s `repoPath`
   *   when omitted, like `#read`.
   * @param {string} namespace - the top-level config namespace.
   * @param {...string} keys - one or more keys (each possibly a
   *   dot-separated nested path) to try, in order, within each tier.
   * @returns {Promise<({value: unknown, tier: string, origin?: string, file: string, key: string}|undefined)>}
   *   the raw resolved `value`, its `tier` (`local`/`repo`/`global`),
   *   the absolute `file` path it came from and the winning `key` as
   *   passed; a `global` result also has `origin` (`harness` or
   *   `shared`). `undefined` when every key in every tier is absent/null.
   * @throws {Error} when `ARCANUM_STRICT_CONFIG_KEYS=1` (specs only) and
   *   some `<namespace>.<key>` matches no `keys.json` entry.
   */
  async readWithSource(repoPath, namespace, ...keys) {
    for (const key of keys) {
      assertRegisteredConfigKey(`${namespace}.${key}`, this._env);
    }

    const resolvedRepoPath = repoPath ?? this._repoContext?.repoPath;
    const files = this._tierFiles(resolvedRepoPath);

    for (const [index, tier] of TIER_NAMES.entries()) {
      const tierKeys = keys.filter((key) => this._allowsTier(namespace, key, tier) !== false);

      if (tierKeys.length === 0) {
        continue;
      }

      for (const source of this._tierSources(tier, files[index])) {
        const config = source.file ? await this._readJson(source.file) : null;
        const key = tierKeys.find((candidate) => this._tierValue(config, namespace, candidate).set);

        if (key !== undefined) {
          const { value } = this._tierValue(config, namespace, key);
          const origin = source.origin ? { origin: source.origin } : {};

          return { value, tier, ...origin, file: source.file, key };
        }
      }
    }

    return undefined;
  }

  /**
   * Reports what each of the three config tiers holds for
   * `<namespace>.<key>`, in precedence order (local, repo, global),
   * without stopping at the first hit — shadowed tiers are reported
   * too. Uses the same present-and-non-null rule and the same fail-open
   * handling as `#read`: a `null`/absent value, a missing/unreadable/
   * malformed file, or an unresolvable global path is `set: false`;
   * an explicit empty string (`""`) is `set: true`. A tier the key's
   * `keys.json` entry does not allow is still read and reported
   * (`set`/`value` as usual) but flagged `allowed: false`; an allowed
   * tier is flagged `allowed: true`. A key with no registry entry gets
   * no `allowed` field at all.
   *
   * The `global` entry covers both global files: `file`, `set`, `value`
   * and `origin` describe the effective one (the harness file when it
   * sets the key, otherwise the shared one), and `sources` reports each
   * file, harness first. When neither sets the key, `file` is the
   * harness file, or the shared one when the harness location is
   * unresolved, and there is no `origin`.
   * @param {string} [repoPath] - the target repo's local checkout path.
   *   Falls back to the constructor-injected `repoContext`'s `repoPath`
   *   when omitted, like `#read`.
   * @param {string} namespace - the top-level config namespace.
   * @param {string} key - the key (possibly a dot-separated nested path)
   *   to resolve under `namespace`.
   * @returns {Promise<Array<{tier: string, file: (string|null), set: boolean, value?: unknown,
   *   origin?: string, sources?: Array<{origin: string, file: (string|null), set: boolean, value?: unknown}>,
   *   allowed?: boolean}>>} one entry per tier, in precedence order.
   *   `file` is the tier's absolute path (`null` for an unresolvable
   *   global path); `value` is only present when `set` is `true`;
   *   `origin` (only when set) and `sources` only appear on the
   *   `global` entry; `allowed` is only present when the key matches a
   *   registry entry.
   */
  async readTiers(repoPath, namespace, key) {
    const resolvedRepoPath = repoPath ?? this._repoContext?.repoPath;
    const files = this._tierFiles(resolvedRepoPath);
    const tiers = [];

    for (const [index, tier] of TIER_NAMES.entries()) {
      const sources = [];

      for (const source of this._tierSources(tier, files[index])) {
        const config = source.file ? await this._readJson(source.file) : null;
        const { set, value } = this._tierValue(config, namespace, key);

        sources.push(set ? { ...source, set, value } : { ...source, set });
      }

      const entry = tier === 'global' ? this._globalEntry(sources) : { tier, ...sources[0] };
      const allowed = this._allowsTier(namespace, key, tier);

      tiers.push(typeof allowed === 'boolean' ? { ...entry, allowed } : entry);
    }

    return tiers;
  }

  /**
   * The absolute path of one tier's config file: local →
   * `<repo>/.claude/state/arcanum-config.json`, repo →
   * `<repo>/.claude/configuration/arcanum-repo-config.json`, global →
   * `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/arcanum-config.json`. The same
   * mapping `#read` resolves through, exposed for writers. For `global`
   * this is the harness file only, never the shared one.
   * @param {string} [repoPath] - the target repo's local checkout path.
   *   Falls back to the constructor-injected `repoContext`'s `repoPath`
   *   when omitted, like `#read`.
   * @param {string} tier - `local`, `repo` or `global`.
   * @returns {(string|null)} the tier file's absolute path, or `null`
   *   for an unknown tier, a repo tier with no repo path, or a global
   *   tier with neither `CLAUDE_CONFIG_DIR` nor `HOME` set.
   */
  tierFile(repoPath, tier) {
    const index = TIER_NAMES.indexOf(tier);

    if (index === -1) {
      return null;
    }

    if (tier === 'global') {
      const file = this._globalConfigFile();

      return file ? path.resolve(file) : null;
    }

    const resolvedRepoPath = repoPath ?? this._repoContext?.repoPath;

    if (!resolvedRepoPath) {
      return null;
    }

    return path.resolve(this._tierFiles(resolvedRepoPath)[index]);
  }

  /**
   * @param {string} tier - `local`, `repo` or `global`.
   * @param {(string|null)} tierFile - the tier's path as `#_tierFiles`
   *   gives it (the harness file for `global`).
   * @returns {Array<{origin?: string, file: (string|null)}>} the files
   *   the tier is read from, in precedence order, as absolute paths:
   *   one, or the harness and shared files for `global`.
   */
  _tierSources(tier, tierFile) {
    const resolve = (file) => (file ? path.resolve(file) : null);

    if (tier !== 'global') {
      return [{ file: resolve(tierFile) }];
    }

    return [
      { origin: 'harness', file: resolve(tierFile) },
      { origin: 'shared', file: resolve(sharedFile(this._env)) }
    ];
  }

  /**
   * @param {Array<{origin: string, file: (string|null), set: boolean, value?: unknown}>} sources -
   *   what each global file holds, harness first.
   * @returns {object} the `global` entry of `#readTiers`.
   */
  _globalEntry(sources) {
    const winner = sources.find(({ set }) => set);
    const { origin, file, set, value } = winner ?? sources.find((source) => source.file) ?? sources[0];
    const effective = winner ? { file, set, value, origin } : { file, set };

    return { tier: 'global', ...effective, sources };
  }

  /**
   * @param {string} namespace - the top-level config namespace.
   * @param {string} key - the key (possibly a dot-separated nested path).
   * @param {string} tier - `local`, `repo` or `global`.
   * @returns {boolean|null} `KeyRegistry#allowsTier` for
   *   `<namespace>.<key>`: `null` when no registry entry matches.
   */
  _allowsTier(namespace, key, tier) {
    return this._registry.allowsTier(`${namespace}.${key}`, tier);
  }

  /**
   * Single source of the per-tier resolution rule shared by `#readWithSource` and
   * `#readTiers`: resolves `<namespace>.<key>` within one tier's
   * already-parsed content and applies the present-and-non-null check.
   * Takes the parsed content (not the file) so `#readWithSource` parses each tier
   * file at most once, however many keys it tries.
   * @param {object|null} config - the tier's parsed content, or `null`
   *   when the file is missing/unreadable/malformed/not an object.
   * @param {string} namespace - the top-level config namespace.
   * @param {string} key - the key (possibly a dot-separated nested path).
   * @returns {{set: boolean, value: unknown}} `set: true` with the raw value
   *   when present and non-null; `set: false` otherwise.
   */
  _tierValue(config, namespace, key) {
    if (!config) {
      return { set: false, value: undefined };
    }

    const value = this._resolveKey(config[namespace], key);

    if (value === undefined || value === null) {
      return { set: false, value: undefined };
    }

    return { set: true, value };
  }

  /**
   * @param {string} repoPath - the target repo's local checkout path.
   * @returns {string[]} the three tier files' paths, in precedence
   *   order; the global one is the harness file (`null` when
   *   unresolvable), `#_tierSources` adds the shared one.
   */
  _tierFiles(repoPath) {
    return [
      path.join(repoPath, '.claude', 'state', 'arcanum-config.json'),
      path.join(repoPath, '.claude', 'configuration', 'arcanum-repo-config.json'),
      this._globalConfigFile()
    ];
  }

  /**
   * @returns {string|null} the harness global config file's path, or
   *   `null` when neither `CLAUDE_CONFIG_DIR` nor `HOME` is set.
   */
  _globalConfigFile() {
    return harnessFile(this._env);
  }

  /**
   * Resolves `key` (a flat key, or a dot-separated nested path) under
   * `section`, mirroring `repo_config_read`/`global_config_read`'s
   * `getpath`/direct-indexing split.
   * @param {*} section - the namespace's section value (may be
   *   `undefined`/`null`/non-object; an array counts as non-object).
   * @param {string} key - the key to resolve.
   * @returns {*} the resolved value, or `undefined` when `section`
   *   isn't a usable object or the path doesn't resolve.
   */
  _resolveKey(section, key) {
    if (!this._isObject(section)) {
      return undefined;
    }

    if (!key.includes('.')) {
      return section[key];
    }

    let current = section;

    for (const part of key.split('.')) {
      if (!this._isObject(current)) {
        return undefined;
      }

      current = current[part];
    }

    return current;
  }

  /**
   * @param {*} value - any parsed JSON value.
   * @returns {boolean} whether it is a JSON object (not `null`, not an
   *   array).
   */
  _isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  /**
   * @param {string} file - the JSON file's path.
   * @returns {Promise<object|null>} the parsed JSON content when it's a
   *   non-null object, `null` when missing/unreadable/malformed/not an
   *   object.
   */
  async _readJson(file) {
    let raw;

    try {
      raw = await readFile(file, 'utf8');
    } catch {
      return null;
    }

    try {
      const parsed = JSON.parse(raw);

      return parsed !== null && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
}

export default ConfigChain;
