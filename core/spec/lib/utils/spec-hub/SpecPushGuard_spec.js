import SpecPushGuard from '../../../../lib/utils/spec-hub/SpecPushGuard.js';

const HUB = 'docs/agents/specs/my-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const OTHER_HUB = 'docs/agents/specs/other-topic/specs.md';
const OTHER_POINTER = `**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})`;
const WITH_POINTER = `# Title\n\n${POINTER}\n\n## Context\n`;

describe('SpecPushGuard', () => {
  describe('.check', () => {
    describe('when the current body has no pointer', () => {
      it('passes a new body without one unchanged', () => {
        expect(SpecPushGuard.check('## Context\n', '## New\n')).toEqual({
          body: '## New\n', status: 'absent', warnings: []
        });
      });

      it('passes a new body that adds one, with a warning', () => {
        const result = SpecPushGuard.check('## Context\n', WITH_POINTER);

        expect(result.body).toEqual(WITH_POINTER);
        expect(result.status).toEqual('added');
        expect(result.warnings.length).toEqual(1);
        expect(result.warnings[0]).toContain(POINTER);
      });

      it('treats a null current body as pointer-less', () => {
        expect(SpecPushGuard.check(null, '## New').status).toEqual('absent');
      });
    });

    describe('when the new body keeps the pointer', () => {
      it('passes it unchanged on the canonical spot, without a warning', () => {
        expect(SpecPushGuard.check(WITH_POINTER, `# Other\n\n${POINTER}\n\n## New\n`)).toEqual({
          body: `# Other\n\n${POINTER}\n\n## New\n`, status: 'unchanged', warnings: []
        });
      });

      it('does not relocate a pointer moved to another line, and warns', () => {
        const moved = `# Title\n\n## Context\n\n${POINTER}\n`;
        const result = SpecPushGuard.check(WITH_POINTER, moved);

        expect(result.body).toEqual(moved);
        expect(result.status).toEqual('unchanged');
        expect(result.warnings.length).toEqual(1);
        expect(result.warnings[0]).toContain('canonical');
      });

      it('passes a pointer differing only by trailing whitespace', () => {
        const result = SpecPushGuard.check(WITH_POINTER, `# Title\n\n${POINTER}   \n\n## Context\n`);

        expect(result.status).toEqual('unchanged');
      });

      it('passes a pointer differing only by CRLF line endings', () => {
        const result = SpecPushGuard.check(WITH_POINTER, WITH_POINTER.replace(/\n/g, '\r\n'));

        expect(result.status).toEqual('unchanged');
        expect(result.body).toEqual(WITH_POINTER.replace(/\n/g, '\r\n'));
      });

      it('passes a CRLF current body kept in an LF new body', () => {
        expect(SpecPushGuard.check(WITH_POINTER.replace(/\n/g, '\r\n'), WITH_POINTER).status)
          .toEqual('unchanged');
      });
    });

    describe('when the new body drops the pointer', () => {
      it('re-inserts it after the H1 of a new body that opens with one', () => {
        const result = SpecPushGuard.check(WITH_POINTER, '# New title\n\n## Context\n');

        expect(result.body).toEqual(`# New title\n\n${POINTER}\n\n## Context\n`);
        expect(result.status).toEqual('reinserted');
        expect(result.warnings.length).toEqual(1);
        expect(result.warnings[0]).toContain(POINTER);
      });

      it('re-inserts it as the first line of a new body without an H1', () => {
        const result = SpecPushGuard.check(WITH_POINTER, '## Context\n\ntext\n');

        expect(result.body).toEqual(`${POINTER}\n\n## Context\n\ntext\n`);
        expect(result.status).toEqual('reinserted');
      });

      it('turns an empty new body into the pointer line alone', () => {
        const result = SpecPushGuard.check(WITH_POINTER, '');

        expect(result.body).toEqual(POINTER);
        expect(result.status).toEqual('reinserted');
      });

      it('re-inserts the original line verbatim, without trailing whitespace from CR', () => {
        const result = SpecPushGuard.check(WITH_POINTER.replace(/\n/g, '\r\n'), '## Context');

        expect(result.body).toEqual(`${POINTER}\n\n## Context`);
      });

      it('treats a pointer moved into a fenced block as dropped and keeps the fenced copy', () => {
        const fenced = `# Title\n\n\`\`\`\n${POINTER}\n\`\`\`\n`;
        const result = SpecPushGuard.check(WITH_POINTER, fenced);

        expect(result.status).toEqual('reinserted');
        expect(result.body).toEqual(`# Title\n\n${POINTER}\n\n\`\`\`\n${POINTER}\n\`\`\`\n`);
      });

      it('still re-inserts it under allowChange: the override never permits a removal', () => {
        const result = SpecPushGuard.check(WITH_POINTER, '# Title\n', { allowChange: true });

        expect(result.status).toEqual('reinserted');
        expect(result.body).toEqual(`# Title\n\n${POINTER}\n`);
      });
    });

    describe('when the new body changes the pointer', () => {
      it('refuses, naming both lines', () => {
        expect(() => SpecPushGuard.check(WITH_POINTER, `# Title\n\n${OTHER_POINTER}\n`))
          .toThrowError(/refusing to push.*my-topic.*other-topic.*--allow-pointer-change/);
      });

      it('refuses a cosmetic-looking but real difference such as extra text', () => {
        expect(() => SpecPushGuard.check(WITH_POINTER, `# Title\n\n${POINTER} (draft)\n`))
          .toThrowError(/refusing to push/);
      });

      it('passes it as changed under allowChange', () => {
        const next = `# Title\n\n${OTHER_POINTER}\n`;

        expect(SpecPushGuard.check(WITH_POINTER, next, { allowChange: true })).toEqual({
          body: next, status: 'changed', warnings: []
        });
      });
    });

    describe('when the current pointer is invalid', () => {
      const invalid = '**Spec hub:** [docs/agents/specs/a/specs.md](docs/agents/specs/b/specs.md)';

      it('protects it verbatim: keeping it passes', () => {
        expect(SpecPushGuard.check(`${invalid}\n`, `${invalid}\n\ntext`).status).toEqual('unchanged');
      });

      it('protects it verbatim: dropping it re-inserts the invalid line', () => {
        expect(SpecPushGuard.check(`${invalid}\n`, 'text').body).toEqual(`${invalid}\n\ntext`);
      });

      it('protects it verbatim: fixing it counts as a change and is refused', () => {
        expect(() => SpecPushGuard.check(`${invalid}\n`, `${POINTER}\n`)).toThrowError(/refusing to push/);
      });
    });

    describe('when the current body has two pointers', () => {
      const two = `${POINTER}\n\n${OTHER_POINTER}\n`;

      it('protects only the first: dropping the second passes', () => {
        expect(SpecPushGuard.check(two, `${POINTER}\n`).status).toEqual('unchanged');
      });

      it('protects only the first: dropping the first re-inserts the first', () => {
        const result = SpecPushGuard.check(two, 'text');

        expect(result.body).toEqual(`${POINTER}\n\ntext`);
      });

      it('lets a new body that keeps the first and adds another pass', () => {
        expect(SpecPushGuard.check(POINTER, `${POINTER}\n\n${OTHER_POINTER}\n`).status)
          .toEqual('unchanged');
      });
    });
  });
});
