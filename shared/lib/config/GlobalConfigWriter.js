import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import Lock from '../file/Lock.js';
import ConfigError from './ConfigError.js';
import { harnessFile, inContainer, sharedFile } from './globalFiles.js';
import RepoConfigWriter from './RepoConfigWriter.js';

const HARNESS_FILE_NAME = 'arcanum-config.json';
const BOM = '\uFEFF';

/**
 * Writes to the `global` tier, which is two files (see `globalFiles.js`):
 * the harness one and the shared one. Each call picks one of them:
 *
 * - `claudeConfigDir` names that harness file, `shared: true` names the
 *   shared file (passing both is a `TypeError`);
 * - otherwise a set or update writes the harness file when it *defines*
 *   the key (a non-`null` value at the full path), else the shared file,
 *   and an unset removes the key from the effective file (else a `null`
 *   entry, from the harness file first).
 *
 * The choice is made under the lock: harness lock first (skipped when
 * that directory is unresolved or missing), then the shared lock when the
 * shared file is read or written; `shared: true` takes only the shared
 * one. `timeoutMs` bounds each lock separately. Serialization and atomic
 * writes are `RepoConfigWriter`'s.
 *
 * A malformed file (unreadable, not UTF-8, not JSON or not an object; an
 * empty file is `{}`) is never overwritten: it throws `ConfigError`
 * `MALFORMED` when the call depends on it. `UNWRITABLE` means the
 * target's directory cannot hold the file, `NOT_AN_OBJECT` that a value
 * on the way to the key is not an object. `ConfigError#file` names the
 * config file. Neither the shared file nor `~/.arcanum/` is created by a
 * call that writes nothing.
 *
 * Inside a container (`inContainer`) every call is refused: nothing is
 * read, locked, created or written, and the result has `changed: false`,
 * `file: null` and `skipped: 'container'`. Its `origin` is the file named
 * by `shared` or `claudeConfigDir`, else `null` (choosing it would mean
 * reading the files). Reporting the refusal is the caller's job.
 */
class GlobalConfigWriter {
  /**
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {object} [deps.env] - the environment locating both files
   *   (`CLAUDE_CONFIG_DIR`, `HOME`, `ARCANUM_IN_DOCKER`,
   *   `ARCANUM_HOST_HOME`; defaults to `process.env`).
   * @param {Lock} [deps.lock] - the lock helper.
   * @param {object} [deps.fs] - `fs/promises`-compatible `readFile`,
   *   `writeFile`, `rename`, `mkdir` and `stat` implementations.
   */
  constructor({ env = process.env, lock = new Lock(), fs = {} } = {}) {
    this._env = env;
    this._fs = { readFile, writeFile, rename, mkdir, stat, ...fs };
    this._writer = new RepoConfigWriter({ lock, fs: this._fs });
  }

  /**
   * Sets one key.
   * @param {object} args - the write's arguments.
   * @param {string} [args.namespace] - the top-level namespace key;
   *   omitted for a top-level key.
   * @param {string} args.key - the key (or dot-separated path).
   * @param {*} args.value - the JSON-serializable value.
   * @param {boolean} [args.shared] - write the shared file.
   * @param {string} [args.claudeConfigDir] - write the harness file in
   *   this directory, which must exist.
   * @param {number} [args.timeoutMs] - bound on waiting for each lock.
   * @returns {Promise<{changed: boolean, file: (string|null), origin: (string|null),
   *   previous: unknown, skipped: (string|null)}>} `origin` (`harness` or
   *   `shared`) is the targeted file and `file` its path, `null` when
   *   nothing was written; `previous` is what that file held; `skipped`
   *   is `'unresolved'` when the target is the shared file and `HOME` is
   *   unset, or `'container'` (see the class comment).
   * @throws {ConfigError} `MALFORMED`, `NOT_AN_OBJECT` or `UNWRITABLE`
   *   (nothing is written).
   */
  async write({ namespace, key, value, shared, claudeConfigDir, timeoutMs }) {
    const result = await this._modify({
      namespace, key, shared, claudeConfigDir, timeoutMs, compute: () => value, seeded: false
    });

    return {
      changed: result.changed,
      file: result.file,
      origin: result.origin,
      previous: result.previous,
      skipped: result.skipped
    };
  }

  /**
   * Read-modify-write of one key. The target is `write`'s; `mutate` gets
   * a copy of the effective value (the harness file's when it defines the
   * key, else the shared file's; with `shared`, the shared file's only),
   * `undefined` when absent. A result deep-equal to it writes nothing.
   * With `claudeConfigDir`, a malformed shared file is not read from.
   * @param {object} args - the update's arguments.
   * @param {string} [args.namespace] - the top-level namespace key.
   * @param {string} args.key - the key (or dot-separated path).
   * @param {function(unknown): (unknown|Promise<unknown>)} args.mutate -
   *   returns, or resolves to, the new value (never `undefined`). Not
   *   called when the write is skipped. It runs again only if another
   *   process creates the shared file between the read and the lock.
   * @param {boolean} [args.shared] - target the shared file.
   * @param {string} [args.claudeConfigDir] - target the harness file in
   *   this directory.
   * @param {number} [args.timeoutMs] - bound on waiting for each lock.
   * @returns {Promise<{changed: boolean, file: (string|null), origin: (string|null),
   *   previous: unknown, value: unknown, skipped: (string|null)}>} like
   *   `write`, except that `previous` is the value `mutate` received and
   *   `value` the value after the call.
   * @throws {TypeError} when `mutate` returns `undefined`.
   * @throws {ConfigError} `MALFORMED`, `NOT_AN_OBJECT` or `UNWRITABLE`
   *   (nothing is written).
   */
  async update({ namespace, key, mutate, shared, claudeConfigDir, timeoutMs }) {
    const compute = async (current) => {
      const next = await mutate(structuredClone(current));

      if (next === undefined) {
        throw new TypeError('update\'s mutate must return a value; use unset to delete');
      }

      return next;
    };

    return this._modify({ namespace, key, shared, claudeConfigDir, timeoutMs, compute, seeded: true });
  }

  /**
   * Removes one key from one file per call. A missing key writes nothing.
   * @param {object} args - the unset's arguments.
   * @param {string} [args.namespace] - the top-level namespace key.
   * @param {string} args.key - the key (or dot-separated path).
   * @param {boolean} [args.shared] - touch only the shared file.
   * @param {string} [args.claudeConfigDir] - touch only the harness file
   *   in this directory, which must exist.
   * @param {number} [args.timeoutMs] - bound on waiting for each lock.
   * @returns {Promise<{changed: boolean, file: (string|null), origin: (string|null),
   *   previous: unknown, remaining: ({origin: string, file: string, value: unknown}|null),
   *   sharedUnchecked: boolean}>} `origin` is the file changed, or the one
   *   looked at when nothing was; `previous` is the removed value;
   *   `remaining` is the other file when it still defines the key;
   *   `sharedUnchecked` is `true` when the shared file is malformed, or
   *   named by `shared` while `HOME` is unset. Inside a container the
   *   result also has `skipped: 'container'`, and nothing is looked at.
   * @throws {ConfigError} `MALFORMED` or `UNWRITABLE` (nothing is
   *   written).
   */
  async unset({ namespace, key, shared, claudeConfigDir, timeoutMs }) {
    const context = { keyPath: GlobalConfigWriter._keyPath(namespace, key), timeoutMs };

    GlobalConfigWriter._assertOneTarget(shared, claudeConfigDir);

    if (inContainer(this._env)) {
      return {
        ...GlobalConfigWriter._unchanged(GlobalConfigWriter._namedOrigin(shared, claudeConfigDir)),
        skipped: 'container'
      };
    }

    if (shared) {
      return this._unsetShared(context);
    }

    if (claudeConfigDir) {
      const file = await this._explicitHarnessFile(claudeConfigDir);

      return this._writer._withLock(file, async () => {
        const harness = { file, data: await this._readStrict(file) };

        return this._unsetHarness(context, harness);
      }, { timeoutMs });
    }

    const file = this._harnessFile();

    if (file === null || !(await this._hasDirectory(file))) {
      return this._unsetDefault(context, { file, data: {} });
    }

    return this._writer._withLock(file, async () => {
      const harness = { file, data: await this._readStrict(file) };

      return GlobalConfigWriter._lookup(harness.data, context.keyPath).defined
        ? this._unsetHarness(context, harness)
        : this._unsetDefault(context, harness);
    }, { timeoutMs });
  }

  /**
   * Picks the target of a set or update, locks it and applies `compute`.
   * @param {object} request - `write`/`update`'s arguments plus `compute`
   *   (current value to new value) and `seeded` (whether the current
   *   value is the effective one rather than the target file's).
   * @returns {Promise<object>} `update`'s result.
   */
  async _modify(request) {
    const { namespace, key, shared, claudeConfigDir, timeoutMs } = request;

    GlobalConfigWriter._assertOneTarget(shared, claudeConfigDir);

    if (inContainer(this._env)) {
      return {
        changed: false,
        file: null,
        origin: GlobalConfigWriter._namedOrigin(shared, claudeConfigDir),
        previous: undefined,
        value: undefined,
        skipped: 'container'
      };
    }

    const context = { ...request, keyPath: GlobalConfigWriter._keyPath(namespace, key), segments: key.split('.') };

    if (shared) {
      return this._modifyShared(context);
    }

    if (claudeConfigDir) {
      const file = await this._explicitHarnessFile(claudeConfigDir);

      return this._writer._withLock(file, async () => {
        const data = await this._readStrict(file);

        return this._modifyExplicitHarness(context, { file, data });
      }, { timeoutMs });
    }

    const file = this._harnessFile();

    if (file === null || !(await this._hasDirectory(file))) {
      return this._modifyShared(context);
    }

    return this._writer._withLock(file, async () => {
      const data = await this._readStrict(file);

      if (GlobalConfigWriter._lookup(data, context.keyPath).defined) {
        return this._modifyHarness(context, { file, data });
      }

      return this._modifyShared(context);
    }, { timeoutMs });
  }

  /**
   * @param {object} context - the request's context.
   * @returns {Promise<object>} the result of targeting the shared file.
   */
  async _modifyShared(context) {
    const file = this._sharedFile();

    if (file === null) {
      return {
        changed: false, file: null, origin: 'shared', previous: undefined, value: undefined, skipped: 'unresolved'
      };
    }

    return this._onShared(file, context.timeoutMs, async () => {
      const data = await this._readStrict(file);
      const { result, config } = await this._apply(context, { origin: 'shared', file, data });

      return { result, config };
    });
  }

  /**
   * Targets a harness file named by `claudeConfigDir`: an update of a key
   * it does not define starts from the shared value, read under the
   * shared lock.
   * @param {object} context - the request's context.
   * @param {{file: string, data: object}} harness - the harness file.
   * @returns {Promise<object>} the result.
   */
  async _modifyExplicitHarness(context, harness) {
    const file = this._sharedFile();
    const needsSeed = context.seeded && !GlobalConfigWriter._lookup(harness.data, context.keyPath).defined;

    if (!needsSeed || file === null) {
      return this._modifyHarness(context, harness);
    }

    return this._onShared(file, context.timeoutMs, async () => {
      const { data } = await this._read(file);
      const seed = GlobalConfigWriter._lookup(data, context.keyPath);

      return { result: await this._modifyHarness(context, harness, seed), config: null };
    });
  }

  /**
   * Applies the request to the (locked) harness file and writes it.
   * @param {object} context - the request's context.
   * @param {{file: string, data: object}} harness - the harness file.
   * @param {{defined: boolean, value: unknown}} [seed] - the shared
   *   file's value, to start from when it is defined.
   * @returns {Promise<object>} the result.
   */
  async _modifyHarness(context, { file, data }, seed) {
    const { result, config } = await this._apply(context, { origin: 'harness', file, data, seed });

    if (config !== null) {
      await this._writer._writeAtomic(file, config);
    }

    return result;
  }

  /**
   * Computes the new contents of the target file, without writing.
   * @param {object} context - the request's context.
   * @param {object} target - the file to change.
   * @param {string} target.origin - `harness` or `shared`.
   * @param {string} target.file - its path.
   * @param {object} target.data - its parsed content, mutated.
   * @param {{defined: boolean, value: unknown}} [target.seed] - the value
   *   to start from instead, when defined.
   * @returns {Promise<{result: object, config: (object|null)}>} the result
   *   and the object to write, `null` when nothing changes.
   * @throws {ConfigError} `NOT_AN_OBJECT` when the target cannot be
   *   indexed down to the key.
   */
  async _apply(context, { origin, file, data, seed }) {
    const { namespace, segments, compute, seeded } = context;
    const held = namespace === undefined
      ? RepoConfigWriter._getPath(data, segments, '', file)
      : RepoConfigWriter._readSection(data, namespace, segments, file);
    const current = seed?.defined ? seed.value : held;
    const next = await compute(current);
    const previous = seeded ? current : held;

    if (RepoConfigWriter._deepEqual(next, previous)) {
      return { result: { changed: false, file: null, origin, previous, value: previous, skipped: null }, config: null };
    }

    if (namespace === undefined) {
      RepoConfigWriter._setPath(data, segments, next, '', file);
    } else {
      this._writer._setNamespaced(data, namespace, segments, next, file);
    }

    return { result: { changed: true, file, origin, previous, value: next, skipped: null }, config: data };
  }

  /**
   * Removes the key from the (locked) harness file and reports what the
   * shared file still holds, without refusing when it is malformed.
   * @param {object} context - the unset's context.
   * @param {{file: string, data: object}} harness - the harness file.
   * @returns {Promise<object>} the result.
   */
  async _unsetHarness(context, harness) {
    const file = this._sharedFile();

    if (file === null) {
      return this._removeFrom(context, 'harness', harness);
    }

    return this._onShared(file, context.timeoutMs, async () => {
      const read = await this._read(file);
      const result = await this._removeFrom(context, 'harness', harness);

      return {
        result: {
          ...result,
          remaining: GlobalConfigWriter._remaining('shared', file, read.data, context.keyPath),
          sharedUnchecked: read.error !== null
        },
        config: null
      };
    });
  }

  /**
   * The default unset of a key the harness file does not define.
   * @param {object} context - the unset's context.
   * @param {{file: (string|null), data: object}} harness - the harness
   *   file (locked, or with no data).
   * @returns {Promise<object>} the result.
   * @throws {ConfigError} `MALFORMED` when the shared file is malformed
   *   and the harness file holds nothing to remove.
   */
  async _unsetDefault(context, harness) {
    const { keyPath, timeoutMs } = context;
    const file = this._sharedFile();
    const harnessHolds = GlobalConfigWriter._lookup(harness.data, keyPath).held;
    const lookedAt = harness.file === null ? 'shared' : 'harness';
    const nothing = GlobalConfigWriter._unchanged(lookedAt);

    if (file === null) {
      return harnessHolds ? this._removeFrom(context, 'harness', harness) : nothing;
    }

    return this._onShared(file, timeoutMs, async () => {
      const read = await this._read(file);
      const shared = GlobalConfigWriter._lookup(read.data, keyPath);

      if (read.error !== null) {
        if (!harnessHolds) {
          throw GlobalConfigWriter._malformed(file, read.error);
        }

        const result = await this._removeFrom(context, 'harness', harness);

        return { result: { ...result, sharedUnchecked: true }, config: null };
      }

      if (harnessHolds && !shared.defined) {
        return { result: await this._removeFrom(context, 'harness', harness), config: null };
      }

      if (!shared.held) {
        return { result: nothing, config: null };
      }

      GlobalConfigWriter._remove(read.data, keyPath);

      return {
        result: { ...GlobalConfigWriter._unchanged('shared'), changed: true, file, previous: shared.value },
        config: read.data
      };
    });
  }

  /**
   * `unset` with `shared: true`: only the shared lock is taken, and the
   * harness file is read only to report it.
   * @param {object} context - the unset's context.
   * @returns {Promise<object>} the result.
   */
  async _unsetShared(context) {
    const { keyPath, timeoutMs } = context;
    const file = this._sharedFile();
    const harness = this._harnessFile();
    const report = async () => (harness === null
      ? null
      : GlobalConfigWriter._remaining('harness', harness, (await this._read(harness)).data, keyPath));

    if (file === null) {
      return { ...GlobalConfigWriter._unchanged('shared'), remaining: await report(), sharedUnchecked: true };
    }

    return this._onShared(file, timeoutMs, async () => {
      const data = await this._readStrict(file);
      const result = { ...GlobalConfigWriter._unchanged('shared'), remaining: await report() };
      const { held, value } = GlobalConfigWriter._lookup(data, keyPath);

      if (!held) {
        return { result, config: null };
      }

      GlobalConfigWriter._remove(data, keyPath);

      return { result: { ...result, changed: true, file, previous: value }, config: data };
    });
  }

  /**
   * @param {object} context - the unset's context.
   * @param {string[]} context.keyPath - the full path of the key.
   * @param {string} origin - the origin of the file.
   * @param {{file: string, data: object}} target - the locked file.
   * @returns {Promise<object>} the result of removing the key from it.
   */
  async _removeFrom({ keyPath }, origin, { file, data }) {
    const { held, value } = GlobalConfigWriter._lookup(data, keyPath);

    if (!held) {
      return GlobalConfigWriter._unchanged(origin);
    }

    GlobalConfigWriter._remove(data, keyPath);
    await this._writer._writeAtomic(file, data);

    return { ...GlobalConfigWriter._unchanged(origin), changed: true, file, previous: value };
  }

  /**
   * Runs `action` against the shared file under its lock and writes the
   * `config` it returns. Locking creates the lock's directory, so while
   * `~/.arcanum/` is missing `action` first runs unlocked, and the
   * directory is created (and the file locked) only when there is
   * something to write.
   * @param {string} file - the shared file.
   * @param {number} [timeoutMs] - bound on waiting for the lock.
   * @param {function(): Promise<{result: object, config: (object|null)}>} action -
   *   reads and decides.
   * @returns {Promise<object>} the `result` of `action`.
   * @throws {ConfigError} `UNWRITABLE` when there is something to write
   *   and the directory cannot be created or is not a directory.
   */
  async _onShared(file, timeoutMs, action) {
    const locked = (run) => this._writer._withLock(file, async () => {
      const { result, config } = await run();

      if (config !== null) {
        await this._writer._writeAtomic(file, config);
      }

      return result;
    }, { timeoutMs });

    if (await this._hasDirectory(file)) {
      return locked(action);
    }

    const unlocked = await action();

    if (unlocked.config === null) {
      return unlocked.result;
    }

    try {
      await this._fs.mkdir(path.dirname(file), { recursive: true });
    } catch (error) {
      throw new ConfigError('UNWRITABLE', `Cannot create the directory of ${file}`, { file, cause: error });
    }

    return locked(async () => ((await this._exists(file)) ? action() : unlocked));
  }

  /**
   * @returns {(string|null)} the absolute harness file, or `null`.
   */
  _harnessFile() {
    const file = harnessFile(this._env);

    return file === null ? null : path.resolve(file);
  }

  /**
   * @returns {(string|null)} the absolute shared file, or `null`.
   */
  _sharedFile() {
    const file = sharedFile(this._env);

    return file === null ? null : path.resolve(file);
  }

  /**
   * @param {string} dir - the `claudeConfigDir` argument.
   * @returns {Promise<string>} its harness file.
   * @throws {ConfigError} `UNWRITABLE` when `dir` is not a directory.
   */
  async _explicitHarnessFile(dir) {
    const file = path.resolve(dir, HARNESS_FILE_NAME);

    if (!(await this._hasDirectory(file))) {
      throw new ConfigError('UNWRITABLE', `Cannot write ${file}: ${path.dirname(file)} is not a directory`, { file });
    }

    return file;
  }

  /**
   * @param {string} file - a config file.
   * @returns {Promise<boolean>} whether its directory exists and is one.
   * @throws {ConfigError} `MALFORMED` when that cannot be told.
   */
  async _hasDirectory(file) {
    try {
      return (await this._fs.stat(path.dirname(file))).isDirectory();
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
        return false;
      }

      throw GlobalConfigWriter._malformed(file, error.code, error);
    }
  }

  /**
   * @param {string} file - a config file.
   * @returns {Promise<boolean>} whether it can be stat'ed.
   */
  async _exists(file) {
    try {
      await this._fs.stat(file);

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Reads a config file without throwing, with the CLI's notion of
   * malformed (`cli/lib/tierFiles.js`).
   * @param {string} file - the config file.
   * @returns {Promise<{data: object, error: (string|null)}>} the parsed
   *   object (`{}` for a missing, empty or malformed file) and why the
   *   file is malformed, if it is.
   */
  async _read(file) {
    let text;

    try {
      const bytes = await this._fs.readFile(file);

      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
        return { data: {}, error: null };
      }

      const reason = error instanceof TypeError ? 'not UTF-8' : `unreadable (${error.code})`;

      return { data: {}, error: reason };
    }

    if (text.startsWith(BOM)) {
      text = text.slice(BOM.length);
    }

    if (text.trim() === '') {
      return { data: {}, error: null };
    }

    let parsed;

    try {
      parsed = JSON.parse(text);
    } catch {
      return { data: {}, error: 'not valid JSON' };
    }

    if (!RepoConfigWriter._isObject(parsed)) {
      return { data: {}, error: 'not a JSON object' };
    }

    return { data: parsed, error: null };
  }

  /**
   * @param {string} file - the config file.
   * @returns {Promise<object>} its parsed content.
   * @throws {ConfigError} `MALFORMED` when it is malformed.
   */
  async _readStrict(file) {
    const { data, error } = await this._read(file);

    if (error !== null) {
      throw GlobalConfigWriter._malformed(file, error);
    }

    return data;
  }

  /**
   * @param {string} file - the malformed file.
   * @param {string} reason - why it is.
   * @param {Error} [cause] - the underlying error.
   * @returns {ConfigError} the `MALFORMED` refusal.
   */
  static _malformed(file, reason, cause) {
    return new ConfigError('MALFORMED', `${file} is malformed: ${reason}`, { file, cause });
  }

  /**
   * @param {boolean} [shared] - the `shared` argument.
   * @param {string} [claudeConfigDir] - the `claudeConfigDir` argument.
   * @returns {void}
   * @throws {TypeError} when both are given.
   */
  static _assertOneTarget(shared, claudeConfigDir) {
    if (shared && claudeConfigDir) {
      throw new TypeError('shared and claudeConfigDir are mutually exclusive');
    }
  }

  /**
   * @param {boolean} [shared] - the `shared` argument.
   * @param {string} [claudeConfigDir] - the `claudeConfigDir` argument.
   * @returns {(string|null)} the origin of the file they name, or `null`
   *   for the default target.
   */
  static _namedOrigin(shared, claudeConfigDir) {
    if (shared) {
      return 'shared';
    }

    return claudeConfigDir ? 'harness' : null;
  }

  /**
   * @param {string} [namespace] - the top-level namespace key.
   * @param {string} key - the dot-separated key.
   * @returns {string[]} the key's full path.
   */
  static _keyPath(namespace, key) {
    return namespace === undefined ? key.split('.') : [namespace, ...key.split('.')];
  }

  /**
   * @param {string} origin - the file looked at.
   * @returns {object} an `unset` result that changed nothing.
   */
  static _unchanged(origin) {
    return { changed: false, file: null, origin, previous: undefined, remaining: null, sharedUnchecked: false };
  }

  /**
   * @param {string} origin - the other file's origin.
   * @param {string} file - its path.
   * @param {object} data - its parsed content.
   * @param {string[]} keyPath - the full path of the key.
   * @returns {({origin: string, file: string, value: unknown}|null)} what
   *   it still defines.
   */
  static _remaining(origin, file, data, keyPath) {
    const { defined, value } = GlobalConfigWriter._lookup(data, keyPath);

    return defined ? { origin, file, value } : null;
  }

  /**
   * @param {object} data - a file's parsed content.
   * @param {string[]} keyPath - the full path of the key.
   * @returns {{held: boolean, defined: boolean, value: unknown}} whether
   *   the file holds the key (even as `null`), whether it defines it, and
   *   the value. A non-object on the way holds nothing.
   */
  static _lookup(data, keyPath) {
    let current = data;

    for (const segment of keyPath) {
      if (!RepoConfigWriter._isObject(current) || !Object.hasOwn(current, segment)) {
        return { held: false, defined: false, value: undefined };
      }

      current = current[segment];
    }

    return { held: true, defined: current !== null, value: current };
  }

  /**
   * @param {object} data - content holding the key, mutated.
   * @param {string[]} keyPath - the full path of the key.
   * @returns {void}
   */
  static _remove(data, keyPath) {
    RepoConfigWriter._deletePath(data, keyPath, '', '');
  }
}

export default GlobalConfigWriter;
