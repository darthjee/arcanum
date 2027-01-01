import AdapterManifestValidator from '../../utils/adapter/AdapterManifestValidator.js';
import CapabilityResolver from '../../utils/adapter/CapabilityResolver.js';
import ProofRecords from '../../utils/adapter/ProofRecords.js';
import SkillDeclaration, { ALTERNATIVE_NAME } from '../../utils/adapter/SkillDeclaration.js';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import { INSTALL_ROOT } from '../../utils/file/InstallRoot.js';

const USAGE = 'Usage: capability-check <repo_path> <skill_name> <name>...';

const DEFAULT_HARNESS = 'claude-code';

const BLOCKED_EXIT_CODE = 3;

/**
 * Native-only `capability-check` entrypoint: reports whether the current
 * harness (`ARCANUM_HARNESS`) provides each name a skill step needs, as
 * `KEY=value` lines. Everything is read from the arcanum install root,
 * never from the target repository.
 */
class CapabilityCheck {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (unused: nothing is read from the repo).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {string} [deps.rootDir] - the arcanum install root.
   * @param {object} [deps.env] - the environment.
   */
  constructor(repoContext, { rootDir = INSTALL_ROOT, env = process.env } = {}) {
    this._repoContext = repoContext;
    this._env = env;
    this._declarations = new SkillDeclaration({ rootDir });
    this._manifests = new AdapterManifestValidator({ rootDir });
    this._proofs = new ProofRecords({ rootDir });
  }

  /**
   * @param {string} skill - the skill folder name.
   * @param {...string} names - `requires` entries or `alternatives` keys.
   * @returns {Promise<string>} the command's stdout when every name is
   *   available.
   * @throws {DispatchFailure} with the stdout and exit code 3 when any name
   *   is blocked.
   * @throws {Error} on bad arguments, an unknown skill or harness, or a bad
   *   manifest, proof file or declaration.
   */
  async run(skill, ...names) {
    if (!skill || names.length === 0 || !names.every((name) => ALTERNATIVE_NAME.test(name))) {
      throw new Error(USAGE);
    }

    const harness = this._env.ARCANUM_HARNESS || DEFAULT_HARNESS;
    const declaration = await this._declarations.load(skill);
    const manifest = await this._manifests.load(harness);
    const proofs = await this._proofs.load(harness);
    const resolver = new CapabilityResolver({ skill, harness, declaration, manifest, proofs });
    const results = names.map((name) => resolver.resolve(name));
    const stdout = [
      `SKILL=${skill}`,
      `HARNESS=${harness}`,
      ...results.flatMap((result) => CapabilityCheck.#lines(result))
    ].map((line) => `${line}\n`).join('');

    if (results.some((result) => !result.available)) {
      throw new DispatchFailure(stdout, BLOCKED_EXIT_CODE);
    }

    return stdout;
  }

  static #lines({ name, available, capability, failures }) {
    if (available) {
      return [`NAME=${name}`, 'STATUS=available', `CAPABILITY=${capability}`];
    }

    return [
      `NAME=${name}`,
      'STATUS=blocked',
      ...failures.flatMap((failure) => [
        `CAPABILITY=${failure.capability}`,
        `REASON=${failure.reason}`,
        `MECHANISM=${failure.mechanism}`,
        `DIAGNOSTIC=${failure.diagnostic}`
      ])
    ];
  }
}

export default CapabilityCheck;
