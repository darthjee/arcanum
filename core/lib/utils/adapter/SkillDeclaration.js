import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { CAPABILITIES } from './CapabilityVocabulary.js';

const SKILL_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ALTERNATIVE_NAME = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;

const FENCE = '---';
const DECLARATION_KEY = /^(requires|alternatives):(.*)$/;
const REQUIRE_ITEM = /^ {2}- (\S+)\s*$/;
const ALTERNATIVE_KEY = /^ {2}([^\s:-][^\s:]*):\s*$/;
const ALTERNATIVE_ITEM = /^ {4}- (\S+)\s*$/;

/**
 * Loads the `requires` / `alternatives` capability declaration from a
 * skill's `SKILL.md` frontmatter. Only two-space, block style YAML is
 * accepted; every other frontmatter key is ignored.
 */
class SkillDeclaration {
  /**
   * @param {object} options - the loader's options.
   * @param {string} options.rootDir - the directory holding the skill folders.
   */
  constructor({ rootDir }) {
    this.rootDir = rootDir;
  }

  /**
   * @param {string} skill - the skill folder name.
   * @returns {Promise<{requires: string[], alternatives: Map<string, string[]>}>}
   *   the declaration.
   * @throws {Error} on a bad or unknown skill name, or a malformed
   *   declaration.
   */
  async load(skill) {
    if (typeof skill !== 'string' || !SKILL_NAME.test(skill)) {
      throw new Error(`Error: invalid skill name ${JSON.stringify(skill)}`);
    }

    const file = path.join(this.rootDir, skill, 'SKILL.md');
    let content;

    try {
      content = await readFile(file, 'utf8');
    } catch (cause) {
      const reason = cause.code === 'ENOENT' ? `unknown skill '${skill}'` : `cannot read ${file} (${cause.code})`;

      throw new Error(`Error: ${reason}`, { cause });
    }

    return this.parse(content, file);
  }

  /**
   * @param {string} content - the whole `SKILL.md` text.
   * @param {string} file - its path, for diagnostics.
   * @returns {{requires: string[], alternatives: Map<string, string[]>}} the
   *   declaration.
   * @throws {Error} on a malformed declaration.
   */
  parse(content, file) {
    const fail = (reason) => {
      throw new Error(`Error: invalid capability declaration: ${file}: ${reason}`);
    };
    const blocks = this.#blocks(this.#frontmatter(content, fail), fail);

    if (!blocks.has('requires')) {
      fail('missing "requires"');
    }

    const requires = this.#requires(blocks.get('requires'), fail);
    const alternatives = blocks.has('alternatives')
      ? this.#alternatives(blocks.get('alternatives'), fail)
      : new Map();

    return { requires, alternatives };
  }

  #frontmatter(content, fail) {
    const lines = content.split(/\r?\n/);
    const end = lines.indexOf(FENCE, 1);

    if (lines[0] !== FENCE || end === -1) {
      fail('missing frontmatter');
    }

    return lines.slice(1, end);
  }

  // The non-blank lines under each declaration key, up to the next
  // top-level key.
  #blocks(lines, fail) {
    const blocks = new Map();
    let block = null;

    for (const line of lines) {
      const declaration = DECLARATION_KEY.exec(line);

      if (declaration) {
        const [, key, inline] = declaration;

        if (inline.trim() !== '') {
          fail(`"${key}" must use block style`);
        }

        if (blocks.has(key)) {
          fail(`duplicate "${key}"`);
        }

        block = [];
        blocks.set(key, block);
      } else if (/^[^\s#-]/.test(line)) {
        block = null;
      } else if (line.trim() !== '') {
        block?.push(line);
      }
    }

    return blocks;
  }

  #requires(lines, fail) {
    const ids = lines.map((line) => REQUIRE_ITEM.exec(line)?.[1] ?? fail(`malformed "requires" line "${line}"`));

    return this.#capabilities(ids, 'requires', fail);
  }

  #alternatives(lines, fail) {
    const alternatives = new Map();
    let ids = null;

    for (const line of lines) {
      const name = ALTERNATIVE_KEY.exec(line)?.[1];
      const id = ALTERNATIVE_ITEM.exec(line)?.[1];

      if (name) {
        this.#checkAlternativeName(name, alternatives, fail);
        ids = [];
        alternatives.set(name, ids);
      } else if (id && ids) {
        ids.push(id);
      } else {
        fail(`malformed "alternatives" line "${line}"`);
      }
    }

    if (alternatives.size === 0) {
      fail('"alternatives" is empty');
    }

    for (const [name, list] of alternatives) {
      this.#capabilities(list, `alternatives ${name}`, fail);
    }

    return alternatives;
  }

  #checkAlternativeName(name, alternatives, fail) {
    if (!ALTERNATIVE_NAME.test(name)) {
      fail(`invalid "alternatives" key "${name}"`);
    }

    if (CAPABILITIES.includes(name)) {
      fail(`"alternatives" key "${name}" equals a capability id`);
    }

    if (alternatives.has(name)) {
      fail(`duplicate "alternatives" key "${name}"`);
    }
  }

  #capabilities(ids, label, fail) {
    if (ids.length === 0) {
      fail(`"${label}" is empty`);
    }

    ids.forEach((id, index) => {
      if (!CAPABILITIES.includes(id)) {
        fail(`unknown capability "${id}" in "${label}"`);
      }

      if (ids.indexOf(id) !== index) {
        fail(`duplicate capability "${id}" in "${label}"`);
      }
    });

    return ids;
  }
}

export { ALTERNATIVE_NAME };
export default SkillDeclaration;
