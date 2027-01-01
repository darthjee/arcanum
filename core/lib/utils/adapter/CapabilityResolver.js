const REASON_TEXT = Object.freeze({
  undeclared: 'the skill does not declare it',
  missing: 'the adapter manifest has no entry for it',
  unsupported: 'the adapter does not support it',
  unproven: 'its emulation has no proof record'
});

/**
 * Resolves the names a step needs against one skill's declaration and one
 * harness's manifest and proof records.
 */
class CapabilityResolver {
  /**
   * @param {object} options - what to resolve against.
   * @param {string} options.skill - the skill folder name.
   * @param {string} options.harness - the harness name.
   * @param {{requires: string[], alternatives: Map<string, string[]>}} options.declaration
   *   - the skill's declaration.
   * @param {object} options.manifest - the harness's adapter manifest.
   * @param {Set<string>} options.proofs - the proven ids.
   */
  constructor({ skill, harness, declaration, manifest, proofs }) {
    this.skill = skill;
    this.harness = harness;
    this.declaration = declaration;
    this.manifest = manifest;
    this.proofs = proofs;
  }

  /**
   * @param {string} name - a `requires` entry or an `alternatives` key.
   * @returns {{name: string, available: boolean, capability: (string|undefined),
   *   failures: Array<{capability: string, reason: string, mechanism: string, diagnostic: string}>}}
   *   the selected capability, or why each tried one failed, in declared order.
   */
  resolve(name) {
    const candidates = this.#candidates(name);

    if (!candidates) {
      return { name, available: false, failures: [this.#failure(name, 'undeclared')] };
    }

    const failures = [];

    for (const capability of candidates) {
      const reason = this.#reason(capability);

      if (!reason) {
        return { name, available: true, capability, failures: [] };
      }

      failures.push(this.#failure(capability, reason));
    }

    return { name, available: false, failures };
  }

  #candidates(name) {
    if (this.declaration.alternatives.has(name)) {
      return this.declaration.alternatives.get(name);
    }

    return this.declaration.requires.includes(name) ? [name] : null;
  }

  #entry(capability) {
    const { capabilities } = this.manifest;

    return Object.hasOwn(capabilities, capability) ? capabilities[capability] : undefined;
  }

  // Only `native`, or `emulated` with a proof record, is available.
  #reason(capability) {
    const entry = this.#entry(capability);

    if (!entry) {
      return 'missing';
    }

    if (entry.status === 'native') {
      return null;
    }

    if (entry.status !== 'emulated') {
      return 'unsupported';
    }

    return this.proofs.has(entry.proof) ? null : 'unproven';
  }

  #failure(capability, reason) {
    const mechanism = (this.#entry(capability)?.mechanism ?? '').replace(/[\r\n]+/g, ' ');
    const diagnostic = `Skill '${this.skill}' is blocked on capability '${capability}' `
      + `for harness '${this.harness}': ${reason} (${REASON_TEXT[reason]}). `
      + `Mechanism: ${mechanism || 'none'}`;

    return { capability, reason, mechanism, diagnostic };
  }
}

export default CapabilityResolver;
