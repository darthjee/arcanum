/**
 * The throwaway spec topic (a hub and two parts) shared by the specs that
 * work against a spec hub.
 */

export const TOPIC = 'docs/agents/specs/my-topic';
export const HUB = `${TOPIC}/specs.md`;
export const PART_A = `${TOPIC}/a.md`;
export const PART_B = `${TOPIC}/b.md`;
export const HUB_CONTENT = '# Spec\n\n## Parts\n\n- [a](a.md)\n- [b](b.md)\n';
export const POINTER = `**Spec hub:** [${HUB}](${HUB})`;

/**
 * Join output lines, each newline-terminated.
 * @param {...string} lines - the lines.
 * @returns {string} the output.
 */
export const output = (...lines) => lines.map((line) => `${line}\n`).join('');

/**
 * Write the hub and both parts and commit them as `add spec`.
 * @param {object} repo - a repo built by `createSpecRepo`.
 * @returns {Promise<string>} the commit sha.
 */
export async function seedSpec(repo) {
  await repo.write(HUB, HUB_CONTENT);
  await repo.write(PART_A);
  await repo.write(PART_B);

  return repo.commit('add spec');
}
