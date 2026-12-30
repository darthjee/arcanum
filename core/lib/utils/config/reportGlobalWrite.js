import ConfigError from '../../../../shared/lib/config/ConfigError.js';

const UNWRITABLE_FS_CODES = ['EACCES', 'EROFS'];

/**
 * Runs one `GlobalConfigWriter` write or update and reports its outcome
 * on stderr with the lines of the shell's `global_config_write`: the
 * file written, that nothing changed, or why the write was skipped or
 * refused. Like the shell, a refusal does not fail the command.
 * @param {string} label - the `<namespace>.<key>` being written.
 * @param {function(): Promise<object>} write - performs the write.
 * @returns {Promise<(object|null)>} the writer's result, or `null` when
 *   the write was refused.
 * @throws {Error} any failure that is not a refusal (e.g. a
 *   `LockTimeoutError`).
 */
export async function reportGlobalWrite(label, write) {
  let result;

  try {
    result = await write();
  } catch (error) {
    const reason = refusalReason(error);

    if (reason === null) {
      throw error;
    }

    process.stderr.write(`Warning: ${reason} — '${label}' was not written.\n`);

    return null;
  }

  process.stderr.write(outcomeLine(label, result));

  return result;
}

/**
 * @param {string} label - the `<namespace>.<key>` written.
 * @param {{changed: boolean, file: (string|null), skipped: (string|null)}} result -
 *   the writer's result.
 * @returns {string} the stderr line describing it.
 */
function outcomeLine(label, { changed, file, skipped }) {
  if (skipped === 'container') {
    return `Warning: global config files are read-only inside a container — '${label}' was not written.\n`;
  }

  if (skipped === 'unresolved') {
    return 'Warning: could not resolve the shared global config (HOME is unset)'
      + ` — '${label}' was not written; --claude-config-dir writes to a harness file.\n`;
  }

  return changed
    ? `arcanum: wrote ${label} to ${file}\n`
    : `arcanum: ${label} unchanged; no global config file written\n`;
}

/**
 * @param {Error} error - what the write threw.
 * @returns {(string|null)} why it was refused, or `null` when the error
 *   is not a refusal.
 */
function refusalReason(error) {
  if (error instanceof ConfigError) {
    return error.code === 'UNWRITABLE' ? unwritable(error.file) : `${error.file} is malformed`;
  }

  if (UNWRITABLE_FS_CODES.includes(error.code) && error.path) {
    // The failing path is the config file's lock or temporary file.
    return unwritable(error.path.replace(/\.(lock|tmp)$/, ''));
  }

  return null;
}

/**
 * @param {string} file - the config file that can't be written.
 * @returns {string} the reason shared with the shell writer.
 */
function unwritable(file) {
  return `could not create the global config directory for ${file}`;
}
