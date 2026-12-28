import { symlink } from 'node:fs/promises';
import path from 'node:path';
import { hubText, specFoldPreflightFixture } from '../../../../support/factories/specFoldPreflightFixture.js';
import { pointer } from '../../../../support/factories/specHubPointer.js';
import { HUB, TOPIC } from '../../../../support/factories/specTopic.js';

describe('SpecFoldPreflight complete-map', () => {
  const world = specFoldPreflightFixture();
  const { addSpec, failures } = world;

  it('reports an unmapped part, hub section and part section', async () => {
    await world.repo.write(HUB, hubText({ rows: ['| `a.md`: Other | `drop` |'] }));
    await world.repo.write(`${TOPIC}/a.md`, '# A\n\n## One\n\n## Other\n');
    await world.repo.commit('add spec');

    expect(await failures()).toEqual([
      'complete-map: hub section "Goal" has no fold map row, section "One" of part a.md has no fold map row'
    ]);
  });

  it('reports an unmapped part', async () => {
    await addSpec({ rows: ['| hub: Goal | `drop` |'] });

    expect(await failures()).toEqual(['complete-map: part a.md has no fold map row']);
  });
});

describe('SpecFoldPreflight listed-files', () => {
  const world = specFoldPreflightFixture();
  const { addSpec, failures } = world;

  it('reports a file that is not listed', async () => {
    await addSpec();
    await world.repo.write(`${TOPIC}/extra.md`);
    await world.repo.write(`${TOPIC}/sub/deep.md`);
    await world.repo.commit('extras');

    expect(await failures()).toEqual([`listed-files: ${TOPIC}/extra.md, ${TOPIC}/sub/deep.md`]);
  });

  it('reports a symlink even when it is listed', async () => {
    await addSpec();
    await symlink('a.md', path.join(world.repo.repoPath, TOPIC, 'link.md'));
    await world.repo.write(HUB, hubText({ parts: ['a.md', 'link.md'] }));
    await world.repo.commit('symlink');

    expect(await failures()).toEqual([`listed-files: ${TOPIC}/link.md (symlink)`]);
  });

  it('reports a listed part that the base ref lacks', async () => {
    await world.repo.write(HUB, hubText({ parts: ['a.md', 'gone.md'] }));
    await world.repo.write(`${TOPIC}/a.md`, '# A\n\n## One\n');
    await world.repo.commit('add spec');

    expect(await failures()).toEqual(['listed-files: missing: gone.md']);
  });

  it('reports a part link that is not allowed', async () => {
    await world.repo.write(HUB, hubText({ parts: ['a.md', '../escape.md'], rows: ['| hub: Goal | `drop` |', '| `a.md` | `drop` |', '| `../escape.md` | `drop` |'] }));
    await world.repo.write(`${TOPIC}/a.md`, '# A\n');
    await world.repo.commit('add spec');

    expect(await failures()).toEqual(['listed-files: not allowed: ../escape.md']);
  });
});

describe('SpecFoldPreflight destinations', () => {
  const world = specFoldPreflightFixture();
  const { addSpec, failures } = world;

  const refused = async (destination) => {
    await addSpec({ rows: ['| hub: Goal | `drop` |', `| \`a.md\` | ${destination} |`] });

    return failures();
  };

  it('refuses a path outside docs/agents', async () => {
    expect(await refused('`README.md`')).toEqual(['destinations: README.md (it is not under docs/agents/)']);
  });

  it('refuses a .. segment', async () => {
    expect(await refused('`docs/agents/../x.md`')).toEqual(['destinations: docs/agents/../x.md (it has a ".." segment)']);
  });

  it('refuses an absolute path', async () => {
    expect(await refused('`/docs/agents/x.md`')).toEqual(['destinations: /docs/agents/x.md (it is an absolute path)']);
  });

  it('refuses a path inside docs/agents/specs', async () => {
    expect(await refused('`docs/agents/specs/x.md` and `docs/agents/ok.md`')).toEqual([
      'destinations: docs/agents/specs/x.md (it is inside docs/agents/specs/, which the fold removes)'
    ]);
  });

  it('accepts a destination that does not exist yet', async () => {
    expect(await refused('`docs/agents/brand-new.md` (created by the fold)')).toEqual([]);
  });
});

describe('SpecFoldPreflight status', () => {
  const world = specFoldPreflightFixture();
  const { addSpec, failures } = world;

  for (const status of ['Ready', 'Implementing']) {
    it(`accepts ${status}`, async () => {
      await addSpec({ status });

      expect(await failures()).toEqual([]);
    });
  }

  for (const status of ['Drafting', 'nonsense']) {
    it(`refuses ${status}`, async () => {
      await addSpec({ status });

      expect(await failures()).toEqual([`status: Status is ${status}; only Ready or Implementing can be folded`]);
    });
  }

  it('refuses a missing Status', async () => {
    await addSpec({ status: null });

    expect(await failures()).toEqual(['status: Status is missing; only Ready or Implementing can be folded']);
  });
});

describe('SpecFoldPreflight fold-issue', () => {
  const world = specFoldPreflightFixture();
  const { addSpec, failures } = world;

  it('refuses a missing Folded by', async () => {
    await addSpec({ foldedBy: null });

    expect(await failures()).toEqual(['fold-issue: Folded by is missing']);
  });

  it('refuses a different fold issue', async () => {
    await addSpec({ foldedBy: '#51' });

    expect(await failures()).toEqual(['fold-issue: Folded by names #51, not #50']);
  });
});

describe('SpecFoldPreflight several failures', () => {
  const world = specFoldPreflightFixture();
  const { addSpec, failures } = world;

  it('reports every failure in check order', async () => {
    await addSpec({ status: 'Drafting', foldedBy: '#51', rows: ['| hub: Goal | `README.md` |'] });
    world.issues = [{ number: 7, title: 'A', body: pointer(HUB), labels: [] }];

    expect(await failures()).toEqual([
      'open-pointers: #7 A',
      'complete-map: part a.md has no fold map row',
      'destinations: README.md (it is not under docs/agents/)',
      'status: Status is Drafting; only Ready or Implementing can be folded',
      'fold-issue: Folded by names #51, not #50'
    ]);
  });
});
