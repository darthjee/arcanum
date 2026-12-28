import { chmod } from 'node:fs/promises';
import path from 'node:path';
import SpecFoldFooter from '../../../../../lib/utils/spec-hub/SpecFoldFooter.js';
import SpecResolver from '../../../../../lib/utils/spec-hub/SpecResolver.js';
import { hubWith, specResolverWorld } from '../../../../support/factories/specResolverWorld.js';
import { pointer } from '../../../../support/factories/specHubPointer.js';
import { HUB, TOPIC } from '../../../../support/factories/specTopic.js';
import { captureRejection } from '../../../../support/utils/captureRejection.js';
import { createSpecRepo } from '../../../../support/utils/specRepo.js';

describe('SpecResolver #resolve with absent files', () => {
  const world = specResolverWorld();
  const { write } = world;

  it('is missing when the hub is absent', async () => {
    expect(await world.resolver.resolve(pointer(HUB))).toEqual(jasmine.objectContaining({
      state: 'not_ready', reason: 'missing', hub: HUB, parts: [], missing_parts: [HUB]
    }));
  });

  it('is partial with every absent part', async () => {
    await write(HUB, hubWith('a.md', 'b.md', 'c.md'));
    await write(`${TOPIC}/b.md`);

    expect(await world.resolver.resolve(pointer(HUB))).toEqual(jasmine.objectContaining({
      state: 'not_ready', reason: 'partial', hub: HUB, parts: [],
      missing_parts: [`${TOPIC}/a.md`, `${TOPIC}/c.md`]
    }));
  });
});

describe('SpecResolver #resolve with an unreadable file', () => {
  const world = specResolverWorld();
  const { write } = world;

  beforeEach(() => {
    if (process.getuid?.() === 0) {
      pending('root can read any file');
    }
  });

  [HUB, `${TOPIC}/a.md`].forEach((file) => {
    it(`throws for ${path.basename(file)}`, async () => {
      await write(HUB, hubWith('a.md'));
      await write(`${TOPIC}/a.md`);
      await chmod(path.join(world.repoPath, file), 0o000);

      const error = await captureRejection(world.resolver.resolve(pointer(HUB)));

      expect(error.code).toEqual('EACCES');
    });
  });
});

describe('SpecResolver #resolve with git history', () => {
  let repo;

  beforeEach(async () => {
    repo = await createSpecRepo();
  });

  afterEach(async () => {
    await repo.cleanup();
  });

  const resolve = (line) => new SpecResolver({ repoPath: repo.repoPath }).resolve(line);

  it('is ready for a spec that exists only in the working tree', async () => {
    await repo.write(HUB, hubWith('a.md'));
    await repo.write(`${TOPIC}/a.md`);

    expect((await resolve(pointer(HUB))).state).toEqual('ready');
  });

  it('reports history none for a spec that never existed', async () => {
    expect((await resolve(pointer(HUB))).evidence).toEqual({
      [HUB]: { history: 'none', commit: null, renamed_to: null, folded_into: [] }
    });
  });

  it('reports the deletion commit and the fold destination of a folded spec', async () => {
    await repo.write(HUB, hubWith());
    await repo.commit('add');
    await repo.git('rm', '--quiet', HUB);
    await repo.write('docs/agents/architecture/x.md', `# X\n\n${SpecFoldFooter.line(HUB, 946)}\n`);
    const sha = await repo.commit('fold');

    expect(await resolve(pointer(HUB))).toEqual(jasmine.objectContaining({
      state: 'not_ready',
      reason: 'missing',
      missing_parts: [HUB],
      evidence: {
        [HUB]: {
          history: 'deleted',
          commit: sha,
          renamed_to: null,
          folded_into: [{ file: 'docs/agents/architecture/x.md', issue: 946 }]
        }
      }
    }));
  });

  it('reports evidence for each missing part', async () => {
    await repo.write(HUB, hubWith('a.md', 'b.md'));
    await repo.write(`${TOPIC}/a.md`);
    await repo.commit('add');
    await repo.git('rm', '--quiet', `${TOPIC}/a.md`);
    const sha = await repo.commit('remove a');

    const result = await resolve(pointer(HUB));

    expect(result.reason).toEqual('partial');
    expect(result.evidence).toEqual({
      [`${TOPIC}/a.md`]: { history: 'deleted', commit: sha, renamed_to: null, folded_into: [] },
      [`${TOPIC}/b.md`]: { history: 'none', commit: null, renamed_to: null, folded_into: [] }
    });
  });

  it('does not search fold footers for missing parts of an existing hub', async () => {
    await repo.write(HUB, hubWith('a.md'));
    await repo.write('docs/agents/architecture/x.md', `# X\n\n${SpecFoldFooter.line(HUB, 946)}\n`);
    await repo.commit('reuse a folded topic path');
    const find = spyOn(SpecFoldFooter, 'find').and.callThrough();

    const result = await resolve(pointer(HUB));

    expect(result.reason).toEqual('partial');
    expect(result.evidence).toEqual({
      [`${TOPIC}/a.md`]: { history: 'none', commit: null, renamed_to: null, folded_into: [] }
    });
    expect(find).not.toHaveBeenCalled();
  });
});
