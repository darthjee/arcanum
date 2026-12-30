import { readFile } from 'node:fs/promises';
import path from 'node:path';
import BlockerReport from '../../utils/issue/BlockerReport.js';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import SpecDialogueMenu from '../../utils/spec-hub/SpecDialogueMenu.js';
import SpecHubMetadata from '../../utils/spec-hub/SpecHubMetadata.js';
import SpecHubPointer from '../../utils/spec-hub/SpecHubPointer.js';
import SpecResolver from '../../utils/spec-hub/SpecResolver.js';
import SpecTypeLabels from '../../utils/spec-hub/SpecTypeLabels.js';
import SplitManifest, { POINTER_COPY, SPEC_DRIVEN, isSpecDriven, isSpecFlow } from './SplitManifest.js';
import IssueClientFactory from '../../utils/github/IssueClientFactory.js';

const USAGE = 'Usage: spec_split_mode.sh <repo_path> <id> detect | gate | set <normal|normal_pointer> | hint';
const ID_PATTERN = /^[0-9]+$/;
const EXIT_FAILED = 1;
const EXIT_USAGE = 2;
const BREAKDOWN_HEADING = 'Implementation breakdown';
const FRAME_LINE_PATTERN = /^\s*HINT_(?:BEGIN|END)\s*$/;

/** Raised for a usage error or a refused request, so `run` reports it as exit `2`. */
class Refused extends Error {}

/**
 * Native-only `arcanum-split-issue-spec-split-mode` entrypoint
 * (`arcanum-split-issue/scripts/spec_split_mode.sh`): the deterministic
 * half of the spec-driven split's mode handling
 * (`docs/agents/architecture/spec-pipeline.md#split-reentrancy`,
 * "Mode trigger", "Readiness gate" and "Inputs").
 *
 * - `detect` picks `normal`, `normal_pointer`, `spec_driven` or `anomaly`
 *   from the live issue and records the mode in the split manifest.
 * - `gate` runs the resolver and the hub's `Status` check.
 * - `set` records the fallback mode chosen in the dialogue.
 * - `hint` prints the parent's `Implementation breakdown` section as data.
 *
 * Every read of the spec goes through `SpecResolver`'s `hub`; nothing in an
 * issue body reaches a command line or is interpreted.
 */
class ArcanumSplitIssueSpecSplitMode {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath` and the origin).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue
   *   client provider.
   * @param {(repoPath: string) => SpecResolver} [deps.resolverFactory] -
   *   builds the resolver for a repo.
   * @param {(file: string) => Promise<string>} [deps.readFileFn] - reads a
   *   UTF-8 file.
   */
  constructor(repoContext, {
    issueClientFactory = new IssueClientFactory(),
    resolverFactory = (repoPath) => new SpecResolver({ repoPath }),
    readFileFn = (file) => readFile(file, 'utf8')
  } = {}) {
    this._repoContext = repoContext;
    this._issueClientFactory = issueClientFactory;
    this._resolverFactory = resolverFactory;
    this._readFile = readFileFn;
  }

  /**
   * @param {string} issueId - the issue's numeric id.
   * @param {string} [subcommand] - `detect`, `gate`, `set` or `hint`.
   * @param {...string} args - the subcommand's arguments.
   * @returns {Promise<string>} the `KEY=value` lines (exit `0`).
   * @throws {DispatchFailure} `ERROR=` with exit `2` for a usage error or
   *   a refused request, `STATUS=failed` and `ERROR=` with exit `1` for
   *   any other failure.
   */
  async run(issueId, subcommand, ...args) {
    try {
      return await this._dispatch(issueId, subcommand, args);
    } catch (error) {
      if (error instanceof DispatchFailure) {
        throw error;
      }

      const message = SpecDialogueMenu.clean(error.message);

      if (error instanceof Refused) {
        throw new DispatchFailure(`ERROR=${message}\n`, EXIT_USAGE);
      }

      throw new DispatchFailure(`STATUS=failed\nERROR=${message}\n`, EXIT_FAILED);
    }
  }

  /**
   * @param {string} issueId - the issue's numeric id.
   * @param {string} subcommand - the subcommand.
   * @param {string[]} args - its arguments.
   * @returns {Promise<string>} the stdout lines.
   */
  async _dispatch(issueId, subcommand, args) {
    if (!this._repoContext.repoPath || !ID_PATTERN.test(issueId ?? '')) {
      throw new Refused(`<repo_path> and a numeric <id> are required\n${USAGE}`);
    }

    const handlers = {
      detect: () => this._detect(issueId, args),
      gate: () => this._gate(issueId, args),
      set: () => this._set(issueId, args),
      hint: () => this._hint(issueId, args)
    };

    if (!Object.hasOwn(handlers, subcommand ?? '')) {
      throw new Refused(`unknown subcommand '${subcommand ?? ''}'\n${USAGE}`);
    }

    return handlers[subcommand]();
  }

  /**
   * @param {string} issueId - the issue's numeric id.
   * @returns {Promise<{body: string, labels: string[]}>} the live issue's
   *   body and label names.
   */
  async _issue(issueId) {
    const issue = await this._client().getIssue(issueId);

    return {
      body: typeof issue?.body === 'string' ? issue.body : '',
      labels: (issue?.labels ?? []).map((label) => (typeof label === 'string' ? label : label?.name))
    };
  }

  /**
   * @returns {import('../../utils/github/IssueClient.js').default} the issue client.
   */
  _client() {
    return this._issueClientFactory.issueClient(this._repoContext.repoPath);
  }

  /**
   * `detect`: classifies the issue and records the mode.
   * @param {string} issueId - the issue's numeric id.
   * @param {string[]} args - none expected.
   * @returns {Promise<string>} `MODE=`, `HUB=` and, on an override, `OVERRIDE=`.
   */
  async _detect(issueId, args) {
    this._noArgs('detect', args);

    const { body, labels } = await this._issue(issueId);
    const { match } = SpecHubPointer.parse(body);
    const split = SpecTypeLabels.typesOf(labels).includes('implementation_split');
    const hub = match?.valid ? match.hub : null;
    const mode = this._modeOf(split, Boolean(match));
    const lines = [`MODE=${mode}`, `HUB=${hub ?? ''}`];

    if (mode === 'normal_pointer' || mode === SPEC_DRIVEN) {
      const manifest = new SplitManifest(this._repoContext.repoPath, issueId);
      const recorded = await manifest.read();

      if (recorded && isSpecFlow(recorded.flow)) {
        lines.push(`OVERRIDE=${recorded.flow}`);
      }

      await manifest.setMode(mode === SPEC_DRIVEN ? SPEC_DRIVEN : POINTER_COPY, hub);
    }

    return `${lines.join('\n')}\n`;
  }

  /**
   * @param {boolean} split - whether the issue has the implementation-split label.
   * @param {boolean} pointer - whether the body has a pointer line, valid or not.
   * @returns {string} the mode.
   */
  _modeOf(split, pointer) {
    if (split) {
      return pointer ? SPEC_DRIVEN : 'anomaly';
    }

    return pointer ? 'normal_pointer' : 'normal';
  }

  /**
   * `gate`: the readiness gate of a spec-driven split.
   * @param {string} issueId - the issue's numeric id.
   * @param {string[]} args - none expected.
   * @returns {Promise<string>} the `STATE=` (and related) lines.
   * @throws {Refused} when the manifest does not record the spec-driven mode.
   */
  async _gate(issueId, args) {
    this._noArgs('gate', args);

    const recorded = await new SplitManifest(this._repoContext.repoPath, issueId).read();

    if (!isSpecDriven(recorded)) {
      throw new Refused('gate needs a spec-driven split: run detect first');
    }

    const { body } = await this._issue(issueId);
    const result = await this._resolverFactory(this._repoContext.repoPath).resolve(body);

    if (result.state !== 'ready') {
      return `STATE=not_ready\nREASON=${SpecDialogueMenu.clean(result.reason ?? 'none')}\n`;
    }

    const text = await this._readFile(path.join(this._repoContext.repoPath, result.hub));
    const status = SpecHubMetadata.parse(text).status ?? '';
    const ready = status === 'Ready';
    const lines = ['STATE=ready', `HUB_STATUS=${SpecDialogueMenu.clean(status)}`, `READY=${ready ? 'yes' : 'no'}`];

    if (!ready) {
      (await this._openEnhancements(issueId)).forEach((number) => lines.push(`OPEN_ENHANCEMENT=${number}`));
    }

    return `${lines.join('\n')}\n`;
  }

  /**
   * @param {string} issueId - the issue's numeric id.
   * @returns {Promise<number[]>} the numbers of the open, same-repo,
   *   enhancement-labelled issues that block `issueId`.
   */
  async _openEnhancements(issueId) {
    const blockers = await this._client().getBlockedBy(issueId);
    const { repo } = await this._repoContext.resolveWithRef();
    const listed = Array.isArray(blockers) ? blockers : [];
    const report = BlockerReport.fromApi(listed, repo);

    return listed
      .filter((item, index) => report[index].state === 'open' && !report[index].crossRepo)
      .filter((item) => SpecTypeLabels.typesOf(
        (item.labels ?? []).map((label) => (typeof label === 'string' ? label : label?.name))
      ).includes('enhancement'))
      .map((item) => item.number)
      .filter((number) => Number.isInteger(number));
  }

  /**
   * `set <mode>`: records the fallback mode chosen in the dialogue.
   * @param {string} issueId - the issue's numeric id.
   * @param {string[]} args - `[normal|normal_pointer]`.
   * @returns {Promise<string>} the `MODE=` line.
   * @throws {Refused} for a bad mode, or `normal_pointer` without a valid pointer.
   */
  async _set(issueId, args) {
    const [mode] = args;

    if (args.length !== 1 || !['normal', 'normal_pointer'].includes(mode)) {
      throw new Refused(`set takes exactly one mode, normal or normal_pointer\n${USAGE}`);
    }

    const manifest = new SplitManifest(this._repoContext.repoPath, issueId);

    if (mode === 'normal') {
      await manifest.delete();

      return 'MODE=normal\n';
    }

    const { match } = SpecHubPointer.parse((await this._issue(issueId)).body);

    if (!match?.valid) {
      throw new Refused('normal_pointer needs a valid spec hub pointer on the issue');
    }

    await manifest.setMode(POINTER_COPY, match.hub);

    return 'MODE=normal_pointer\n';
  }

  /**
   * `hint`: the parent's `Implementation breakdown` section, as data.
   * @param {string} issueId - the issue's numeric id.
   * @param {string[]} args - none expected.
   * @returns {Promise<string>} `HINT=none`, or `HINT_PARENT=`, `HINT_BEGIN`,
   *   the cleaned body and `HINT_END`.
   */
  async _hint(issueId, args) {
    this._noArgs('hint', args);

    const parent = await this._client().getParent(issueId);
    const section = typeof parent?.body === 'string' ? SpecHubMetadata.sectionBody(parent.body, BREAKDOWN_HEADING) : null;

    if (!Number.isInteger(parent?.number) || !section) {
      return 'HINT=none\n';
    }

    const lines = SpecDialogueMenu.cleanBlock(section)
      .split('\n')
      .map((line) => (FRAME_LINE_PATTERN.test(line) ? `| ${line}` : line));

    return `HINT_PARENT=${parent.number}\nHINT_BEGIN\n${lines.join('\n')}\nHINT_END\n`;
  }

  /**
   * @param {string} name - the subcommand.
   * @param {string[]} args - its arguments.
   * @returns {void}
   * @throws {Refused} when there are any.
   */
  _noArgs(name, args) {
    if (args.length !== 0) {
      throw new Refused(`${name} takes no arguments\n${USAGE}`);
    }
  }
}

export default ArcanumSplitIssueSpecSplitMode;
