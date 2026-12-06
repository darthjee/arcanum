import SpecDialogueMenu from './SpecDialogueMenu.js';

/** The label of each choice. */
const LABELS = {
  replan: 'Re-plan: delete the plan files and write a new plan',
  restamp: 'Re-stamp: keep the plan and record the current spec revision',
  keep: 'Keep the plan as it is (the fix step stays blocked)',
  chat: 'Chat'
};

/**
 * The pure half of `plan-recovery`: from the spec preflight's verdict
 * inputs (the resolver's result for the issue and `SpecDrift#check`'s
 * result for the plan), works out the kind of staleness and the messages
 * and choices the recovery menu shows. Every value that reaches a terminal
 * or stdout goes through `SpecDialogueMenu`'s sanitizing.
 */
class PlanRecoveryMenu {
  /**
   * Strip control characters from a single-line value.
   * @param {unknown} value - an untrusted value.
   * @returns {string} the safe string.
   */
  static clean(value) {
    return SpecDialogueMenu.clean(value);
  }

  /**
   * Strip terminal escapes and control characters from a multi-line block.
   * @param {unknown} value - an untrusted block.
   * @returns {string} the safe block.
   */
  static cleanBlock(value) {
    return SpecDialogueMenu.cleanBlock(value);
  }

  /**
   * The kind of staleness: `revision` for the preflight's row 6c (the
   * issue's hub is the plan's hub and only its revision changed),
   * otherwise `hub`.
   * @param {object} result - the resolver's result for the issue.
   * @param {{hub: (string|undefined), drift: string}} plan - the plan's check.
   * @returns {('revision'|'hub')} the kind.
   */
  static kind(result, plan) {
    const sameHub = result.state === 'ready' && plan.hub === result.hub;

    return sameHub && plan.drift === 'changed' ? 'revision' : 'hub';
  }

  /**
   * Build the menu of a stale plan.
   * @param {object} inspection - `SpecPreflight#inspect`'s stale result.
   * @param {string} inspection.summary - the `spec changed since planning:` summary.
   * @param {object} inspection.result - the resolver's result for the issue.
   * @param {object} inspection.plan - the plan's check.
   * @returns {{kind: ('revision'|'hub'), messages: string[], choices: string[]}}
   *   the menu, its messages and its choices in order.
   */
  static build({ summary, result, plan }) {
    const kind = PlanRecoveryMenu.kind(result, plan);
    const choices = ['replan', kind === 'revision' ? 'restamp' : null, 'keep', 'chat'].filter(Boolean);

    return { kind, messages: [summary, PlanRecoveryMenu.#detail(kind, result, plan)], choices };
  }

  /**
   * The text a choice is shown as.
   * @param {string} choice - the choice.
   * @returns {string} the label.
   */
  static label(choice) {
    return LABELS[choice];
  }

  /**
   * Parse a menu answer: the option's number or its name.
   * @param {{choices: string[]}} menu - the menu.
   * @param {string} answer - the trimmed answer.
   * @returns {(string|undefined)} the choice, or `undefined` to re-ask.
   */
  static pick(menu, answer) {
    const wanted = answer.toLowerCase().replace(/[\s_-]+/g, '');
    const byNumber = /^\d+$/.test(wanted) ? menu.choices[Number(wanted) - 1] : undefined;

    return byNumber ?? menu.choices.find((choice) => choice === wanted);
  }

  /**
   * The line explaining what went stale.
   * @param {('revision'|'hub')} kind - the kind.
   * @param {object} result - the resolver's result for the issue.
   * @param {object} plan - the plan's check.
   * @returns {string} the line.
   */
  static #detail(kind, result, plan) {
    if (kind === 'revision') {
      return `the spec at ${plan.hub} changed since the plan was stamped (${plan.stamped} -> ${plan.revision})`;
    }

    const issueHub = result.state === 'ready' ? result.hub : null;

    if (plan.hub && plan.hub === issueHub) {
      return `the spec at ${plan.hub} the plan was written against is missing`;
    }

    const planned = plan.hub ? `against ${plan.hub}` : 'without a spec';
    const declared = issueHub ? `declares ${issueHub}` : 'declares no spec';

    return `the plan was written ${planned}; the issue now ${declared}`;
  }
}

export default PlanRecoveryMenu;
