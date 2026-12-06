/**
 * Acceptance #10 of the spec-first split flow: without a TTY, a prompting
 * script falls back to a single `AskUserQuestion` offering the same
 * options, in the same order, as the TTY menu it would have shown. This
 * example is written for `spec-dialogue` and reused by the split's flow
 * question (`spec_flow_prompt`) and by `plan-recovery`: each scenario
 * supplies the two runs.
 *
 * The TTY menu is read back from what the prompt rendered, mapping each
 * menu label to its choice with `LABEL_CHOICES`, independently of the
 * code under test.
 */

/** The label of each menu entry, as a pattern, and the choice it stands for. */
const LABEL_CHOICES = [
  [/^Write\b/, 'write'],
  [/^Restore from\b/, 'restore'],
  [/^Update the pointer to\b/, 'repoint'],
  [/^Fix the field\b/, 'fix'],
  [/^Add the pointer$/, 'add_pointer'],
  [/^Proceed without the spec\b/, 'proceed'],
  [/^Run a normal split instead$/, 'normal_split'],
  [/^Abort$/, 'abort'],
  [/^Flow A: specs first\b/, 'specs-first'],
  [/^Flow B: specs and implementation issues now\b/, 'specs-inline'],
  [/^Flow C: no spec\b/, 'none'],
  [/^Re-plan\b/, 'replan'],
  [/^Re-stamp\b/, 'restamp'],
  [/^Keep the plan\b/, 'keep'],
  [/^Chat\b/, 'chat']
];

/**
 * The choices a rendered TTY menu offers, in order.
 * @param {string} ttyOutput - everything the prompt wrote to the terminal.
 * @returns {string[]} the choices.
 */
export function ttyChoices(ttyOutput) {
  return ttyOutput
    .split('\n')
    .map((line) => /^\s+\d+\) (.*)$/.exec(line)?.[1])
    .filter(Boolean)
    .map((label) => LABEL_CHOICES.find(([pattern]) => pattern.test(label))?.[1] ?? `unknown:${label}`);
}

/**
 * The `OPTION=` values of a script's exit-`4` stdout, in order.
 * @param {string} stdout - the stdout.
 * @returns {string[]} the options.
 */
export function fallbackOptions(stdout) {
  return stdout
    .split('\n')
    .filter((line) => line.startsWith('OPTION='))
    .map((line) => line.slice('OPTION='.length));
}

/**
 * Register one `it` per scenario asserting the two option lists agree.
 * @param {Array<{name: string, tty: () => Promise<string[]>,
 *   fallback: () => Promise<string[]>}>} scenarios - each scenario's name
 *   and its two runs: the options the TTY rendered, and the options the
 *   no-TTY fallback reported.
 * @returns {void}
 */
export function registerNoTtyOptionParity(scenarios) {
  scenarios.forEach(({ name, tty, fallback }) => {
    it(`offers the same options without a TTY: ${name}`, async () => {
      const shown = await tty();

      expect(shown.length).toBeGreaterThan(0);
      expect(await fallback()).toEqual(shown);
    });
  });
}
