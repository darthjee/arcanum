import path from 'node:path';
import { createDockerDispatchWorld, runCalls, seedEngineConfig } from './engineDispatchDockerSetup.js';
import { createFakeDockerBin } from '../utils/fakeDockerBin.js';

/**
 * Registers the per-test harness of one group of engine.mode=docker
 * dispatch specs (spec/bin/engineDispatchDocker/): a fresh world seeded
 * with engine.mode=docker, cleaned up along with the fake docker
 * afterwards. Every `docker` call goes to the fake from
 * fakeDockerBin.js — no daemon, no network.
 * @returns {object} `world` (the same object throughout, refilled before
 *   each spec), `useFakeDocker(opts)`, `readCalls()` and `onlyRunCall()`.
 */
function useDockerDispatchHarness() {
  const world = {};
  let fake = null;

  beforeEach(async () => {
    Object.assign(world, await createDockerDispatchWorld());
    fake = null;
    await seedEngineConfig(world.repoPath);
  });

  afterEach(async () => {
    if (fake) await fake.cleanup();
    await world.cleanup();
  });

  /**
   * Builds the fake docker (put first on the world's PATH).
   * @param {object} [opts] - createFakeDockerBin options.
   * @returns {Promise<object>} the env to dispatch with.
   */
  async function useFakeDocker(opts = {}) {
    fake = await createFakeDockerBin(opts);

    return { ...world.env, PATH: `${fake.binDir}${path.delimiter}${world.env.PATH}` };
  }

  /**
   * @returns {Promise<object[]>} every logged `docker` call.
   */
  function readCalls() {
    return fake.readCalls();
  }

  /**
   * @returns {Promise<object>} the single logged `docker run` call.
   */
  async function onlyRunCall() {
    const runs = runCalls(await readCalls());

    expect(runs.length).toEqual(1);

    return runs[0];
  }

  return { world, useFakeDocker, readCalls, onlyRunCall };
}

/**
 * Declares a top-level `engine_dispatch.sh (engine.mode docker) <concern>`
 * suite with its own harness. Jasmine rejects duplicate suite names, so
 * the concern is part of the title instead of a nested `describe` under a
 * title repeated across files.
 * @param {string} concern - the rest of the suite title.
 * @param {function(object): void} body - declares the specs; receives the harness.
 */
export function describeDockerDispatch(concern, body) {
  describe(`engine_dispatch.sh (engine.mode docker) ${concern}`, () => {
    body(useDockerDispatchHarness());
  });
}
