import ConfigChain from '../../../../shared/lib/config/ConfigChain.js';
import GlobalConfigWriter from '../../../../shared/lib/config/GlobalConfigWriter.js';
import KeyRegistry from '../../../../shared/lib/config/KeyRegistry.js';
import BooleanKeyConfig from './BooleanKeyConfig.js';
import { reportGlobalWrite } from './reportGlobalWrite.js';

/**
 * Shared base for the native `config.sh` equivalents that store their
 * `true`/`false` keys under a namespace of the shared, three-tier
 * config files, re-deriving `arcanum/_lib/repo_config.sh`'s
 * `repo_config_read`/`repo_config_write` logic natively
 * (`shared/lib/config/RepoConfig.js` covers an unrelated,
 * single-tier read). Currently backs `AutoFixAllConfig` and
 * `MonitorIssuesConfig`.
 *
 * Values live under `.<namespace>.<key>` of one tier file. Writes
 * (`set`/`toggle`) target the key's default tier in `keys.json`
 * (`KeyRegistry#defaultTier`): `.claude/state/arcanum-config.json`
 * (local) or `.claude/configuration/arcanum-repo-config.json` (repo),
 * mapped by `ConfigChain#tierFile`. A key the registry doesn't know is
 * written to the repo file. A global-tier write goes through
 * `GlobalConfigWriter`, which picks the harness or the shared file,
 * takes its own locks and never overwrites a malformed one; the outcome
 * is reported on stderr like the shell's `global_config_write` (see
 * `reportGlobalWrite`), a skipped or refused write included (every one
 * is refused inside a container), and stdout and the exit code don't
 * change. A key registered in `keys.json` is
 * read through `ConfigChain`, so its entry's `tiers` decide which tier
 * files are consulted (a JSON `null` there falls through, like any
 * chain read, and the global tier also falls back to the shared
 * `~/.arcanum/config.json`); an unregistered key
 * is read straight from the repo file, as `repo_config_read` does.
 * Legacy per-skill files (e.g. `auto-fix-all.json`) are never read nor
 * used to seed a write. Local and repo writes are guarded by
 * `<target file>.lock`, the same lock `repo_config_write` takes. The 4
 * subcommands, validation and atomic writes come from
 * `BooleanKeyConfig`. All repo paths resolve under `repoPath`.
 */
class NamespacedBooleanKeyConfig extends BooleanKeyConfig {
  /**
   * @param {object} options - the namespace layout and collaborators.
   * @param {string} options.namespace - the top-level key the values
   *   live under (e.g. `auto-fix-all`).
   * @param {import('../../../../shared/lib/file/Lock.js').default} [options.lock] - the
   *   lock/mutate/release helper used to guard writes.
   * @param {KeyRegistry} [options.registry] - the key registry deciding
   *   which keys read through `configChain` and which tier each key is
   *   written to (defaults to the bundled `keys.json`).
   * @param {ConfigChain} [options.configChain] - the tier chain registered
   *   keys are read through, also mapping a tier to its file (defaults
   *   to one built on `registry`).
   * @param {GlobalConfigWriter} [options.globalWriter] - the writer of
   *   the global tier (defaults to one on `process.env` and `lock`).
   */
  constructor({
    namespace, lock,
    registry = new KeyRegistry(), configChain = new ConfigChain({ registry }),
    globalWriter = new GlobalConfigWriter({ lock })
  }) {
    super({ lock });
    this._globalWriter = globalWriter;
    this._namespace = namespace;
    this._registry = registry;
    this._configChain = configChain;
  }

  /**
   * Native implementation of `config.sh toggle <key>`. A global-tier key
   * flips the chain-resolved value inside `GlobalConfigWriter#update`,
   * under its locks; the flipped value is printed even when the write is
   * skipped or refused.
   * @param {string} repoPath - the directory the config files resolve under.
   * @param {string} key - the config key to toggle.
   * @returns {Promise<string>} `<new_value>\n`, the flipped value.
   * @throws {Error} `Error: toggle requires a key` when `key` is missing.
   */
  async toggle(repoPath, key) {
    this._requireKey('toggle', key);

    if (!this._isGlobalKey(key)) {
      return super.toggle(repoPath, key);
    }

    // May run twice, so it only reads.
    const flip = async () => (await this._resolve(repoPath, key)) !== 'true';
    const result = await reportGlobalWrite(
      `${this._namespace}.${key}`,
      () => this._globalWriter.update({ namespace: this._namespace, key, mutate: flip })
    );

    return `${result?.value ?? await flip()}\n`;
  }

  /**
   * @param {string} repoPath - the directory the config files resolve under.
   * @param {string} key - the config key.
   * @returns {string} `<target file>.lock` of a local or repo key,
   *   matching `repo_config_write`.
   */
  _lockFile(repoPath, key) {
    return `${this._newFileForKey(repoPath, key)}.lock`;
  }

  /**
   * Runs `fn` under `key`'s lock, or without one for a global-tier key,
   * whose locks `GlobalConfigWriter` takes itself.
   * @param {string} repoPath - the directory the config files resolve under.
   * @param {string} key - the config key being written.
   * @param {() => Promise<string|void>} fn - the async mutation to run.
   * @returns {Promise<string|void>} `fn`'s result.
   */
  async _withLock(repoPath, key, fn) {
    if (this._isGlobalKey(key)) {
      return fn();
    }

    return super._withLock(repoPath, key, fn);
  }

  /**
   * Writes `key` = `value`: through `GlobalConfigWriter` for a
   * global-tier key, else to the key's tier file.
   * @param {string} repoPath - the directory the config files resolve under.
   * @param {string} key - the config key to write.
   * @param {boolean} value - the JSON boolean to store.
   * @returns {Promise<void>} resolves once written, skipped or refused.
   */
  async _write(repoPath, key, value) {
    if (!this._isGlobalKey(key)) {
      await super._write(repoPath, key, value);

      return;
    }

    await reportGlobalWrite(
      `${this._namespace}.${key}`,
      () => this._globalWriter.write({ namespace: this._namespace, key, value })
    );
  }

  /**
   * @param {string} repoPath - the directory the config files resolve under.
   * @param {string} key - the config key to read.
   * @returns {Promise<string|undefined>} the resolved value, compact
   *   JSON-stringified exactly as `repo_config_read`'s `jq -c` output
   *   would be (e.g. the stored JSON boolean `true` reads back as the
   *   string `"true"`), or `undefined` if absent. A registered key
   *   resolves through `ConfigChain` (its `keys.json` tiers only, `null`
   *   falling through); an unregistered one through its new file only.
   */
  async _readValue(repoPath, key) {
    const value = await this._readNewValue(repoPath, key);

    return value === undefined ? undefined : JSON.stringify(value);
  }

  /**
   * @param {string} repoPath - the directory the config files resolve under.
   * @param {string} key - the config key to read.
   * @returns {Promise<unknown>} the raw value from the namespaced
   *   config, or `undefined` when it isn't there.
   */
  async _readNewValue(repoPath, key) {
    if (this._registry.lookup(`${this._namespace}.${key}`)) {
      return this._configChain.read(repoPath, this._namespace, key);
    }

    const newConfig = await this._readJson(this._configChain.tierFile(repoPath, 'repo'));
    const namespaceSection = newConfig[this._namespace];

    if (namespaceSection && Object.prototype.hasOwnProperty.call(namespaceSection, key)) {
      return namespaceSection[key];
    }

    return undefined;
  }

  /**
   * Read-merge step for `set`/`toggle`: sets `.<namespace>.<key>` on the
   * new file, keeping its other namespaces and keys. A missing namespace
   * starts as `{}`.
   * @param {string} repoPath - the directory the config files resolve under.
   * @param {string} key - the config key to write.
   * @param {boolean} value - the JSON boolean to store.
   * @returns {Promise<{file: string, content: object}>} the write target.
   */
  async _buildUpdate(repoPath, key, value) {
    const newFile = this._newFileForKey(repoPath, key);
    const base = await this._readJson(newFile);

    return {
      file: newFile,
      content: { ...base, [this._namespace]: { ...(base[this._namespace] ?? {}), [key]: value } }
    };
  }

  /**
   * @param {string} key - the config key.
   * @returns {string} the tier `key` is written to: `<namespace>.<key>`'s
   *   default tier in `keys.json`, `repo` for a key the registry doesn't
   *   know.
   */
  _tierForKey(key) {
    return this._registry.defaultTier(`${this._namespace}.${key}`) ?? 'repo';
  }

  /**
   * @param {string} key - the config key.
   * @returns {boolean} whether `key` is written to the global tier.
   */
  _isGlobalKey(key) {
    return this._tierForKey(key) === 'global';
  }

  /**
   * @param {string} repoPath - the directory the config files resolve under.
   * @param {string} key - the config key.
   * @returns {string|null} the local or repo file `key` is written to, or
   *   `null` for a global-tier key, whose file `GlobalConfigWriter` picks
   *   at write time.
   */
  _newFileForKey(repoPath, key) {
    return this._isGlobalKey(key) ? null : this._configChain.tierFile(repoPath, this._tierForKey(key));
  }
}

export default NamespacedBooleanKeyConfig;
