import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  commitParitySetup, lastCommitLogs, MODEL_NAME, normalizeCommitHash
} from '../factories/commitParitySetup.js';
import { detachHead, expectDetachedHeadRefusal, snapshotRepoState } from '../utils/detachedHead.js';
import { expectParity } from '../utils/runCommand.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

// Cases asserted identically by the three commit parity spec
// directories. Every function here defines a whole `describe` block
// whose name starts with the caller's `title`, so the full spec names
// are those of the calling command.

/**
 * Write the repo-local config of a fixture repo.
 * @param {string} repoPath - the fixture repo's local checkout path.
 * @param {string} content - the config file content.
 * @returns {Promise<void>} resolves once written.
 */
async function writeRepoConfig(repoPath, content) {
  const dir = path.join(repoPath, '.claude', 'configuration');

  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'arcanum-repo-config.json'), content);
}

/**
 * The `model_coauthor_omitted=true` parity table.
 * @param {object} options - the command under test.
 * @param {string} options.title - the top-level suite title.
 * @param {string} options.shellScript - the `*_shell.sh` script path.
 * @param {string} options.command - the `core/bin/arcanum` command name.
 * @param {Function} options.seed - `(repoPath) => Promise<*>`.
 * @param {Function} options.args - `(seeded) => string[]`, the
 *   arguments after `<repo_path>`.
 * @param {string} options.agentName - the agent the trailer names.
 * @returns {void}
 */
export function itOmitsModelCoauthorIdentically({ title, shellScript, command, seed, args, agentName }) {
  const agentEmail = `${agentName}@example.com`;

  describe(`${title} model_coauthor_omitted=true (via repo-local config)`, () => {
    const { runBoth, withRepoPair } = commitParitySetup({ shellScript, command });

    [
      {
        title: 'omits the model Co-Authored-By trailer, keeping a configured agent trailer, identically on both sides',
        gitConfig: { agents: { [agentName]: agentEmail } },
        expectAgentTrailer: true
      },
      {
        title: 'omits every Co-Authored-By trailer when the agent email falls back to the model email',
        gitConfig: {},
        expectAgentTrailer: false
      }
    ].forEach(({ title: caseTitle, gitConfig, expectAgentTrailer }) => {
      it(caseTitle, async () => {
        await withRepoPair(seed, async ({ shellRepo, nativeRepo, shellSeed, nativeSeed }) => {
          const repoConfig = JSON.stringify({ git: { omit_model_coauthor: true, ...gitConfig } });

          await Promise.all([
            writeRepoConfig(shellRepo.repoPath, repoConfig),
            writeRepoConfig(nativeRepo.repoPath, repoConfig)
          ]);

          const { shell, native } = await runBoth(
            shellRepo.repoPath, nativeRepo.repoPath, args(shellSeed), args(nativeSeed)
          );

          expect(normalizeCommitHash(native.stdout)).toEqual(normalizeCommitHash(shell.stdout));
          expect(native.code).toEqual(shell.code);
          expect(shell.code).toEqual(0);

          const [shellLog, nativeLog] = await lastCommitLogs(shellRepo, nativeRepo);

          expect(nativeLog).toEqual(shellLog);
          expect(shellLog).not.toContain(`Co-Authored-By: ${MODEL_NAME}`);
          if (expectAgentTrailer) {
            expect(shellLog).toContain(`Co-Authored-By: ${agentName} agent <${agentEmail}>`);
          } else {
            expect(shellLog).not.toContain('Co-Authored-By:');
          }
        });
      });
    });
  });
}

/**
 * The detached HEAD refusal (issue #947).
 * @param {object} options - the command under test.
 * @param {string} options.title - the top-level suite title.
 * @param {string} options.shellScript - the `*_shell.sh` script path.
 * @param {string} options.command - the `core/bin/arcanum` command name.
 * @param {Function} options.seed - `(repoPath) => Promise<*>`.
 * @param {Function} options.args - `(seeded) => string[]`, the
 *   arguments after `<repo_path>`.
 * @param {string} [options.indexName] - how the spec name calls the index.
 * @param {Function} [options.extraCases] - `(setup) => void`, defining
 *   further examples in the same suite.
 * @returns {void}
 */
export function itRefusesDetachedHeadIdentically({
  title, shellScript, command, seed, args, indexName = 'the index', extraCases
}) {
  describe(`${title} on a detached HEAD (refusal, issue #947)`, () => {
    const setup = commitParitySetup({ shellScript, command });
    const { runBoth, withRepoPair } = setup;

    it(`refuses identically on both sides, leaving HEAD, ${indexName}, the working tree and the remote untouched`, async () => {
      await withRepoPair(seed, async ({ shellRepo, nativeRepo, shellSeed, nativeSeed }) => {
        await Promise.all([detachHead(shellRepo.repoPath), detachHead(nativeRepo.repoPath)]);
        const [shellBefore, nativeBefore] = await Promise.all([
          snapshotRepoState(shellRepo), snapshotRepoState(nativeRepo)
        ]);

        const { shell, native } = await runBoth(
          shellRepo.repoPath, nativeRepo.repoPath, args(shellSeed), args(nativeSeed)
        );

        expectDetachedHeadRefusal({ shell, native });
        expect(await snapshotRepoState(shellRepo)).toEqual(shellBefore);
        expect(await snapshotRepoState(nativeRepo)).toEqual(nativeBefore);
      });
    });

    extraCases?.(setup);
  });
}

/**
 * The missing required argument hard failure.
 * @param {object} options - the command under test.
 * @param {string} options.title - the top-level suite title.
 * @param {string} options.shellScript - the `*_shell.sh` script path.
 * @param {string} options.command - the `core/bin/arcanum` command name.
 * @param {string[]} options.args - the arguments after `<repo_path>`.
 * @param {string} options.tempPrefix - the temp dir prefix.
 * @returns {void}
 */
export function itFailsOnMissingArgumentIdentically({ title, shellScript, command, args, tempPrefix }) {
  describe(`${title} a missing required argument (hard failure)`, () => {
    const { runBoth } = commitParitySetup({ shellScript, command });

    it('matches shell exit code, with no stdout on either side', async () => {
      const cwd = await createTempDir(tempPrefix);

      try {
        const { shell, native } = await runBoth(cwd, cwd, args);

        expectParity(shell, native);
        expect(shell.code).not.toEqual(0);
        expect(shell.stdout).toEqual('');
      } finally {
        await removeTempDir(cwd);
      }
    });
  });
}

