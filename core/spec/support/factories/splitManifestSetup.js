import SplitManifest from '../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import { splitIssueCommandFixture } from './splitIssueCommandFixture.js';

export const ISSUE_ID = '999';
export const HUB = 'docs/agents/specs/my-topic/specs.md';

/**
 * Wires up the temp repo and a fresh `SplitManifest` on it before each
 * example, for the `SplitManifest` specs.
 * @returns {object} a mutable state object — `{ repoPath, manifest }` —
 *   populated once `beforeEach` runs.
 */
export function splitManifestSetup() {
  const state = splitIssueCommandFixture();

  beforeEach(() => {
    state.manifest = new SplitManifest(state.repoPath, ISSUE_ID);
  });

  return state;
}
