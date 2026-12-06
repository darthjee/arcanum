/**
 * The queue-entry "blocked by" check shared by `AutoFixAllQueue#push` and
 * `#save`: given each id's fetched blockers, decides which ids are
 * written and which messages are printed, per the `refuse` / `warn`
 * policy. Pure — no I/O. See
 * docs/agents/architecture/spec-pipeline.md#blocked-by-ordering.
 */
class BlockedEntryCheck {
  /**
   * @param {object} options - the check's inputs.
   * @param {string[]} options.ids - the ids being entered, in order.
   * @param {Map<string, ({ok: boolean, blockers?: object[]}|undefined)>} options.fetched -
   *   each id's `BlockerReport.fromApi` entries (`ok: true`) or a failed
   *   fetch (`ok: false`).
   * @param {Iterable<string>} options.queued - the ids already in the
   *   queue (empty for `save`, which overwrites).
   * @param {string} options.policy - `refuse` or `warn`.
   * @returns {{accepted: string[], messages: string[]}} the ids to write,
   *   and the lines to print before the summary line. Refused ids are not
   *   written, and do not count as "ahead" for the ids after them.
   */
  static evaluate({ ids, fetched, queued, policy }) {
    const ahead = new Set([...queued].map(String));
    const accepted = [];
    const messages = [];

    for (const id of ids) {
      const outcome = BlockedEntryCheck.#outcome(id, fetched.get(id), ahead, policy);

      messages.push(...outcome.messages);

      if (outcome.accepted) {
        accepted.push(id);
        ahead.add(String(id));
      }
    }

    return { accepted, messages };
  }

  /**
   * @param {string} id - the id being entered.
   * @param {({ok: boolean, blockers?: object[]}|undefined)} result - its
   *   fetch result.
   * @param {Set<string>} ahead - the ids ahead of it in the queue.
   * @param {string} policy - `refuse` or `warn`.
   * @returns {{accepted: boolean, messages: string[]}} the id's outcome.
   */
  static #outcome(id, result, ahead, policy) {
    if (!result?.ok) {
      return { accepted: true, messages: [`could not fetch blockers of #${id}; pop time will check`] };
    }

    const violations = result.blockers
      .filter((entry) => !entry.satisfied && !BlockedEntryCheck.#isAhead(entry, ahead))
      .map((entry) => BlockedEntryCheck.#violation(id, entry));

    if (policy === 'warn') {
      return { accepted: true, messages: violations.map((message) => `warning: ${message}`) };
    }

    return { accepted: violations.length === 0, messages: violations };
  }

  /**
   * @param {{number: number, crossRepo: boolean, state: string}} entry - a blocker.
   * @param {Set<string>} ahead - the ids ahead in the queue.
   * @returns {boolean} whether the blocker is open, same-repo and ahead.
   */
  static #isAhead(entry, ahead) {
    return entry.state === 'open' && !entry.crossRepo && ahead.has(String(entry.number));
  }

  /**
   * @param {string} id - the blocked id.
   * @param {{blocker: string, number: number, crossRepo: boolean, state: string, reason: string}} entry -
   *   the unsatisfied blocker.
   * @returns {string} the violation message.
   */
  static #violation(id, entry) {
    const ref = entry.crossRepo ? entry.blocker : `#${entry.blocker}`;

    if (entry.state === 'open' && entry.crossRepo) {
      return `#${id} is blocked by ${ref}, which is outside this queue`;
    }

    if (entry.state === 'closed') {
      return `#${id} is blocked by ${ref}, closed as ${entry.reason.replaceAll('_', ' ')}`;
    }

    return `#${id} is blocked by ${ref} — queue ${ref} first`;
  }
}

export default BlockedEntryCheck;
