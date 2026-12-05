import SpecDialogueMenu from '../../../../lib/utils/spec-hub/SpecDialogueMenu.js';

const HUB = 'docs/agents/specs/my-topic/specs.md';
const PART = 'docs/agents/specs/my-topic/a.md';
const SHA = 'abcdef0123456789abcdef0123456789abcdef01';
const OTHER_SHA = '0123456789abcdef0123456789abcdef01234567';

/**
 * @param {object} fields - evidence fields to override.
 * @returns {object} one path's evidence.
 */
const evidence = (fields = {}) => ({
  history: 'none', commit: null, renamed_to: null, folded_into: [], ...fields
});

/**
 * @param {string} reason - `missing` or `partial`.
 * @param {object} byPath - the evidence by path.
 * @returns {object} a `not_ready` result.
 */
const notReady = (reason, byPath) => ({
  state: 'not_ready', reason, hub: HUB, parts: [], missing_parts: Object.keys(byPath), evidence: byPath,
  source_line: `**Spec hub:** [${HUB}](${HUB})`
});

const OPTIONS = { context: 'discuss', implementationSplit: false };

describe('SpecDialogueMenu', () => {
  describe('.cleanBlock', () => {
    it('keeps newlines and normalizes line endings and tabs', () => {
      expect(SpecDialogueMenu.cleanBlock('a\r\nb\rc\td')).toEqual('a\nb\nc d');
    });

    it('removes whole CSI and OSC sequences, not just the escape byte', () => {
      expect(SpecDialogueMenu.cleanBlock('a\u001b[31;1mb\u001b]0;title\u0007c\u001b]8;;http://x\u001b\\d'))
        .toEqual('abcd');
    });

    it('strips other controls and C1 characters', () => {
      expect(SpecDialogueMenu.cleanBlock('a\u0000b\u007fc\u009bd\u001bZe')).toEqual('abcde');
    });
  });

  describe('.clean', () => {
    it('strips C0, DEL and C1 control characters', () => {
      expect(SpecDialogueMenu.clean('a\u001b[31mb\u0000c\u007fd\u0085e\u009bf')).toEqual('a[31mbcdef');
    });

    it('turns newlines into spaces', () => {
      expect(SpecDialogueMenu.clean('a\nb\r\nc')).toEqual('a b c');
    });

    it('stringifies other values', () => {
      expect(SpecDialogueMenu.clean(12)).toEqual('12');
    });
  });

  describe('.build', () => {
    it('is null for ready and none', () => {
      expect(SpecDialogueMenu.build({ state: 'ready' }, null, OPTIONS)).toBeNull();
      expect(SpecDialogueMenu.build({ state: 'none' }, null, OPTIONS)).toBeNull();
    });

    it('is null for none in the split context without the flag', () => {
      expect(SpecDialogueMenu.build({ state: 'none' }, null, { ...OPTIONS, context: 'split' })).toBeNull();
    });

    it('is the anomaly menu for none with the flag in the split context', () => {
      const menu = SpecDialogueMenu.build(
        { state: 'none', reason: null, hub: null, missing_parts: [], evidence: {} },
        null,
        { context: 'split', implementationSplit: true }
      );

      expect(menu.choices).toEqual(['add_pointer', 'normal_split', 'abort', 'chat']);
      expect(menu.state).toEqual('none');
    });

    it('offers write, proceed, abort and chat when nothing is known', () => {
      const result = notReady('missing', { [HUB]: evidence() });

      expect(SpecDialogueMenu.build(result, null, OPTIONS).choices)
        .toEqual(['write', 'proceed', 'abort', 'chat']);
    });

    it('offers restore for a deletion', () => {
      const result = notReady('missing', { [HUB]: evidence({ history: 'deleted', commit: SHA }) });
      const menu = SpecDialogueMenu.build(result, null, OPTIONS);

      expect(menu.choices).toEqual(['write', 'restore', 'proceed', 'abort', 'chat']);
      expect(menu.commit).toEqual(SHA);
      expect(menu.commits).toEqual([SHA]);
    });

    it('offers the given commit for restore', () => {
      const result = notReady('partial', {
        [PART]: evidence({ history: 'deleted', commit: SHA }),
        [`${PART}x`]: evidence({ history: 'deleted', commit: OTHER_SHA })
      });

      expect(SpecDialogueMenu.build(result, null, { ...OPTIONS, commit: OTHER_SHA }).commit).toEqual(OTHER_SHA);
      expect(SpecDialogueMenu.deletionCommits(result)).toEqual([SHA, OTHER_SHA]);
    });

    it('offers repoint and never restore for a rename', () => {
      const result = notReady('missing', {
        [HUB]: evidence({ history: 'deleted', commit: SHA, renamed_to: 'docs/agents/specs/new.md' })
      });
      const menu = SpecDialogueMenu.build(result, null, OPTIONS);

      expect(menu.choices).toEqual(['write', 'repoint', 'proceed', 'abort', 'chat']);
      expect(menu.renamedTo).toEqual('docs/agents/specs/new.md');
      expect(menu.commits).toEqual([]);
    });

    it('offers fix and no write for invalid', () => {
      const result = {
        state: 'not_ready', reason: 'invalid', hub: null, missing_parts: [], evidence: {},
        source_line: '**Spec hub:** nothing'
      };

      expect(SpecDialogueMenu.build(result, 'bad', OPTIONS).choices).toEqual(['fix', 'proceed', 'abort', 'chat']);
    });

    it('replaces proceed by normal_split in the split context', () => {
      const result = notReady('missing', { [HUB]: evidence() });

      expect(SpecDialogueMenu.build(result, null, { ...OPTIONS, context: 'split' }).choices)
        .toEqual(['write', 'normal_split', 'abort', 'chat']);
    });

    it('adds the fold provenance footer to the messages', () => {
      const result = notReady('missing', {
        [HUB]: evidence({ folded_into: [{ file: 'docs/agents/x.md', issue: 12 }, { file: 'docs/agents/y.md', issue: 12 }] })
      });

      expect(SpecDialogueMenu.build(result, null, OPTIONS).messages.slice(1))
        .toEqual([`> Folded from spec \`${HUB}\` by #12.`]);
    });
  });

  describe('.label', () => {
    it('shows a short commit and the rename target', () => {
      expect(SpecDialogueMenu.label('restore', { commit: SHA, renamedTo: null })).toEqual('Restore from `abcdef0`');
      expect(SpecDialogueMenu.label('repoint', { commit: null, renamedTo: 'docs/x.md' }))
        .toEqual('Update the pointer to `docs/x.md`');
    });
  });
});
