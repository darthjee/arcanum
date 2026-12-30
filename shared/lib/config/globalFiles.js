import path from 'node:path';

/**
 * The only JavaScript place that resolves where the two global config
 * files live: the harness one (`arcanum-config.json` in the harness
 * directory) and the shared one (`~/.arcanum/config.json`). Both belong
 * to the `global` tier. Nothing here touches the filesystem, so a
 * resolved location may not exist.
 */

/**
 * @param {object} [env] - the environment (defaults to `process.env`).
 * @returns {(string|null)} the harness directory: `CLAUDE_CONFIG_DIR`,
 *   else `$HOME/.claude`, or `null` when both are unset or empty.
 */
export function harnessDir(env = process.env) {
  return env.CLAUDE_CONFIG_DIR || (env.HOME ? path.join(env.HOME, '.claude') : null);
}

/**
 * @param {object} [env] - the environment (defaults to `process.env`).
 * @returns {(string|null)} the harness global config file, or `null`
 *   when the harness directory is unresolved.
 */
export function harnessFile(env = process.env) {
  const dir = harnessDir(env);

  return dir ? path.join(dir, 'arcanum-config.json') : null;
}

/**
 * @param {object} [env] - the environment (defaults to `process.env`).
 * @returns {(string|null)} the shared global config file,
 *   `$HOME/.arcanum/config.json`, or `null` when `HOME` is unset or
 *   empty.
 */
export function sharedFile(env = process.env) {
  return env.HOME ? path.join(env.HOME, '.arcanum', 'config.json') : null;
}
