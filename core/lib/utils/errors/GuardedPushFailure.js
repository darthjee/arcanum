/**
 * A guarded push that failed after its transform succeeded (guard refusal,
 * origin or PATCH failure), so callers can tell it from a fetch failure
 * and still report what they meant to push.
 */
class GuardedPushFailure extends Error {
  /**
   * @param {Error} cause - the underlying failure; its message is kept.
   * @param {object} outcome - the transform's result.
   */
  constructor(cause, outcome) {
    super(cause.message, { cause });
    this.outcome = outcome;
  }
}

export default GuardedPushFailure;
