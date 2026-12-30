import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import SpecResolve from '../../../../lib/commands/shared/SpecResolve.js';
import IssueClientFactory from '../../../../lib/utils/github/IssueClientFactory.js';
import SpecFoldFooter from '../../../../lib/utils/spec-hub/SpecFoldFooter.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createSpecRepo } from '../../../support/utils/specRepo.js';

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const PART_A = `${TOPIC}/a.md`;
const PART_B = `${TOPIC}/b.md`;
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const CLAIM = `the issue declares a spec at \`${HUB}\` and`;
const HUB_CONTENT = '# Spec\n\n## Parts\n\n- [a](a.md)\n- [b](b.md)\n';

/**
 * Join output lines, each newline-terminated.
 * @param {...string} lines - the lines.
 * @returns {string} the output.
 */
const output = (...lines) => lines.map((line) => `${line}\n`).join('');

describe('SpecResolve', () => {
  let repo;
  let body;
  let getIssue;
  let issueClient;
  let command;

  /**
   * The expected `not_ready` / `missing` output for the hub.
   * @param {string} verdict - the wording after the claim.
   * @returns {string} the output.
   */
  const missing = (verdict) => output(
    'STATE=not_ready', `HUB=${HUB}`, 'REASON=missing', `SOURCE_LINE=${POINTER}`,
    `MISSING_PART=${HUB}`, `MESSAGE=${CLAIM} ${verdict}`
  );

  const addSpec = async () => {
    await repo.write(HUB, HUB_CONTENT);
    await repo.write(PART_A);
    await repo.write(PART_B);

    return repo.commit('add spec');
  };

  beforeEach(async () => {
    repo = await createSpecRepo();
    body = POINTER;
    getIssue = jasmine.createSpy('getIssue').and.callFake(async () => ({ body }));

    const issueClientFactory = new IssueClientFactory();

    issueClient = spyOn(issueClientFactory, 'issueClient').and.returnValue({ getIssue });
    command = new SpecResolve({ repoPath: repo.repoPath }, { issueClientFactory });
  });

  afterEach(async () => {
    await repo.cleanup();
  });

  describe('#run', () => {
    it('fetches the live body of the issue from the target repo', async () => {
      await command.run('961');

      expect(issueClient).toHaveBeenCalledWith(repo.repoPath);
      expect(getIssue).toHaveBeenCalledWith('961');
    });

    it('prints none for a body without a pointer', async () => {
      body = '## Context\n';

      expect(await command.run('1')).toEqual(output('STATE=none'));
    });

    it('prints none for an empty (null) body', async () => {
      body = null;

      expect(await command.run('1')).toEqual(output('STATE=none'));
    });

    it('prints the hub and parts when ready, then the warnings', async () => {
      await addSpec();
      body = `${POINTER}\n\n${POINTER}`;

      expect(await command.run('1')).toEqual(output(
        'STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`,
        `WARNING=an extra spec hub pointer on line 3 is ignored: ${POINTER}`
      ));
    });

    it('prints the not-generated verdict for a spec that never existed', async () => {
      expect(await command.run('1'))
        .toEqual(missing('it does not exist; spec generation has not run yet'));
    });

    it('prints the deletion commit', async () => {
      await addSpec();
      await repo.git('rm', '--quiet', '-r', TOPIC);
      const sha = await repo.commit('remove');

      expect(await command.run('1')).toEqual(missing(`it was deleted in \`${sha.slice(0, 7)}\``));
    });

    it('prints the new hub path of a renamed spec', async () => {
      await addSpec();
      await repo.git('mv', TOPIC, 'docs/agents/specs/new-topic');
      await repo.commit('rename');

      expect(await command.run('1'))
        .toEqual(missing('it was renamed to `docs/agents/specs/new-topic/specs.md`'));
    });

    it('appends every fold destination, each file once', async () => {
      await addSpec();
      await repo.git('rm', '--quiet', '-r', TOPIC);
      await repo.write('docs/agents/a.md', `${SpecFoldFooter.line(HUB, 1)}\n${SpecFoldFooter.line(HUB, 2)}\n`);
      await repo.write('docs/agents/b.md', `${SpecFoldFooter.line(HUB, 2)}\n`);
      const sha = await repo.commit('fold');

      expect(await command.run('1')).toEqual(missing(
        `it was deleted in \`${sha.slice(0, 7)}\`; content folded into \`docs/agents/a.md\`, \`docs/agents/b.md\``
      ));
    });

    it('prints that the history is unavailable outside a git work tree', async () => {
      await repo.git('config', 'core.bare', 'true');

      expect(await command.run('1'))
        .toEqual(missing('it does not exist; its history is unavailable'));
    });

    it('prints every missing part and one verdict line when partial', async () => {
      await repo.write(HUB, HUB_CONTENT);

      const claim = (part) => `the issue declares a spec at \`${part}\` and it does not exist; spec generation has not run yet`;

      expect(await command.run('1')).toEqual(output(
        'STATE=not_ready', `HUB=${HUB}`, 'REASON=partial', `SOURCE_LINE=${POINTER}`,
        `MISSING_PART=${PART_A}`, `MISSING_PART=${PART_B}`,
        `MESSAGE=${claim(PART_A)} | ${claim(PART_B)}`
      ));
    });

    it('prints an invalid pointer without a hub', async () => {
      body = `**Spec hub:** [${HUB}](other.md)`;

      expect(await command.run('1')).toEqual(output(
        'STATE=not_ready', 'REASON=invalid', `SOURCE_LINE=${body}`,
        `MESSAGE=${CLAIM} it is invalid: the link text and target differ`
      ));
    });

    it('names the whole value of a pointer that is not a link', async () => {
      body = '**Spec hub:** somewhere\rSTATE=ready';

      expect(await command.run('1')).toEqual(output(
        'STATE=not_ready', 'REASON=invalid', 'SOURCE_LINE=**Spec hub:** somewhere STATE=ready',
        'MESSAGE=the issue declares a spec at `somewhere STATE=ready` and it is invalid: the pointer is not a single Markdown link'
      ));
    });

    const invalidSpecs = {
      'a hub that is a directory': {
        setup: () => mkdir(path.join(repo.repoPath, HUB), { recursive: true }),
        detail: 'the hub is not a regular file'
      },
      'a disallowed part link': {
        setup: () => repo.write(HUB, '## Parts\n\n- [x](../x.md)\n'),
        detail: 'the part link "../x.md" is not allowed'
      },
      'a part that is a directory': {
        setup: async () => {
          await repo.write(HUB, HUB_CONTENT);
          await mkdir(path.join(repo.repoPath, PART_A));
        },
        detail: `the part "${PART_A}" is not a regular file`
      }
    };

    Object.entries(invalidSpecs).forEach(([name, { setup, detail }]) => {
      it(`prints the hub of ${name}`, async () => {
        await setup();

        expect(await command.run('1')).toEqual(output(
          'STATE=not_ready', `HUB=${HUB}`, 'REASON=invalid', `SOURCE_LINE=${POINTER}`,
          `MESSAGE=${CLAIM} it is invalid: ${detail}`
        ));
      });
    });

    describe('with --json', () => {
      const json = async () => {
        const stdout = await command.run('1', '--json');

        expect(stdout.endsWith('}\n')).toBeTrue();

        return JSON.parse(stdout);
      };

      const shape = (fields) => ({
        state: 'not_ready',
        hub: HUB,
        parts: [],
        missing_parts: [],
        reason: null,
        source_line: POINTER,
        warnings: [],
        evidence: {},
        ...fields
      });

      it('prints none', async () => {
        body = '';

        expect(await json()).toEqual(shape({ state: 'none', hub: null, source_line: null }));
      });

      it('prints ready', async () => {
        await addSpec();

        expect(await json()).toEqual(shape({ state: 'ready', parts: [PART_A, PART_B] }));
      });

      it('prints missing with its evidence', async () => {
        expect(await json()).toEqual(shape({
          reason: 'missing',
          missing_parts: [HUB],
          evidence: { [HUB]: { history: 'none', commit: null, renamed_to: null, folded_into: [] } }
        }));
      });

      it('prints partial with evidence per part', async () => {
        await repo.write(HUB, HUB_CONTENT);
        const result = await json();

        expect(result.reason).toEqual('partial');
        expect(Object.keys(result.evidence)).toEqual([PART_A, PART_B]);
      });

      it('prints invalid in the stable shape', async () => {
        await mkdir(path.join(repo.repoPath, HUB), { recursive: true });

        expect(await json()).toEqual(shape({ reason: 'invalid' }));
      });
    });

    it('propagates a failed fetch', async () => {
      getIssue.and.rejectWith(new Error('Error: could not fetch issue #1 from o/r'));

      expect((await captureRejection(command.run('1'))).message)
        .toEqual('Error: could not fetch issue #1 from o/r');
    });

    [[], ['abc'], ['#1'], [''], ['1', '--yaml'], ['1', '--json', 'extra']].forEach((args) => {
      it(`throws a usage error for ${JSON.stringify(args)}`, async () => {
        const error = await captureRejection(command.run(...args));

        expect(error.message).toEqual('Usage: spec-resolve <repo_path> <issue_id> [--json]');
        expect(getIssue).not.toHaveBeenCalled();
      });
    });
  });
});
