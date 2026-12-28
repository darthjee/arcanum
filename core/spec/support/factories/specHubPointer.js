import SpecHubPointer from '../../../lib/utils/spec-hub/SpecHubPointer.js';

export const FLAT_HUB = 'docs/agents/specs/my-topic.md';
export const DIR_HUB = 'docs/agents/specs/my-topic/specs.md';

/**
 * Build a pointer line whose link text and target are both `path`.
 * @param {string} path - the hub path.
 * @returns {string} the pointer line.
 */
export const pointer = (path) => `**Spec hub:** [${path}](${path})`;

/**
 * Join lines with `\n`.
 * @param {...string} lines - the body lines.
 * @returns {string} the body.
 */
export const body = (...lines) => lines.join('\n');

/**
 * Parse a body holding only a pointer line with the given value.
 * @param {string} value - the text after the key.
 * @returns {object} the parsed match.
 */
export const matchOf = (value) => SpecHubPointer.parse(`**Spec hub:** ${value}`).match;
