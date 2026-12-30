import path from 'node:path';

/**
 * The only JavaScript place that resolves where the two global config
 * files live: the harness one (`arcanum-config.json` in the harness
 * directory) and the shared one (`~/.arcanum/config.json`). Both belong
 * to the `global` tier. Nothing here touches the filesystem, so a
 * resolved location may not exist.
 *
 * Inside a container (`ARCANUM_IN_DOCKER=1`) `HOME` is synthetic and is
 * never used: the harness directory is `CLAUDE_CONFIG_DIR` only, and the
 * shared file sits under the host's home, `ARCANUM_HOST_HOME`. Outside a
 * container `ARCANUM_HOST_HOME` is ignored.
 */

/**
 * @param {object} [env] - the environment (defaults to `process.env`).
 * @returns {boolean} whether this runs inside a container, where the
 *   global config files are read-only.
 */
export function inContainer(env = process.env) {
  return env.ARCANUM_IN_DOCKER === '1';
}

/**
 * @param {object} [env] - the environment (defaults to `process.env`).
 * @returns {(string|null)} the harness directory: `CLAUDE_CONFIG_DIR`,
 *   else `$HOME/.claude`, or `null` when both are unset or empty.
 *   Inside a container there is no `HOME` fallback.
 */
export function harnessDir(env = process.env) {
  if (env.CLAUDE_CONFIG_DIR) {
    return env.CLAUDE_CONFIG_DIR;
  }

  return !inContainer(env) && env.HOME ? path.join(env.HOME, '.claude') : null;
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
 *   empty. Inside a container `ARCANUM_HOST_HOME` takes `HOME`'s place.
 */
export function sharedFile(env = process.env) {
  const home = inContainer(env) ? env.ARCANUM_HOST_HOME : env.HOME;

  return home ? path.join(home, '.arcanum', 'config.json') : null;
}
