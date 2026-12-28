import { rm } from 'node:fs/promises';
import path from 'node:path';
import { SINGLE, hubText, specFoldPreflightFixture } from '../../../../support/factories/specFoldPreflightFixture.js';
import { pointer } from '../../../../support/factories/specHubPointer.js';
import { HUB, TOPIC } from '../../../../support/factories/specTopic.js';
import { captureRejection } from '../../../../support/utils/captureRejection.js';

describe('SpecFoldPreflight a clean spec', () => {
  const world = specFoldPreflightFixture();
  const { addSpec, check } = world;

  it('passes for a directory hub', async () => {
    await addSpec();

    expect(await check()).toEqual([]);
  });

  it('passes for a single-file hub', async () => {
    await world.repo.write(SINGLE, hubText({ parts: [], rows: ['| hub: Goal | `docs/agents/new-doc.md` |'] }));
    await world.repo.commit('add small spec');

    expect(await check(SINGLE)).toEqual([]);
  });

  it('reads the base ref, so deleted working tree spec files still pass', async () => {
    await addSpec();
    await rm(path.join(world.repo.repoPath, TOPIC), { recursive: true });

    expect(await check()).toEqual([]);
  });
});

describe('SpecFoldPreflight open-pointers', () => {
  const world = specFoldPreflightFixture();
  const { addSpec, check, failures } = world;

  beforeEach(addSpec);

  it('refuses while another open issue carries the pointer', async () => {
    world.issues = [
      { number: 7, title: 'Enhance\nit', body: `Intro\n\n${pointer(HUB)}\n`, labels: [] },
      { number: 9, title: 'Other', body: pointer('docs/agents/specs/other.md'), labels: [] }
    ];

    expect(await failures()).toEqual(['open-pointers: #7 Enhance it']);
  });

  it('lists every holder', async () => {
    world.issues = [
      { number: 7, title: 'A', body: pointer(HUB), labels: [] },
      { number: 8, title: 'B', body: pointer(HUB), labels: [{ name: 'bug' }] }
    ];

    expect(await failures()).toEqual(['open-pointers: #7 A, #8 B']);
  });

  it('excludes the fold issue itself, Epic issues and issues without a pointer', async () => {
    world.issues = [
      { number: 50, title: 'Fold', body: pointer(HUB), labels: [] },
      { number: 8, title: 'Epic', body: pointer(HUB), labels: [{ name: 'Epic' }] },
      { number: 9, title: 'Plain', body: 'no pointer', labels: [] },
      { number: 10, title: 'Null body', body: null, labels: [] }
    ];

    expect(await check()).toEqual([]);
  });
});

describe('SpecFoldPreflight operational errors', () => {
  const world = specFoldPreflightFixture();
  const { addSpec, check } = world;

  it('throws for a path that is not a hub path', async () => {
    const error = await captureRejection(check('docs/agents/specs/UPPER.md'));

    expect(error.message).toBe('not a spec hub path: docs/agents/specs/UPPER.md');
  });

  it('throws when the hub is absent on the base ref', async () => {
    const error = await captureRejection(check());

    expect(error.message).toBe(`could not read ${HUB} on main`);
  });

  it('throws when the base ref cannot be read', async () => {
    await addSpec();
    world.preflight.repoConfig = { getSafeBranch: async () => 'origin/nowhere' };
    const error = await captureRejection(check());

    expect(error.message).toBe(`could not read ${HUB} on origin/nowhere`);
  });

  it('throws when the open issues cannot be listed', async () => {
    await addSpec();
    world.preflight.issueClient = { listOpenIssues: async () => { throw new Error('Error: could not list open issues in o/r'); } };
    const error = await captureRejection(check());

    expect(error.message).toBe('Error: could not list open issues in o/r');
  });
});
