import { specDialogueFixture } from '../../../../support/factories/specDialogueFixture.js';
import { HUB } from '../../../../support/factories/specTopic.js';

const OTHER_HUB = 'docs/agents/specs/other-topic/specs.md';
const OTHER_POINTER = `**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})`;

describe('SpecDialogue #run when a push fails', () => {
  const fixture = specDialogueFixture();
  const { call, discuss } = fixture;

  beforeEach(() => {
    fixture.body = '**Spec hub:** nothing\n';
    fixture.resolver = jasmine.createSpyObj('resolver', ['explain']);
    fixture.resolver.explain.and.callFake(async () => ({
      result: {
        state: 'not_ready', reason: 'invalid', hub: null, parts: [], missing_parts: [],
        source_line: '**Spec hub:** nothing', warnings: [], evidence: {}
      },
      invalidDetail: 'the pointer is not a single Markdown link'
    }));
  });

  it('exits 1 on a gh error and does not re-run the resolver', async () => {
    fixture.updateIssue.and.rejectWith(new Error('HTTP 502'));

    const { stdout, code } = await discuss(['fix', HUB, 'abort']);

    expect(code).toEqual(1);
    expect(stdout).toEqual('');
    expect(fixture.stderr.write).toHaveBeenCalledWith('Error: HTTP 502\n');
    expect(fixture.resolver.explain).toHaveBeenCalledTimes(1);
  });

  it('exits 1 on a guard refusal and leaves the issue unchanged', async () => {
    fixture.getIssue.and.callFake(async () => {
      fixture.bodyReads += 1;

      return { body: fixture.bodyReads === 1 ? '## Context\n' : `${OTHER_POINTER}\n` };
    });
    fixture.resolver.explain.and.callFake(async () => ({
      result: {
        state: 'none', hub: null, parts: [], missing_parts: [], reason: null,
        source_line: null, warnings: [], evidence: {}
      },
      invalidDetail: null
    }));

    const { code } = await call({
      answers: ['add_pointer', HUB], args: ['7', '--context', 'split', '--implementation-split']
    });

    expect(code).toEqual(1);
    expect(fixture.stderr.write.calls.mostRecent().args[0]).toContain('refusing to push');
    expect(fixture.updateIssue).not.toHaveBeenCalled();
    expect(fixture.resolver.explain).toHaveBeenCalledTimes(1);
  });
});

describe('SpecDialogue #run when the resolver or fetch fails', () => {
  const fixture = specDialogueFixture();
  const { discuss } = fixture;

  it('exits 1 with the error on stderr', async () => {
    fixture.getIssue.and.rejectWith(new Error('Error: could not fetch issue'));

    const { code, stdout } = await discuss([]);

    expect(code).toEqual(1);
    expect(stdout).toEqual('');
    expect(fixture.stderr.write).toHaveBeenCalled();
  });
});

describe('SpecDialogue #run usage errors', () => {
  const fixture = specDialogueFixture();
  const { call, addSpec } = fixture;

  const usage = [
    ['a missing context', ['7']],
    ['an unknown context', ['7', '--context', 'other']],
    ['a non-numeric id', ['abc', '--context', 'discuss']],
    ['an unknown flag', ['7', '--context', 'discuss', '--nope']],
    ['a valueless --restore', ['7', '--context', 'discuss', '--restore']],
    ['two action flags', ['7', '--context', 'discuss', '--repoint', '--fix-path', HUB]]
  ];

  usage.forEach(([name, args]) => {
    it(`exit 1 for ${name}`, async () => {
      const { code, stdout } = await call({ args });

      expect(code).toEqual(1);
      expect(stdout).toEqual('');
      expect(fixture.stderr.write.calls.mostRecent().args[0]).toContain('Usage: spec-dialogue');
      expect(fixture.getIssue).not.toHaveBeenCalled();
    });
  });

  it('accepts the flags in any order', async () => {
    await addSpec();

    const { stdout, code } = await call({ args: ['7', '--implementation-split', '--context', 'split'] });

    expect(code).toEqual(0);
    expect(stdout).toContain('STATE=ready');
  });
});
