import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordFlowCSplit } from '../../../support/factories/flowCGoldenScenario.js';
import { createGitFixtureRepo } from '../../../support/utils/gitFixtureRepo.js';

const GOLDEN_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..', '..', '..', 'support', 'fixtures', 'arcanum-split-issue', 'flow-c-golden.json'
);

/**
 * Flow C golden fixture: pins down every GitHub call a today's-style
 * split makes (the batch push, then the per-file recovery path). It was
 * captured before any spec-first split code landed, and must never be
 * edited by later changes: if it has to change, Flow C has regressed.
 */
describe('Flow C golden fixture (arcanum-split-issue push + recovery)', () => {
  let fixtureRepo;
  let golden;
  let actual;

  beforeEach(async () => {
    fixtureRepo = await createGitFixtureRepo();
    golden = JSON.parse(await readFile(GOLDEN_PATH, 'utf8'));
    actual = await recordFlowCSplit(fixtureRepo.repoPath);
  });

  afterEach(async () => {
    await fixtureRepo.cleanup();
  });

  it('sends exactly the recorded gh/REST calls, bodies included', () => {
    expect(actual.calls).toEqual(golden.calls);
  });

  it('prints the recorded push and recovery stdout', () => {
    expect(actual.push).toEqual(golden.push);
    expect(actual.recovery).toEqual(golden.recovery);
  });

  it('never puts a Spec hub pointer in any body', () => {
    const bodies = actual.calls.filter((call) => call.kind === 'fetch').map((call) => call.body.body);

    expect(bodies.length).toBeGreaterThan(0);
    bodies.forEach((body) => expect(body).not.toContain('**Spec hub:** '));
  });

  it('never touches dependencies/blocked_by', () => {
    const serialized = actual.calls.map((call) => JSON.stringify(call));

    expect(serialized.filter((line) => line.includes('blocked_by'))).toEqual([]);
    expect(serialized.filter((line) => line.includes('dependencies'))).toEqual([]);
  });
});
