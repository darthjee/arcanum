import { readFile } from 'node:fs/promises';

/**
 * Stateless text helpers for issue titles, bodies and REST field values,
 * mirroring `github_issue.sh`'s own text handling.
 */
class IssueText {
  /**
   * Reads `file` as an issue body, mirroring the shell's
   * `body=$(cat "$file")`: command substitution strips ALL trailing
   * newlines, so this does too — do not just pass the raw file contents
   * through. `file` is resolved against the process cwd, never against
   * any repo path.
   * @param {string} file - the local file whose contents become the
   *   issue's body.
   * @returns {Promise<string>} the file contents, trailing newlines
   *   stripped.
   * @throws {Error} `Error: file not found: <file>` when `file` cannot
   *   be read.
   */
  static async readBody(file) {
    let rawBody;

    try {
      rawBody = await readFile(file, 'utf8');
    } catch {
      throw new Error(`Error: file not found: ${file}`);
    }

    return rawBody.replace(/\n+$/, '');
  }

  /**
   * Mirrors `jq -r`'s rendering of a possibly-null/absent field: the
   * literal string `"null"` for a JSON `null` value, the value itself
   * (stringified) otherwise.
   * @param {*} value - the raw JSON field value.
   * @returns {string} the `jq -r`-equivalent string form.
   */
  static rawString(value) {
    return value === null || value === undefined ? 'null' : String(value);
  }

  /**
   * Native equivalent of `github_issue.sh`'s `normalize_title`:
   * lowercase, `[^a-z0-9]` -> `-`, collapse repeats, trim
   * leading/trailing `-`.
   * @param {string} title - the raw issue title.
   * @returns {string} the sanitized filename slug.
   */
  static normalizeTitle(title) {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-/, '')
      .replace(/-$/, '');
  }
}

export default IssueText;
