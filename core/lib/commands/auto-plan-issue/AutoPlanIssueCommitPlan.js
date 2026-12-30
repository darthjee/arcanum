import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import AgentEmail from '../../../../shared/lib/config/AgentEmail.js';
import ConfigChain from '../../../../shared/lib/config/ConfigChain.js';
import CoauthorTrailers from '../../utils/git/CoauthorTrailers.js';
import SpecHubPointer from '../../utils/spec-hub/SpecHubPointer.js';
import GitClient from '../../utils/git/GitClient.js';

const promisifiedExecFile = promisify(execFile);
const USAGE =
  'Usage: commit_plan.sh <repo_path> <plan_dir> <id> <model_name> <model_email> [--extra-path <path>]...';
const AGENT = 'architect';
const EXTRA_PATH_FLAG = '--extra-path';
const EXTRA_PATH_PREFIX = 'docs/agents/specs/';

/**
 * `execFile`-compatible helper that additionally supports an
 * `options.input` string, piped to the child process's stdin — needed
 * for `git commit -F -`, which the plain (`util.promisify`'d) `execFile`
 * can't feed (it has no `input` option; that's `execFileSync`-only).
 * Delegates straight to the promisified `execFile` whenever `input` is
 * absent, so every other call site is unaffected. Copied from
 * `AutoFixIssueCommitChange.js`, which isn't shared/exported elsewhere
 * yet (see `docs/agents/architecture/script-engine.md`'s "no
 * standalone, wholesale `_lib` migration" rule).
 * @param {string} file - the executable to run.
 * @param {string[]} [args] - the executable's arguments.
 * @param {object} [options] - `child_process.spawn` options, plus the
 *   optional `input` string.
 * @returns {Promise<{stdout: string, stderr: string}>} resolves on exit
 *   code 0; rejects with an `Error` carrying `code`/`stdout`/`stderr`
 *   otherwise, mirroring `promisify(execFile)`'s rejection shape.
 */
function defaultExecFileAsync(file, args = [], options = {}) {
  const { input, ...spawnOptions } = options;

  if (input === undefined) {
    return promisifiedExecFile(file, args, spawnOptions);
  }

  return new Promise((resolve, reject) => {
    const child = spawn(file, args, spawnOptions);
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });

    child.on('error', reject);

    child.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }

      const error = new Error(`Command failed: ${file} ${args.join(' ')}\n${stderr}`);
      error.code = code;
      error.stdout = stdout;
      error.stderr = stderr;
      reject(error);
    });

    child.stdin.write(input);
    child.stdin.end();
  });
}

/**
 * Native equivalent of `auto-plan-issue/scripts/commit_plan_shell.sh`:
 * stages and commits the implementation plan directory created by the
 * auto-plan-issue skill, always on behalf of the `"architect"` agent,
 * using a commit message built from the repo's commit message template
 * shape, then pushes the current branch. See
 * docs/agents/plans/449-migrate-auto-plan-issue-commit-plan-entrypoint-to-native-node-js/node.md's
 * "Shared contracts".
 */
class AutoPlanIssueCommitPlan {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {Function} [deps.execFileAsync] - promisified `execFile`
   *   (`options.input`-capable, see `defaultExecFileAsync`).
   * @param {ConfigChain} [deps.configChain] - 3-tier config reader,
   *   reused as-is (already the native counterpart of
   *   `config_chain_read`) rather than re-derived.
   * @param {AgentEmail} [deps.agentEmail] - the shared agent-email
   *   resolver (defaults to one built on `configChain`).
   * @param {CoauthorTrailers} [deps.coauthorTrailers] - the shared
   *   `Co-Authored-By` trailer builder (defaults to one built on
   *   `configChain`/`agentEmail`).
   * @param {GitClient} [deps.gitClient] - the shared git client (branch
   *   check and strict push; defaults to one bound to `repoContext` and
   *   driven by `execFileAsync`).
   */
  constructor(repoContext, {
    execFileAsync = defaultExecFileAsync,
    configChain = new ConfigChain(),
    agentEmail = new AgentEmail({ configChain }),
    coauthorTrailers = new CoauthorTrailers({ configChain, agentEmail }),
    gitClient = new GitClient({ context: repoContext, execFileAsync })
  } = {}) {
    this._repoContext = repoContext;
    this._execFileAsync = execFileAsync;
    this._configChain = configChain;
    this._agentEmail = agentEmail;
    this._coauthorTrailers = coauthorTrailers;
    this._gitClient = gitClient;
  }

  /**
   * Native implementation of the `auto-plan-issue-commit-plan` migrated
   * entrypoint — byte-identical stdout/exit-code counterpart to
   * `commit_plan_shell.sh`. Validates that all other arguments are
   * present (usage message on the first missing/empty one, propagated
   * uncaught so the caller exits 1), and that `planDir` exists on disk;
   * stages `planDir` itself (unlike `AutoFixIssueCommitChange`, whose
   * caller stages beforehand).
   * @param {string} planDir - the implementation plan directory to stage
   *   and commit.
   * @param {string} id - the issue's numeric id.
   * @param {string} modelName - the acting model's display name, used in
   *   the model's own `Co-Authored-By` trailer.
   * @param {string} modelEmail - the acting model's email, used in the
   *   model's own `Co-Authored-By` trailer and as the `"architect"`
   *   agent email fallback.
   * @param {...string} rest - optional, repeatable `--extra-path <path>`
   *   pairs (after the four positionals). Each path is repo-relative,
   *   must start with `docs/agents/specs/`, contain no `..` segment, not
   *   be absolute and exist in the working tree; all are validated
   *   before any git call, and staged together with `planDir`.
   * @returns {Promise<string>} `git commit`'s own stdout (its `[branch
   *   hash] subject` summary block) followed by `git push -u`'s own
   *   stdout — the shell counterpart never redirects either call's
   *   stdout, so the native side relays both verbatim, in order, for
   *   byte-identical parity.
   */
  async run(planDir, id, modelName, modelEmail, ...rest) {
    const repoPath = this._repoContext.repoPath;

    if (!repoPath || !planDir || !id || !modelName || !modelEmail) {
      throw new Error(USAGE);
    }

    const extraPaths = await this._parseExtraPaths(repoPath, rest);

    await this._gitClient.requireCurrentBranch();

    if (!(await this._isDirectory(planDir))) {
      throw new Error(`Error: directory not found: ${planDir}`);
    }

    await this._validateSpecDeclaration(repoPath, planDir);

    await this._execFileAsync('git', ['add', planDir, ...extraPaths], { cwd: repoPath });

    const message = await this._buildMessage(repoPath, id, modelName, modelEmail);

    const commitStdout = await this._commit(repoPath, message);
    const pushStdout = await this._gitClient.pushCurrentBranch();

    return commitStdout + pushStdout;
  }

  /**
   * Parse and validate the trailing `--extra-path <path>` pairs.
   * @param {string} repoPath - the target repo's local checkout path.
   * @param {string[]} rest - the arguments after the four positionals.
   * @returns {Promise<string[]>} the validated extra paths, in order.
   * @throws {Error} the usage message on an unknown argument or a flag
   *   without a value; or on a path that is absolute, has a `..` segment, lies outside
   *   `docs/agents/specs/` or does not exist.
   */
  async _parseExtraPaths(repoPath, rest) {
    const extraPaths = [];

    for (let index = 0; index < rest.length; index += 2) {
      if (rest[index] !== EXTRA_PATH_FLAG || !rest[index + 1]) {
        throw new Error(USAGE);
      }

      extraPaths.push(rest[index + 1]);
    }

    for (const extraPath of extraPaths) {
      await this._validateExtraPath(repoPath, extraPath);
    }

    return extraPaths;
  }

  /**
   * Validate every `Spec:` line of every top-level plan file, `plan.md`
   * first and then the rest sorted, before staging or committing.
   * @param {string} repoPath - the target repo's local checkout path.
   * @param {string} planDir - the implementation plan directory.
   * @returns {Promise<void>} resolves when every line is valid or none exists.
   * @throws {Error} on the first line that does not link a canonical
   *   repo-relative hub path under `docs/agents/specs/`.
   */
  async _validateSpecDeclaration(repoPath, planDir) {
    const absolutePlanDir = path.resolve(repoPath, planDir);
    let names;

    try {
      names = await readdir(absolutePlanDir);
    } catch {
      return;
    }

    const candidates = [];
    if (names.includes('plan.md')) candidates.push('plan.md');
    candidates.push(...names.filter((name) => name.endsWith('.md') && name !== 'plan.md').sort());

    for (const name of candidates) {
      let content;
      try {
        content = await readFile(path.join(absolutePlanDir, name), 'utf8');
      } catch {
        continue;
      }

      content.split(/\r?\n/)
        .filter((line) => /^Spec:\s/.test(line))
        .forEach((line) => this._validateSpecLine(planDir, name, line));
    }
  }

  /**
   * Validate one `Spec:` line.
   * @param {string} planDir - the implementation plan directory.
   * @param {string} name - the plan file holding the line.
   * @param {string} line - the line.
   * @returns {void}
   * @throws {Error} when the line is not a link to a canonical hub path.
   */
  _validateSpecLine(planDir, name, line) {
    const target = /^Spec:\s*\[[^\]]*\]\(([^()\s]+)\)\s*$/.exec(line)?.[1];

    if (target === undefined || !SpecHubPointer.isHubPath(target)) {
      throw new Error(`Error: invalid Spec: declaration in ${planDir}/${name}. Required repo-relative hub path: docs/agents/specs/<topic>.md or docs/agents/specs/<topic>/specs.md; offending declaration: ${target ?? line}`);
    }
  }

  /**
   * Validate one repeatable extra spec path.
   * @param {string} repoPath - the target repo's local checkout path.
   * @param {string} extraPath - one `--extra-path` value.
   * @returns {Promise<void>} resolves when valid.
   */
  async _validateExtraPath(repoPath, extraPath) {
    if (path.isAbsolute(extraPath) || extraPath.split('/').includes('..')) {
      throw new Error(`Error: invalid extra path: ${extraPath}`);
    }

    if (!extraPath.startsWith(EXTRA_PATH_PREFIX)) {
      throw new Error(`Error: extra path must be under ${EXTRA_PATH_PREFIX}: ${extraPath}`);
    }

    try {
      await stat(path.join(repoPath, extraPath));
    } catch {
      throw new Error(`Error: extra path not found: ${extraPath}`);
    }
  }

  /**
   * Build the commit message exactly as `commit_plan_shell.sh` does:
   * subject line, then — only when `CoauthorTrailers` yields any — a
   * blank line and the fixed `"architect"` agent's `Co-Authored-By`
   * trailer lines.
   * @param {string} repoPath - the target repo's local checkout path.
   * @param {string} id - the issue's numeric id.
   * @param {string} modelName - the acting model's display name.
   * @param {string} modelEmail - the acting model's email.
   * @returns {Promise<string>} the assembled commit message.
   */
  async _buildMessage(repoPath, id, modelName, modelEmail) {
    const trailers = await this._coauthorTrailers.lines(repoPath, AGENT, modelName, modelEmail);
    const lines = [`docs(plan): add implementation plan (issue #${id})`];

    if (trailers.length > 0) {
      lines.push('', ...trailers);
    }

    return lines.join('\n');
  }

  /**
   * @param {string} dirPath - the path to check.
   * @returns {Promise<boolean>} whether `dirPath` exists and is a
   *   directory.
   */
  async _isDirectory(dirPath) {
    try {
      const stats = await stat(dirPath);

      return stats.isDirectory();
    } catch {
      return false;
    }
  }

  /**
   * Commits whatever is already staged with `message`, mirroring
   * `commit_plan_shell.sh`'s inline `git commit -F -` pipeline — `git
   * commit`'s own stdout is left unredirected in the shell script, so
   * it's relayed here too.
   * @param {string} repoPath - the target repo's local checkout path.
   * @param {string} message - the assembled commit message.
   * @returns {Promise<string>} `git commit`'s own stdout.
   */
  async _commit(repoPath, message) {
    const { stdout } = await this._execFileAsync('git', ['commit', '-F', '-'], {
      cwd: repoPath,
      input: message
    });

    return stdout;
  }
}

export default AutoPlanIssueCommitPlan;
