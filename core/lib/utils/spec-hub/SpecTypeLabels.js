/**
 * The five permanent spec-type labels, in canonical order. Each entry is
 * frozen. The bash twin is `arcanum/_lib/spec_type_labels.sh`; a parity
 * spec keeps the two in step.
 * @type {Array<{type: string, name: string, color: string}>}
 */
const TYPES = Object.freeze([
  Object.freeze({ type: 'generation', name: 'Spec Generation', color: '055961' }),
  Object.freeze({ type: 'enhancement', name: 'Spec Enhancement', color: '0e7c86' }),
  Object.freeze({ type: 'implementation_split', name: 'Spec Split', color: '1a9aa6' }),
  Object.freeze({ type: 'implementation', name: 'Spec Implementation', color: '5fc4cf' }),
  Object.freeze({ type: 'fold', name: 'Spec Fold', color: 'a5e3e9' }),
]);

/**
 * Normalize a label name for comparison: trim and lowercase.
 * @param {(string|number|null|undefined)} name - the candidate name.
 * @returns {(string|null)} the normalized name, or null for a non-string.
 */
const normalize = (name) => (typeof name === 'string' ? name.trim().toLowerCase() : null);

/**
 * The single Node source of truth for the five spec-type labels
 * (`Spec Generation`, `Spec Enhancement`, `Spec Split`,
 * `Spec Implementation`, `Spec Fold`). Pure lookups: no file system,
 * git or network access.
 */
class SpecTypeLabels {
  /**
   * The canonical table, frozen, in order.
   * @type {Array<{type: string, name: string, color: string}>}
   */
  static TYPES = TYPES;

  /**
   * The label name for a type key.
   * @param {string} type - the type key (e.g. `implementation_split`).
   * @returns {string} the label name.
   * @throws {Error} when the type key is unknown.
   */
  static labelFor(type) {
    return SpecTypeLabels.#entry(type).name;
  }

  /**
   * The label colour for a type key.
   * @param {string} type - the type key.
   * @returns {string} the six-character hex colour, without `#`.
   * @throws {Error} when the type key is unknown.
   */
  static colorFor(type) {
    return SpecTypeLabels.#entry(type).color;
  }

  /**
   * Whether a name is one of the five type labels. Ignores case and
   * surrounding whitespace.
   * @param {(string|number|null|undefined)} name - the candidate label name.
   * @returns {boolean} true for a type label; false otherwise, including
   *   non-string input.
   */
  static isTypeLabel(name) {
    const wanted = normalize(name);
    if (wanted === null) {
      return false;
    }
    return TYPES.some((entry) => entry.name.toLowerCase() === wanted);
  }

  /**
   * The type keys present in a label list.
   * @param {Array<string>} labels - label names.
   * @returns {Array<string>} the type keys, in table order, no duplicates;
   *   empty when no label is a type label.
   */
  static typesOf(labels) {
    const wanted = new Set((Array.isArray(labels) ? labels : []).map(normalize));
    return TYPES
      .filter((entry) => wanted.has(entry.name.toLowerCase()))
      .map((entry) => entry.type);
  }

  /**
   * Find the table entry of a type key.
   * @param {string} type - the type key.
   * @returns {{type: string, name: string, color: string}} the entry.
   * @throws {Error} when the type key is unknown.
   */
  static #entry(type) {
    const entry = TYPES.find((candidate) => candidate.type === type);
    if (!entry) {
      throw new Error(`Unknown spec type: ${type}`);
    }
    return entry;
  }
}

export default SpecTypeLabels;
