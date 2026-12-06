/**
 * The single definition of how an issue's GitHub "blocked by"
 * dependencies are read and printed: the satisfaction rule (a blocker is
 * satisfied only when it is closed as `completed`) and the
 * `BLOCKER=... STATE=... REASON=... SATISFIED=...` line format shared by
 * the `issue-blockers` command and the queue-entry check. See
 * docs/agents/architecture/spec-pipeline.md#blocked-by-ordering.
 */
class BlockerReport {
  /**
   * Normalizes the `dependencies/blocked_by` response.
   * @param {object[]} blockers - the REST response's issue objects.
   * @param {string} repo - the resolved repo (`owner/repo`) the blocked
   *   issue lives in; a blocker in another repo is reported cross-repo.
   * @returns {Array<{blocker: string, number: number, crossRepo: boolean, state: string, reason: string, satisfied: boolean}>}
   *   one entry per blocker, in GitHub's order. `blocker` is the bare
   *   number for a same-repo blocker and `owner/repo#n` for a cross-repo
   *   one.
   */
  static fromApi(blockers, repo) {
    return blockers.map((item) => {
      const fullName = item.repository?.full_name;
      const crossRepo = Boolean(fullName) && fullName.toLowerCase() !== String(repo).toLowerCase();
      const state = item.state === 'closed' ? 'closed' : 'open';
      const reason = item.state_reason ?? '';

      return {
        blocker: crossRepo ? `${fullName}#${item.number}` : String(item.number),
        number: item.number,
        crossRepo,
        state,
        reason,
        satisfied: state === 'closed' && reason === 'completed'
      };
    });
  }

  /**
   * @param {Array<{blocker: string, state: string, reason: string, satisfied: boolean}>} list -
   *   the entries from `fromApi`.
   * @returns {string[]} one `BLOCKER=... STATE=... REASON=... SATISFIED=...`
   *   line per entry (no trailing newline).
   */
  static format(list) {
    return list.map(({ blocker, state, reason, satisfied }) =>
      `BLOCKER=${blocker} STATE=${state} REASON=${reason} SATISFIED=${satisfied ? 'yes' : 'no'}`);
  }
}

export default BlockerReport;
