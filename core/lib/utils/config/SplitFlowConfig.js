import ConfigChain from '../../../../shared/lib/config/ConfigChain.js';

const NAMESPACE = 'arcanum-split-issue';

/** `arcanum-split-issue.spec_flow`'s fallback, checked against keys.json by the defaults drift spec. */
export const DEFAULT_SPEC_FLOW = 'none';

/** `arcanum-split-issue.ask_spec_flow`'s fallback, checked against keys.json by the defaults drift spec. */
export const DEFAULT_ASK_SPEC_FLOW = true;

/** The recognized `arcanum-split-issue.spec_flow` values, checked against keys.json by the defaults drift spec. */
export const SPEC_FLOWS = Object.freeze(['specs-first', 'specs-inline', 'none']);

/**
 * Reader of the split's spec-flow config keys
 * (`arcanum-split-issue.spec_flow` and
 * `arcanum-split-issue.ask_spec_flow`), resolved across the config
 * tiers by `ConfigChain`. An unrecognized value warns on stderr and
 * falls back to the key's default.
 */
class SplitFlowConfig {
  /**
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {ConfigChain} [deps.configChain] - the tiered config reader.
   * @param {{write: function(string): unknown}} [deps.stderr] - where warnings
   *   are written.
   */
  constructor({ configChain = new ConfigChain(), stderr = process.stderr } = {}) {
    this._configChain = configChain;
    this._stderr = stderr;
  }

  /**
   * @param {string} repoPath - the target repo's local checkout path.
   * @returns {Promise<{specFlow: string, specFlowTier: string, askSpecFlow: boolean, specFlowInvalid: boolean}>}
   *   `specFlow` is one of `SPEC_FLOWS`; `specFlowTier` is the tier it
   *   came from (`local`/`repo`/`global`), or `default` when
   *   `spec_flow` is unset or invalid; `askSpecFlow` tells whether the
   *   spec-flow question should be asked; `specFlowInvalid` is true
   *   only when `spec_flow` was set to an unrecognized value (and so
   *   fell back to the default), telling "invalid" apart from "unset".
   */
  async resolve(repoPath) {
    const { specFlow, specFlowTier, specFlowInvalid } = await this._resolveSpecFlow(repoPath);
    const askSpecFlow = await this._resolveAskSpecFlow(repoPath);

    return { specFlow, specFlowTier, askSpecFlow, specFlowInvalid };
  }

  /**
   * @param {string} repoPath - the target repo's local checkout path.
   * @returns {Promise<{specFlow: string, specFlowTier: string, specFlowInvalid: boolean}>}
   *   the resolved flow, its tier, and whether the configured value was
   *   unrecognized.
   */
  async _resolveSpecFlow(repoPath) {
    const source = await this._configChain.readWithSource(repoPath, NAMESPACE, 'spec_flow');

    if (source && SPEC_FLOWS.includes(source.value)) {
      return { specFlow: source.value, specFlowTier: source.tier, specFlowInvalid: false };
    }

    if (source) {
      this._warn('spec_flow', source.value, DEFAULT_SPEC_FLOW);
    }

    return { specFlow: DEFAULT_SPEC_FLOW, specFlowTier: 'default', specFlowInvalid: Boolean(source) };
  }

  /**
   * @param {string} repoPath - the target repo's local checkout path.
   * @returns {Promise<boolean>} the configured boolean, or the default
   *   when unset or not a boolean.
   */
  async _resolveAskSpecFlow(repoPath) {
    const source = await this._configChain.readWithSource(repoPath, NAMESPACE, 'ask_spec_flow');

    if (typeof source?.value === 'boolean') {
      return source.value;
    }

    if (source) {
      this._warn('ask_spec_flow', source.value, DEFAULT_ASK_SPEC_FLOW);
    }

    return DEFAULT_ASK_SPEC_FLOW;
  }

  /**
   * @param {string} key - the key under `arcanum-split-issue`.
   * @param {unknown} value - the unrecognized value.
   * @param {unknown} fallback - the value used instead.
   * @returns {void}
   */
  _warn(key, value, fallback) {
    const formatted = typeof value === 'string' ? value : JSON.stringify(value);

    this._stderr.write(`Warning: unrecognized ${NAMESPACE}.${key} value '${formatted}' — falling back to '${fallback}'.\n`);
  }
}

export default SplitFlowConfig;
