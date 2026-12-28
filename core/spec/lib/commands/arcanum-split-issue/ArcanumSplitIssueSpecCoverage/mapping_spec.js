import ArcanumSplitIssueSpecCoverage from '../../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage.js';
import SplitManifest from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import { SPEC_DRIVEN_HUB } from '../../../../support/factories/specDrivenHub.js';
import { commandResult } from '../../../../support/factories/specDrivenWorld.js';
import {
  GUARD,
  ISSUE_ID,
  ORDERING,
  RESOLVER,
  splitIssueSpecCoverageSetup
} from '../../../../support/factories/splitIssueSpecCoverageSetup.js';

describe('ArcanumSplitIssueSpecCoverage units', () => {
  const fixture = splitIssueSpecCoverageSetup();
  const { call } = fixture;

  it('prints the non-drop rows, then the drop rows', async () => {
    expect(await call('units')).toEqual({
      stdout: `UNIT=${RESOLVER}\nUNIT=${GUARD}\nUNIT=${ORDERING}\nDROP=hub: Goal\nDROP=\`acceptance.md\`\n`,
      code: 0
    });
  });

  it('exits 2 without a spec-driven manifest', async () => {
    await new SplitManifest(fixture.repoPath, ISSUE_ID).delete();

    const result = await call('units');

    expect(result.code).toEqual(2);
    expect(result.stdout).toContain('ERROR=');
  });

  it('exits 2 for a pointer-copy manifest', async () => {
    await new SplitManifest(fixture.repoPath, ISSUE_ID).setMode('pointer_copy', SPEC_DRIVEN_HUB);

    expect((await call('units')).code).toEqual(2);
  });
});

describe('ArcanumSplitIssueSpecCoverage cover, waive and uncover', () => {
  const fixture = splitIssueSpecCoverageSetup();
  const { call, coverage } = fixture;

  it('records a title and a waiver, and clears a mapping', async () => {
    expect(await call('cover', RESOLVER, ' Shared resolver ')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
    expect(await call('waive', GUARD, 'build history')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
    expect(await coverage()).toEqual({ [RESOLVER]: { title: 'Shared resolver' }, [GUARD]: { waived: 'build history' } });

    expect((await call('uncover', RESOLVER)).code).toEqual(0);
    expect(await coverage()).toEqual({ [GUARD]: { waived: 'build history' } });
  });

  it('replaces an earlier mapping of the same unit', async () => {
    await call('cover', RESOLVER, 'One');
    await call('waive', RESOLVER, 'later');

    expect(await coverage()).toEqual({ [RESOLVER]: { waived: 'later' } });
  });

  it('rejects an unknown unit, and a drop row', async () => {
    for (const unit of ['`nope.md`', 'hub: Goal']) {
      const result = await call('cover', unit, 'T');

      expect(result.code).toEqual(2);
      expect(result.stdout).toContain('ERROR=unknown unit');
    }

    expect((await call('uncover', '`nope.md`')).code).toEqual(2);
    expect(await coverage()).toEqual({});
  });

  it('rejects a blank waive reason and a blank title', async () => {
    expect((await call('waive', RESOLVER, '   ')).code).toEqual(2);
    expect((await call('cover', RESOLVER, '')).code).toEqual(2);
    expect(await coverage()).toEqual({});
  });

  it('rejects a title or reason with a pipe or newline', async () => {
    expect((await call('cover', RESOLVER, 'a | b')).code).toEqual(2);
    expect((await call('cover', RESOLVER, 'a\nb')).code).toEqual(2);
    expect((await call('waive', RESOLVER, 'a | b')).code).toEqual(2);
    expect(await coverage()).toEqual({});
  });

  it('rejects a wrong argument count', async () => {
    expect((await call('cover', RESOLVER)).code).toEqual(2);
    expect((await call('uncover', RESOLVER, 'x')).code).toEqual(2);
  });
});

describe('ArcanumSplitIssueSpecCoverage check', () => {
  const fixture = splitIssueSpecCoverageSetup();
  const { call, coverAll } = fixture;

  it('reports every gap with exit 2', async () => {
    await call('cover', RESOLVER, 'Shared resolver');

    expect(await call('check')).toEqual({ stdout: `STATUS=gaps\nGAP=${GUARD}\nGAP=${ORDERING}\n`, code: 2 });
  });

  it('is ok once every unit is covered or waived', async () => {
    await coverAll();

    expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
  });

  it('lets one issue cover several units', async () => {
    await call('cover', RESOLVER, 'Same');
    await call('cover', GUARD, 'Same');
    await call('cover', ORDERING, 'Same');

    expect((await call('check')).code).toEqual(0);
  });
});

describe('ArcanumSplitIssueSpecCoverage usage', () => {
  const fixture = splitIssueSpecCoverageSetup();
  const { call } = fixture;

  it('rejects an unknown subcommand, extra arguments and a bad id', async () => {
    expect((await call('nope')).code).toEqual(2);
    expect((await call('units', 'x')).code).toEqual(2);
    expect((await call('check', 'x')).code).toEqual(2);
    expect((await commandResult(() => new ArcanumSplitIssueSpecCoverage(fixture.context).run('abc', 'units'))).code)
      .toEqual(2);
  });
});
