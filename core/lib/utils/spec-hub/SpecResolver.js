import { constants } from 'node:fs';
import { lstat, open, readFile } from 'node:fs/promises';
import path from 'node:path';
import SpecFoldFooter from './SpecFoldFooter.js';
import SpecGitEvidence from './SpecGitEvidence.js';
import SpecHubPointer from './SpecHubPointer.js';

/** The file name of a directory-layout hub. */
const DIRECTORY_HUB = 'specs.md';

/** Matches a `## Parts` heading line. */
const PARTS_HEADING_PATTERN = /^## +Parts[ \t]*$/;

/** Matches an H1 or H2, either of which ends the `## Parts` section. */
const SECTION_END_PATTERN = /^##? /;

/** A code fence run, up to three spaces in. */
const FENCE_PATTERN = /^ {0,3}(`{3,}|~{3,})/;

/** An inline Markdown link; the first group is everything between the parentheses. */
const INLINE_LINK_PATTERN = /\[(?:[^[\]]|\[[^\]]*\])*\]\(([^)]*)\)/g;

/** What each `SpecHubPointer` rejection reason means. */
const POINTER_DETAILS = {
  malformed_link: 'the pointer is not a single Markdown link',
  trailing_text: 'text follows the pointer link',
  text_target_mismatch: 'the link text and target differ',
  outside_allowlist: 'the path is not a canonical path under docs/agents/specs/',
  not_hub_shape: 'the path does not have a hub shape'
};

/** Why a path that exists cannot be used, by what it is. */
const KIND_DETAILS = {
  symlink: 'is or crosses a symlink',
  other: 'is not a regular file'
};

/** A URL scheme prefix. */
const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:/i;

/** Whitespace or control characters, none of which a bare part path carries. */
// eslint-disable-next-line no-control-regex
const UNSAFE_TARGET_PATTERN = /[\s\u0000-\u001f\u007f]/;

/**
 * The shared spec resolver of
 * `docs/agents/specs/spec-first-split-flow/resolver.md`: decides, from an
 * issue body's `**Spec hub:**` pointer, whether the declared spec can be
 * read. Every read is scoped under an explicit repo path, no symlink is
 * ever followed, and an `invalid` pointer reads nothing further.
 */
class SpecResolver {
  /**
   * @param {object} options - the resolver options.
   * @param {string} options.repoPath - the repo root every read is scoped under.
   * @param {SpecGitEvidence} [options.gitEvidence] - the git history reader.
   * @param {typeof SpecFoldFooter} [options.foldFooter] - the footer search.
   */
  constructor({ repoPath, gitEvidence = new SpecGitEvidence({ repoPath }), foldFooter = SpecFoldFooter }) {
    this.repoPath = repoPath;
    this.gitEvidence = gitEvidence;
    this.foldFooter = foldFooter;
  }

  /**
   * Resolve the spec an issue body declares. Existence is checked on the
   * working tree.
   * @param {string} body - the issue body.
   * @returns {Promise<{state: ('none'|'ready'|'not_ready'), hub: (string|null),
   *   parts: string[], missing_parts: string[],
   *   reason: (null|'missing'|'partial'|'invalid'), source_line: (string|null),
   *   warnings: string[], evidence: object}>} the resolved state.
   * @throws {Error} when a hub or part exists but cannot be read.
   */
  async resolve(body) {
    return (await this.explain(body)).result;
  }

  /**
   * Resolve like `resolve`, also saying what made a pointer `invalid`.
   * The detail is kept out of the result, whose shape is stable.
   * @param {string} body - the issue body.
   * @returns {Promise<{result: object, invalidDetail: (string|null)}>} the
   *   resolved state and, for `invalid` only, a one-line explanation.
   * @throws {Error} when a hub or part exists but cannot be read.
   */
  async explain(body) {
    const { invalidDetail = null, ...result } = await this.#resolveBody(body);

    return { result, invalidDetail };
  }

  /**
   * Resolve a body, keeping any `invalidDetail` on the result.
   * @param {string} body - the issue body.
   * @returns {Promise<object>} the resolved state.
   */
  async #resolveBody(body) {
    const { match, extra } = SpecHubPointer.parse(body);

    if (!match) {
      return SpecResolver.#result({});
    }

    const base = {
      source_line: match.sourceLine,
      warnings: SpecResolver.#warnings(match, extra)
    };

    if (!match.valid) {
      return SpecResolver.#invalid(base, POINTER_DETAILS[match.reason]);
    }

    return this.#resolveHub(match.hub, base);
  }

  /**
   * Resolve a parser-validated hub path.
   * @param {string} hub - the repo-relative hub path.
   * @param {object} base - the fields already known from the pointer.
   * @returns {Promise<object>} the resolved state.
   */
  async #resolveHub(hub, base) {
    const found = { ...base, hub };
    const kind = await this.#kind(hub);

    if (kind === 'missing') {
      return this.#notReady(found, 'missing', [hub]);
    }

    if (kind !== 'file') {
      return SpecResolver.#invalid(found, `the hub ${KIND_DETAILS[kind]}`);
    }

    const content = await readFile(path.join(this.repoPath, hub), 'utf8');

    return this.#resolveParts(hub, SpecResolver.#partTargets(content), found);
  }

  /**
   * Confine and check the parts a hub lists.
   * @param {string} hub - the repo-relative hub path.
   * @param {string[]} targets - the link targets under `## Parts`.
   * @param {object} found - the fields already known.
   * @returns {Promise<object>} the resolved state.
   */
  async #resolveParts(hub, targets, found) {
    const parts = targets.map((target) => SpecResolver.#confine(hub, target));
    const rejected = parts.indexOf(null);

    if (rejected !== -1) {
      return SpecResolver.#invalid(found, `the part link "${targets[rejected]}" is not allowed`);
    }

    const unique = [...new Set(parts)];
    const kinds = [];

    for (const part of unique) {
      kinds.push(await this.#kind(part));
    }

    const unusable = kinds.findIndex((kind) => kind !== 'file' && kind !== 'missing');

    if (unusable !== -1) {
      return SpecResolver.#invalid(found, `the part "${unique[unusable]}" ${KIND_DETAILS[kinds[unusable]]}`);
    }

    await this.#assertReadable(unique.filter((part, index) => kinds[index] === 'file'));

    const missing = unique.filter((part, index) => kinds[index] === 'missing');

    if (missing.length > 0) {
      return this.#notReady(found, 'partial', missing);
    }

    return SpecResolver.#result({ ...found, state: 'ready', parts: unique });
  }

  /**
   * Build a `not_ready` result for absent paths. Fold footers are searched
   * only when the hub itself is `missing`: in `partial` the hub exists, so a
   * footer naming it belongs to an older fold of a reused topic path.
   * @param {object} found - the fields already known.
   * @param {('missing'|'partial')} reason - why the spec is not ready.
   * @param {string[]} missing - the absent paths.
   * @returns {Promise<object>} the result.
   */
  async #notReady(found, reason, missing) {
    const foldedInto = reason === 'missing' ? await this.foldFooter.find(this.repoPath, found.hub) : [];
    const evidence = await this.#evidence(found.hub, missing, foldedInto);

    return SpecResolver.#result({ ...found, state: 'not_ready', reason, missing_parts: missing, evidence });
  }

  /**
   * The git and fold-footer evidence for each absent path.
   * @param {string} hub - the repo-relative hub path.
   * @param {string[]} missing - the absent paths.
   * @param {Array<{file: string, issue: number}>} foldedInto - the footer
   *   matches to report for each path.
   * @returns {Promise<object>} the evidence, keyed by path.
   */
  async #evidence(hub, missing, foldedInto) {
    const cache = new Map();
    const evidence = {};

    for (const file of missing) {
      const history = await this.gitEvidence.for(file, { isHub: file === hub, cache });

      evidence[file] = { ...history, folded_into: foldedInto };
    }

    return evidence;
  }

  /**
   * `lstat` every segment of a repo-relative path, from the repo root down,
   * so that no symlink (to the file or to any folder above it) is followed.
   * @param {string} relative - the repo-relative path.
   * @returns {Promise<('file'|'missing'|'symlink'|'other')>} what the path is.
   */
  async #kind(relative) {
    let current = this.repoPath;
    let stats = null;

    for (const segment of relative.split('/')) {
      current = path.join(current, segment);

      try {
        stats = await lstat(current);
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
          return 'missing';
        }
        throw error;
      }

      if (stats.isSymbolicLink()) {
        return 'symlink';
      }
    }

    return stats.isFile() ? 'file' : 'other';
  }

  /**
   * Fail when an existing file cannot be opened for reading.
   * @param {string[]} files - the repo-relative paths.
   * @returns {Promise<void>} resolves when every file is readable.
   */
  async #assertReadable(files) {
    for (const file of files) {
      const handle = await open(path.join(this.repoPath, file), constants.O_RDONLY | constants.O_NOFOLLOW);

      await handle.close();
    }
  }

  /**
   * The link targets under the hub's `## Parts` heading, up to the next
   * H1 or H2. Fenced code blocks are ignored.
   * @param {string} content - the hub's content.
   * @returns {string[]} the raw link targets, in hub order.
   */
  static #partTargets(content) {
    const targets = [];
    let fence = null;
    let inParts = false;

    for (const line of content.split('\n').map((raw) => raw.replace(/\r$/, ''))) {
      const run = FENCE_PATTERN.exec(line)?.[1];

      if (fence) {
        fence = run && run.startsWith(fence) && line.trim() === run ? null : fence;
      } else if (run) {
        fence = run;
      } else if (SECTION_END_PATTERN.test(line)) {
        inParts = PARTS_HEADING_PATTERN.test(line);
      } else if (inParts) {
        targets.push(...[...line.matchAll(INLINE_LINK_PATTERN)].map((link) => link[1].trim()));
      }
    }

    return targets;
  }

  /**
   * Resolve a part link against the hub's directory and confine it to the
   * spec's own root.
   * @param {string} hub - the repo-relative hub path.
   * @param {string} target - the raw link target.
   * @returns {(string|null)} the repo-relative part path, or null when the
   *   link is not allowed.
   */
  static #confine(hub, target) {
    if (path.posix.basename(hub) !== DIRECTORY_HUB || !SpecResolver.#isBareMarkdownPath(target)) {
      return null;
    }

    const root = `${path.posix.dirname(hub)}/`;
    const part = path.posix.join(root, target);

    return part.startsWith(root) ? part : null;
  }

  /**
   * Whether a link target is a bare relative `.md` path: no scheme, no
   * leading `/`, no `..`, no `#fragment` and no `?query`.
   * @param {string} target - the raw link target.
   * @returns {boolean} true when it is.
   */
  static #isBareMarkdownPath(target) {
    return target.endsWith('.md')
      && !target.startsWith('/')
      && !target.startsWith('<')
      && !target.includes('..')
      && !target.includes('#')
      && !target.includes('?')
      && !SCHEME_PATTERN.test(target)
      && !UNSAFE_TARGET_PATTERN.test(target);
  }

  /**
   * The warnings a pointer's placement raises.
   * @param {{index: number, canonical: boolean}} match - the honoured pointer.
   * @param {Array<{index: number, sourceLine: string}>} extra - later pointer lines.
   * @returns {string[]} the warnings.
   */
  static #warnings(match, extra) {
    const warnings = [];

    if (!match.canonical) {
      warnings.push(`the spec hub pointer on line ${match.index + 1} is not at the canonical spot`);
    }

    return warnings.concat(extra.map(({ index, sourceLine }) => (
      `an extra spec hub pointer on line ${index + 1} is ignored: ${sourceLine.trimEnd()}`
    )));
  }

  /**
   * Build a `not_ready` / `invalid` result.
   * @param {object} found - the fields already known.
   * @param {string} invalidDetail - what is wrong.
   * @returns {object} the result.
   */
  static #invalid(found, invalidDetail) {
    return SpecResolver.#result({ ...found, state: 'not_ready', reason: 'invalid', invalidDetail });
  }

  /**
   * Build the stable output shape.
   * @param {object} fields - the fields that differ from the defaults.
   * @returns {object} the result.
   */
  static #result(fields) {
    return {
      state: 'none',
      hub: null,
      parts: [],
      missing_parts: [],
      reason: null,
      source_line: null,
      warnings: [],
      evidence: {},
      ...fields
    };
  }
}

export default SpecResolver;
