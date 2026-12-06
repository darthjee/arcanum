import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import SpecFoldCheck from '../../../../lib/commands/shared/SpecFoldCheck.js';
import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import IssueClient from '../../../../lib/utils/github/IssueClient.js';
import SpecFoldFooter from '../../../../lib/utils/spec-hub/SpecFoldFooter.js';
import SpecFoldPreflight from '../../../../lib/utils/spec-hub/SpecFoldPreflight.js';
import SpecFoldVerify from '../../../../lib/utils/spec-hub/SpecFoldVerify.js';
import { createRepoContextMock } from '../../../support/factories/repoContextFactory.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createSpecRepo } from '../../../support/utils/specRepo.js';

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const USAGE = 'Usage: spec_fold_check.sh <repo_path> [--verify] <hub path> <fold issue>';
const HUB_TEXT = [
  '# Spec', '', '- **Status:** Implementing', '- **Origin:** #1', '- **Folded by:** #50', '',
  '## Goal', '', '## Parts', '', '- [a](a.md)', '', '## Fold map', '',
  '| Part / section | Destination |', '| --- | --- |', '| hub: Goal | `drop` |', '| `a.md` | `docs/agents/a.md` |', ''
].join('\n');

describe('SpecFoldCheck', () => {
  let repo;
  let command;

  beforeEach(async () => {
    repo = await createSpecRepo();
    command = new SpecFoldCheck({ repoPath: repo.repoPath }, {
      preflight: { check: async () => [] },
      verify: { check: async () => [] }
    });
  });

  afterEach(async () => {
    await repo.cleanup();
  });

  describe('usage errors', () => {
    const cases = {
      'no arguments': [],
      'only --verify': ['--verify'],
      'no fold issue': [HUB],
      'a bad hub path': ['docs/agents/specs/UPPER.md', '50'],
      'a hub outside the specs folder': ['README.md', '50'],
      'a non-numeric issue': [HUB, 'abc'],
      'an issue with a #': [HUB, '#50'],
      'an unknown flag': ['--force', HUB, '50'],
      'a flag after the arguments': [HUB, '50', '--verify'],
      'an extra argument': [HUB, '50', 'extra'],
      'a doubled --verify': ['--verify', '--verify', HUB, '50']
    };

    for (const [name, args] of Object.entries(cases)) {
      it(`throws the usage for ${name}, without STATUS=`, async () => {
        const error = await captureRejection(command.run(...args));

        expect(error).toEqual(jasmine.any(Error));
        expect(error).not.toEqual(jasmine.any(DispatchFailure));
        expect(error.message).toBe(USAGE);
      });
    }
  });

  describe('the preflight', () => {
    it('runs without --verify and prints a pass', async () => {
      const preflight = { check: jasmine.createSpy('check').and.resolveTo([]) };
      const verify = { check: jasmine.createSpy('verify') };

      command = new SpecFoldCheck({ repoPath: repo.repoPath }, { preflight, verify });

      expect(await command.run(HUB, '50')).toBe('STATUS=pass\n');
      expect(preflight.check).toHaveBeenCalledOnceWith(HUB, '50');
      expect(verify.check).not.toHaveBeenCalled();
    });

    it('throws a DispatchFailure carrying one FAIL line per failure', async () => {
      command = new SpecFoldCheck({ repoPath: repo.repoPath }, {
        preflight: {
          check: async () => [
            { check: 'status', detail: 'Status is Drafting;\r\nonly Ready or Implementing can be folded' },
            { check: 'fold-issue', detail: 'Folded by is missing' }
          ]
        }
      });

      const error = await captureRejection(command.run(HUB, '50'));

      expect(error).toEqual(jasmine.any(DispatchFailure));
      expect(error.exitCode).toBe(1);
      expect(error.stdout).toBe(
        'STATUS=fail\nFAIL=status: Status is Drafting;  only Ready or Implementing can be folded\nFAIL=fold-issue: Folded by is missing\n'
      );
    });

    it('lets an operational error through, without STATUS=', async () => {
      command = new SpecFoldCheck({ repoPath: repo.repoPath }, {
        preflight: { check: async () => { throw new Error('Error: could not list open issues in o/r'); } }
      });

      const error = await captureRejection(command.run(HUB, '50'));

      expect(error).not.toEqual(jasmine.any(DispatchFailure));
      expect(error.message).toBe('Error: could not list open issues in o/r');
    });
  });

  describe('--verify', () => {
    it('runs the verification and prints a pass', async () => {
      const verify = { check: jasmine.createSpy('verify').and.resolveTo([]) };
      const preflight = { check: jasmine.createSpy('check') };

      command = new SpecFoldCheck({ repoPath: repo.repoPath }, { preflight, verify });

      expect(await command.run('--verify', HUB, '50')).toBe('STATUS=pass\n');
      expect(verify.check).toHaveBeenCalledOnceWith(HUB, '50');
      expect(preflight.check).not.toHaveBeenCalled();
    });

    it('throws a DispatchFailure for a leftover', async () => {
      command = new SpecFoldCheck({ repoPath: repo.repoPath }, {
        verify: { check: async () => [{ check: 'footer', detail: `no footer for ${HUB} by #50` }] }
      });

      const error = await captureRejection(command.run('--verify', HUB, '50'));

      expect(error.stdout).toBe(`STATUS=fail\nFAIL=footer: no footer for ${HUB} by #50\n`);
      expect(error.exitCode).toBe(1);
    });
  });

  describe('read-only guarantee', () => {
    const git = promisify(execFile);
    let requests;
    let gitCalls;
    let realCommand;

    /**
     * @returns {SpecFoldCheck} a command wired to real checkers over recording seams.
     */
    const build = () => {
      const context = createRepoContextMock({
        origin: { resolveWithRef: async () => ({ domain: 'github.com', repo: 'o/r', repoRef: 'o/r' }) },
        githubToken: { get: async () => 'fake-token' }
      });
      const fetchFn = async (url, options = {}) => {
        requests.push({ url, method: options.method ?? 'GET' });

        return { ok: true, json: async () => [] };
      };
      const execFileAsync = async (file, args, options) => {
        gitCalls.push(args[2]);

        return git(file, args, options);
      };
      const issueClient = new IssueClient({ context, fetchFn });

      return new SpecFoldCheck({ repoPath: repo.repoPath }, {
        preflight: new SpecFoldPreflight({
          repoPath: repo.repoPath, repoConfig: { getSafeBranch: async () => 'main' }, issueClient, execFileAsync
        }),
        verify: new SpecFoldVerify({ repoPath: repo.repoPath })
      });
    };

    beforeEach(async () => {
      requests = [];
      gitCalls = [];
      await repo.write(HUB, HUB_TEXT);
      await repo.write(`${TOPIC}/a.md`, '# A\n');
      await repo.commit('add spec');
      realCommand = build();
    });

    it('only reads in the preflight: GET requests and git show / ls-tree', async () => {
      expect(await realCommand.run(HUB, '50')).toBe('STATUS=pass\n');

      expect(requests.length).toBeGreaterThan(0);
      expect(requests.every(({ method }) => method === 'GET')).toBeTrue();
      expect(new Set(gitCalls)).toEqual(new Set(['show', 'ls-tree']));
      expect((await repo.git('status', '--porcelain')).trim()).toBe('');
    });

    it('makes no request and no git call in --verify, and writes nothing', async () => {
      await repo.git('rm', '-r', '--quiet', TOPIC);
      await repo.write('docs/agents/a.md', `# A\n\n${SpecFoldFooter.line(HUB, 50)}\n`);
      const before = await repo.git('status', '--porcelain');

      expect(await realCommand.run('--verify', HUB, '50')).toBe('STATUS=pass\n');

      expect(requests).toEqual([]);
      expect(gitCalls).toEqual([]);
      expect(await repo.git('status', '--porcelain')).toBe(before);
    });
  });
});
