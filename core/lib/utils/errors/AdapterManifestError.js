/**
 * An adapter manifest that is missing, unreadable or does not satisfy the
 * adapter contract. The message names the manifest path and, when one is
 * at fault, the offending field.
 */
class AdapterManifestError extends Error {
  /**
   * @param {object} details - what failed.
   * @param {string} details.reason - why the manifest was refused.
   * @param {string} [details.manifestPath] - the manifest's path; absent
   *   when the harness name is refused before a path is built.
   * @param {string} [details.field] - the offending field, if any.
   * @param {Error} [details.cause] - the underlying failure, if any.
   */
  constructor({ reason, manifestPath, field, cause }) {
    const subject = [manifestPath, field].filter(Boolean).join(': ');

    super(`invalid adapter manifest: ${subject}: ${reason}`, { cause });
    this.name = 'AdapterManifestError';
    this.manifestPath = manifestPath;
    this.field = field;
  }
}

export default AdapterManifestError;
