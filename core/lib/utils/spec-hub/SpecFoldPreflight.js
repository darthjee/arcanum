import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { TAG_TO_LABEL } from '../issue/Tags.js';
import SpecDialogueMenu from './SpecDialogueMenu.js';
import SpecFoldMap from './SpecFoldMap.js';
import SpecHubMetadata from './SpecHubMetadata.js';
import SpecHubPointer from './SpecHubPointer.js';
import SpecResolver from './SpecResolver.js';

/** The file name of a directory-layout hub. */
const DIRECTORY_HUB = 'specs.md';

/** The only `Status` a pipeline spec is folded from. */
const FOLDABLE_STATUS = 'Implementing';

/** Room for a large spec file or a long tree listing. */
const MAX_BUFFER = 64 * 1024 * 1024;

/** The git modes of a regular file. */
const REGULAR_MODES = new Set(['100644', '100755']);

/** The label that keeps an issue out of the open-pointer check, in lower case. */
const EPIC_LABEL = TAG_TO_LABEL.epic.toLowerCase();

/**
 * The refusal checks of `spec_fold_check`, as
 * `docs/agents/specs/spec-first-split-flow/fold.md` defines them. Read-only:
 * the spec is read from the base ref (`git show`), never from the working
 * tree, and nothing is written or mutated. Every check runs, so one run
 * reports every failure. Git is always called with an argument array.
 */
class SpecFoldPreflight {
  /**
   * @param {object} options - the options.
   * @param {string} options.repoPath - the repo root.
   * @param {{getSafeBranch: () => Promise<string>}} options.repoConfig -
   *   the repo's config, for the base ref.
   * @param {{listOpenIssues: () => Promise<Array<object>>}} options.issueClient -
   *   the issue client, for the open issues.
   * @param {Function} [options.execFileAsync] - promisified `execFile`.
   */
  constructor({ repoPath, repoConfig, issueClient, execFileAsync = promisify(execFile) }) {
    this.repoPath = repoPath;
    this.repoConfig = repoConfig;
    this.issueClient = issueClient;
    this.execFileAsync = execFileAsync;
  }

  /**
   * Run every check against the spec as the base ref has it.
   * @param {string} hubPath - the repo-relative hub path.
   * @param {string} foldIssue - the fold issue number, without `#`.
   * @returns {Promise<Array<{check: string, detail: string}>>} the
   *   failures, in check order; empty when the fold may proceed.
   * @throws {Error} when the hub path is not a hub shape, or the base ref
   *   or the hub cannot be read.
   */
  async check(hubPath, foldIssue) {
    SpecFoldPreflight.#assertHubPath(hubPath);

    const ref = await this.repoConfig.getSafeBranch();
    const hubText = await this.#show(ref, hubPath);
    const metadata = SpecHubMetadata.parse(hubText);
    const layout = await this.#layout(ref, hubPath, hubText);
    const failures = [
      await this.#openPointers(hubPath, foldIssue),
      SpecFoldPreflight.#completeMap(hubText, layout.parts, metadata.foldMap),
      layout.problems,
      SpecFoldPreflight.#destinations(metadata.foldMap),
      SpecFoldPreflight.#status(metadata.status),
      SpecFoldPreflight.#foldIssue(metadata.foldedBy, foldIssue)
    ];

    return failures.flat().filter(Boolean);
  }

  /**
   * @param {string} hubPath - the path argument.
   * @returns {void}
   * @throws {Error} when it is not a canonical hub path.
   */
  static #assertHubPath(hubPath) {
    const { match } = SpecHubPointer.parse(`**Spec hub:** [${hubPath}](${hubPath})`);

    if (!match?.valid || match.hub !== hubPath) {
      throw new Error(`not a spec hub path: ${SpecDialogueMenu.clean(hubPath)}`);
    }
  }

  /**
   * @param {string} check - the check name.
   * @param {string} detail - what is wrong; made single-line and safe.
   * @returns {{check: string, detail: string}} the failure.
   */
  static #fail(check, detail) {
    return { check, detail: SpecDialogueMenu.clean(detail) };
  }

  /**
   * @param {string} ref - the base ref.
   * @param {string} file - the repo-relative path.
   * @returns {Promise<string>} the file's text at the ref.
   * @throws {Error} when git cannot read it.
   */
  async #show(ref, file) {
    try {
      const { stdout } = await this.execFileAsync(
        'git', ['-C', this.repoPath, 'show', `${ref}:${file}`], { maxBuffer: MAX_BUFFER }
      );

      return String(stdout);
    } catch {
      throw new Error(`could not read ${file} on ${ref}`);
    }
  }

  /**
   * The files under a topic directory at the ref.
   * @param {string} ref - the base ref.
   * @param {string} directory - the repo-relative topic directory.
   * @returns {Promise<Array<{path: string, regular: boolean, kind: string}>>}
   *   every entry, with whether it is a regular file.
   * @throws {Error} when git cannot list it.
   */
  async #tree(ref, directory) {
    let stdout;

    try {
      ({ stdout } = await this.execFileAsync(
        'git', ['-C', this.repoPath, 'ls-tree', '-r', '-z', ref, '--', `${directory}/`], { maxBuffer: MAX_BUFFER }
      ));
    } catch {
      throw new Error(`could not list ${directory}/ on ${ref}`);
    }

    return String(stdout).split('\0').filter((entry) => entry !== '').map((entry) => {
      const [meta, file] = [entry.slice(0, entry.indexOf('\t')), entry.slice(entry.indexOf('\t') + 1)];
      const mode = meta.split(' ')[0];

      return { path: file, regular: REGULAR_MODES.has(mode), kind: mode === '120000' ? 'symlink' : 'not a regular file' };
    });
  }

  /**
   * The listed parts with their text, and the listed-files failure.
   * @param {string} ref - the base ref.
   * @param {string} hubPath - the repo-relative hub path.
   * @param {string} hubText - the hub's text.
   * @returns {Promise<{parts: Array<{name: string, text: (string|null)}>,
   *   problems: Array<{check: string, detail: string}>}>} the layout.
   */
  async #layout(ref, hubPath, hubText) {
    if (path.posix.basename(hubPath) !== DIRECTORY_HUB) {
      return { parts: [], problems: [] };
    }

    const topicDir = path.posix.dirname(hubPath);
    const tree = await this.#tree(ref, topicDir);
    const targets = [...new Set(SpecHubMetadata.partTargets(hubText))];
    const confined = new Map(targets.map((target) => [target, SpecResolver.confine(hubPath, target)]));
    const listed = new Set([hubPath, ...confined.values()]);
    const regular = new Set(tree.filter((entry) => entry.regular).map((entry) => entry.path));
    const parts = [];

    for (const target of targets) {
      const file = confined.get(target);

      parts.push({ name: target, text: file && regular.has(file) ? await this.#show(ref, file) : null });
    }

    return { parts, problems: SpecFoldPreflight.#listedFiles(tree, targets, confined, listed, regular) };
  }

  /**
   * @param {Array<object>} tree - the entries of the topic directory.
   * @param {string[]} targets - the listed part targets.
   * @param {Map<string, (string|null)>} confined - each target's path.
   * @param {Set<string>} listed - the hub and the listed part paths.
   * @param {Set<string>} regular - the regular files present.
   * @returns {Array<{check: string, detail: string}>} the failure, if any.
   */
  static #listedFiles(tree, targets, confined, listed, regular) {
    const found = [];

    for (const entry of tree) {
      if (!entry.regular) {
        found.push(`${entry.path} (${entry.kind})`);
      } else if (!listed.has(entry.path)) {
        found.push(entry.path);
      }
    }

    for (const target of targets) {
      const file = confined.get(target);

      if (file === null) {
        found.push(`not allowed: ${target}`);
      } else if (!regular.has(file) && !tree.some((entry) => entry.path === file)) {
        found.push(`missing: ${target}`);
      }
    }

    return found.length > 0 ? [SpecFoldPreflight.#fail('listed-files', found.join(', '))] : [];
  }

  /**
   * @param {string} hubPath - the repo-relative hub path.
   * @param {string} foldIssue - the fold issue number.
   * @returns {Promise<Array<{check: string, detail: string}>>} the
   *   open-pointers failure, if any.
   */
  async #openPointers(hubPath, foldIssue) {
    const issues = await this.issueClient.listOpenIssues();
    const holders = issues.filter((issue) => (
      String(issue.number) !== String(foldIssue)
      && !(issue.labels ?? []).some((label) => String(label?.name).toLowerCase() === EPIC_LABEL)
      && SpecHubPointer.parse(issue.body ?? '').match?.hub === hubPath
    ));

    if (holders.length === 0) {
      return [];
    }

    const detail = holders
      .map((issue) => `#${issue.number} ${SpecDialogueMenu.clean(issue.title ?? '')}`.trimEnd())
      .join(', ');

    return [SpecFoldPreflight.#fail('open-pointers', detail)];
  }

  /**
   * @param {string} hubText - the hub's text.
   * @param {Array<{name: string, text: (string|null)}>} parts - the parts.
   * @param {Array<object>} foldMap - the parsed fold map rows.
   * @returns {Array<{check: string, detail: string}>} the failure, if any.
   */
  static #completeMap(hubText, parts, foldMap) {
    const gaps = SpecFoldMap.gaps({ hubText, parts, foldMap });

    return gaps.length > 0 ? [SpecFoldPreflight.#fail('complete-map', gaps.join(', '))] : [];
  }

  /**
   * @param {Array<{destination: string}>} foldMap - the parsed fold map rows.
   * @returns {Array<{check: string, detail: string}>} the failure, if any.
   */
  static #destinations(foldMap) {
    const problems = [];

    for (const { destination } of foldMap) {
      for (const destinationPath of SpecFoldMap.destinationPaths(destination)) {
        const problem = SpecFoldMap.destinationProblem(destinationPath);
        const detail = `${destinationPath} (${problem})`;

        if (problem && !problems.includes(detail)) {
          problems.push(detail);
        }
      }
    }

    return problems.length > 0 ? [SpecFoldPreflight.#fail('destinations', problems.join(', '))] : [];
  }

  /**
   * @param {(string|null)} status - the hub's `Status`.
   * @returns {Array<{check: string, detail: string}>} the failure, if any.
   */
  static #status(status) {
    if (status === FOLDABLE_STATUS) {
      return [];
    }

    return [SpecFoldPreflight.#fail(
      'status', `Status is ${status || 'missing'}; only ${FOLDABLE_STATUS} can be folded`
    )];
  }

  /**
   * @param {(string|null)} foldedBy - the hub's `Folded by`.
   * @param {string} foldIssue - the fold issue number.
   * @returns {Array<{check: string, detail: string}>} the failure, if any.
   */
  static #foldIssue(foldedBy, foldIssue) {
    if (!foldedBy) {
      return [SpecFoldPreflight.#fail('fold-issue', 'Folded by is missing')];
    }

    if (SpecHubMetadata.foldIssueNumber(foldedBy) === String(foldIssue)) {
      return [];
    }

    return [SpecFoldPreflight.#fail('fold-issue', `Folded by names ${foldedBy}, not #${foldIssue}`)];
  }
}

export default SpecFoldPreflight;
