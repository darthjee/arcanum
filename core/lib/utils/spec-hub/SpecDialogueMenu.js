import SpecFoldFooter from './SpecFoldFooter.js';
import SpecVerdict from './SpecVerdict.js';

/** C0 controls, DEL and C1 controls: ESC and every other terminal escape start here. */
// eslint-disable-next-line no-control-regex
const CONTROL_PATTERN = /[\u0000-\u001f\u007f-\u009f]/g;

/** Newlines, which must become spaces rather than vanish. */
const NEWLINE_PATTERN = /[\r\n]+/g;

/** Whole terminal escape sequences: OSC (string terminated), CSI, then any other two-byte escape. */
// eslint-disable-next-line no-control-regex
const ESCAPE_SEQUENCE_PATTERN = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?|\u001b\[[0-?]*[ -/]*[@-~]?|\u001b[ -~]?/g;

/** Controls other than newline, which a multi-line block keeps. */
// eslint-disable-next-line no-control-regex
const BLOCK_CONTROL_PATTERN = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g;

/** What the implementation-split anomaly says. */
const ANOMALY_MESSAGE = 'the issue is an implementation-split issue and declares no spec hub pointer';

/** The label of each choice; `{commit}` and `{path}` are filled in per menu. */
const LABELS = {
  write: 'Write (or complete) the spec now',
  restore: 'Restore from {commit}',
  repoint: 'Update the pointer to {path}',
  fix: 'Fix the field to a valid path',
  add_pointer: 'Add the pointer',
  proceed: 'Proceed without the spec, for this session only',
  normal_split: 'Run a normal split instead',
  abort: 'Abort',
  chat: 'Chat'
};

/** How many characters of a commit sha a label shows. */
const SHORT_SHA_LENGTH = 7;

/**
 * The pure half of the resolver dialogue of
 * `docs/agents/specs/spec-first-split-flow/interaction.md#the-resolver-dialogue`:
 * from a resolver result and the evidence in it, decides whether the
 * dialogue prompts at all and which choices, messages and labels it shows.
 * Menus are built from the resolver's output only, never from body text,
 * and every issue-derived string is stripped of control characters before
 * it can reach a terminal or stdout.
 */
class SpecDialogueMenu {
  /**
   * Strip C0, DEL and C1 control characters, after turning newlines into
   * spaces.
   * @param {unknown} value - an issue-derived value.
   * @returns {string} the safe string.
   */
  static clean(value) {
    return String(value).replace(NEWLINE_PATTERN, ' ').replace(CONTROL_PATTERN, '');
  }

  /**
   * Like `clean`, for a multi-line block of untrusted text: whole terminal
   * escape sequences are removed (not just their ESC byte), tabs become
   * spaces, line endings are normalized to `\n`, and every other control
   * character is stripped. Newlines are kept.
   * @param {unknown} value - an issue-derived value.
   * @returns {string} the safe block.
   */
  static cleanBlock(value) {
    return String(value)
      .replace(/\r\n?/g, '\n')
      .replace(ESCAPE_SEQUENCE_PATTERN, '')
      .replace(/\t/g, ' ')
      .replace(BLOCK_CONTROL_PATTERN, '');
  }

  /**
   * The distinct deletion commits that could restore the missing paths.
   * Empty when the missing hub was renamed, since a rename is not a
   * deletion, and when the evidence has no deletion.
   * @param {object} result - the resolver's result.
   * @returns {string[]} the commits, in missing-path order.
   */
  static deletionCommits(result) {
    if (result.state !== 'not_ready' || result.reason === 'invalid' || SpecDialogueMenu.renamedTo(result)) {
      return [];
    }

    const commits = result.missing_parts
      .map((path) => result.evidence[path])
      .filter((evidence) => evidence.history === 'deleted' && evidence.commit)
      .map((evidence) => evidence.commit);

    return [...new Set(commits)];
  }

  /**
   * The hub path the missing hub was renamed to, if the evidence says so.
   * @param {object} result - the resolver's result.
   * @returns {(string|null)} the new hub path.
   */
  static renamedTo(result) {
    if (result.state !== 'not_ready' || result.reason !== 'missing') {
      return null;
    }

    return result.evidence[result.hub]?.renamed_to ?? null;
  }

  /**
   * Decide what the dialogue does with a resolved state.
   * @param {object} result - the resolver's result.
   * @param {(string|null)} invalidDetail - what made the pointer invalid.
   * @param {object} options - the dialogue options.
   * @param {string} options.context - `discuss`, `plan` or `split`.
   * @param {boolean} options.implementationSplit - whether the issue carries
   *   the implementation-split label.
   * @param {(string|null)} [options.commit] - the commit Restore would use.
   * @returns {(null|{state: string, reason: (string|null), hub: (string|null),
   *   messages: string[], choices: string[], commit: (string|null),
   *   renamedTo: (string|null), commits: string[], missing: string[]})} the
   *   menu, or `null` when the state is terminal and nothing is asked.
   */
  static build(result, invalidDetail, { context, implementationSplit, commit = null }) {
    const skip = context === 'split' ? 'normal_split' : 'proceed';

    if (result.state === 'none') {
      return implementationSplit && context === 'split'
        ? SpecDialogueMenu.#menu(result, [ANOMALY_MESSAGE], ['add_pointer', 'normal_split', 'abort', 'chat'])
        : null;
    }

    if (result.state !== 'not_ready') {
      return null;
    }

    const messages = [SpecVerdict.message(result, invalidDetail), ...SpecDialogueMenu.#footers(result)];

    if (result.reason === 'invalid') {
      return SpecDialogueMenu.#menu(result, messages, ['fix', skip, 'abort', 'chat']);
    }

    const renamedTo = SpecDialogueMenu.renamedTo(result);
    const commits = SpecDialogueMenu.deletionCommits(result);
    const picked = commit ?? commits[0] ?? null;
    const choices = ['write', !renamedTo && picked ? 'restore' : null, renamedTo ? 'repoint' : null, skip, 'abort', 'chat']
      .filter(Boolean);

    return SpecDialogueMenu.#menu(result, messages, choices, picked);
  }

  /**
   * The text a choice is shown as.
   * @param {string} choice - the choice.
   * @param {{commit: (string|null), renamedTo: (string|null)}} menu - its menu.
   * @returns {string} the sanitised label.
   */
  static label(choice, menu) {
    const commit = SpecDialogueMenu.clean(menu.commit ?? '').slice(0, SHORT_SHA_LENGTH);
    const target = SpecDialogueMenu.clean(menu.renamedTo ?? '');

    return LABELS[choice].replace('{commit}', `\`${commit}\``).replace('{path}', `\`${target}\``);
  }

  /**
   * The fold provenance footers of a missing hub, in the footer's own
   * words.
   * @param {object} result - the resolver's result.
   * @returns {string[]} one line per fold issue.
   */
  static #footers(result) {
    const folded = result.reason === 'missing' ? (result.evidence[result.hub]?.folded_into ?? []) : [];
    const issues = [...new Set(folded.map(({ issue }) => issue))];

    return issues.map((issue) => SpecFoldFooter.line(result.hub, issue));
  }

  /**
   * Assemble a menu.
   * @param {object} result - the resolver's result.
   * @param {string[]} messages - the message lines.
   * @param {string[]} choices - the choices, in order.
   * @param {(string|null)} [commit] - the commit Restore uses.
   * @returns {object} the menu.
   */
  static #menu(result, messages, choices, commit = null) {
    return {
      state: result.state,
      reason: result.reason,
      hub: result.hub,
      messages,
      choices,
      commit,
      renamedTo: SpecDialogueMenu.renamedTo(result),
      commits: SpecDialogueMenu.deletionCommits(result),
      missing: result.missing_parts
    };
  }
}

export default SpecDialogueMenu;
