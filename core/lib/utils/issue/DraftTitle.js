/** The prefix an issue file's H1 may carry. */
const ISSUE_PREFIX = /^Issue:\s*/;

/**
 * The title of a local issue draft: its first line, without the leading
 * `# ` and an optional `Issue: ` prefix.
 */
class DraftTitle {
  /**
   * @param {string} content - the draft file's contents.
   * @returns {string} the trimmed title; empty when the draft is empty.
   */
  static of(content) {
    const first = String(content ?? '').split('\n')[0].replace(/\r$/, '');
    const title = first.startsWith('# ') ? first.slice(2) : first;

    return title.replace(ISSUE_PREFIX, '').trim();
  }
}

export default DraftTitle;
