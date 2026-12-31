import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { OLDER_INSTALL_NOTE } from '../../../../lib/globalTarget.js';
import { writeTier } from '../../../support/fixtures.js';
import { scriptedPrompter } from '../../../support/prompter.js';
import { shortcutHarness } from '../../../support/shortcuts.js';

describe('config version skew of the shared global file', () => {
  const harness = shortcutHarness();
  const migrationVersions = { repo: [], local: [], global: ['2.9.0'], shared: ['2.9.1'] };
  const released = { version: '2.9.1', migrationVersions };
  const at = (version, content = {}) => ({ ...content, migrations: { version } });
  const ahead = (content) => at('3.0.0', content);
  const email = { git: { email: 's@x' } };
  const docker = { engine: { mode: 'docker' } };
  const refusal = 'global (shared) config is at 3.0.0, newer than this CLI (2.4.0)';
  const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
  let sharedFile;

  const run = (args, options) => harness.run(['config', ...args], options);
  const interactive = (args, answers, options = {}) => run(args, {
    ...options,
    deps: { ...harness.deps, isInteractive: true, prompter: scriptedPrompter(answers) }
  });
  const setup = (answers, options) => interactive(['setup', 'engine'], answers, options);
  const editEmail = (answers, options) => interactive(['agents', 'email', 'edit'], answers, options);
  const seed = async ({ harness: own, shared } = {}) => {
    await harness.seed({ global: own });

    if (shared !== undefined) {
      await writeTier(sharedFile, shared);
    }
  };

  beforeEach(async () => {
    await harness.setup();
    sharedFile = harness.sharedFile;

    const agents = path.join(harness.root, '.claude', 'agents');

    await mkdir(agents, { recursive: true });
    await writeFile(path.join(agents, 'node.md'), '# node\n');
  });

  afterEach(() => harness.teardown());

  describe('a shared file ahead of the CLI', () => {
    it('refuses unset with exit 5, unless --force', async () => {
      await seed({ shared: ahead(email) });

      const refused = await run(['unset', 'git.email', '--global']);

      expect(refused.code).toBe(5);
      expect(refused.err).toContain(refusal);
      expect(await readJson(sharedFile)).toEqual(ahead(email));
      expect((await run(['unset', 'git.email', '--global', '--force'])).code).toBe(0);
      expect(await readJson(sharedFile)).toEqual(ahead({ git: {} }));
    });

    it('refuses set --global --shared with exit 5, unless --force', async () => {
      await seed({ harness: { git: { email: 'h@x' } }, shared: ahead() });

      const args = ['set', 'git.email', 'n@x', '--global', '--shared'];
      const refused = await run(args);

      expect(refused.code).toBe(5);
      expect(refused.err).toContain(refusal);
      expect((await run([...args, '--force'])).code).toBe(0);
      expect((await readJson(sharedFile)).git).toEqual({ email: 'n@x' });
    });

    it('lets a write to the shared file through when only the harness file is ahead and untouched', async () => {
      await seed({ harness: ahead() });

      const result = await run(['set', 'git.email', 'n@x', '--global', '--shared']);

      expect(result.code).toBe(0);
      expect(await readJson(sharedFile)).toEqual({ git: { email: 'n@x' } });
      expect((await run(['set', 'git.email', 'm@x', '--global'])).code).toBe(0);
      expect(await readJson(harness.globalFile)).toEqual(ahead());
    });

    for (const command of ['list', 'doctor']) {
      it(`is named global (shared) by the ${command} warning`, async () => {
        await seed({ shared: ahead() });

        expect((await run([command])).err).toContain(refusal);
      });
    }

    it('is marked ahead by info', async () => {
      await seed({ shared: ahead() });

      const result = await run(['info']);

      expect(result.out).toContain(`shared config      ${sharedFile}   [exists]`);
      expect(result.out).toContain('shared version     3.0.0   ahead');
    });

    it('refuses a shortcut write', async () => {
      await seed({ shared: ahead() });

      const result = await run(['engine', 'docker', '--global']);

      expect(result.code).toBe(5);
      expect(result.err).toContain(refusal);
      expect(await readJson(sharedFile)).toEqual(ahead());
    });

    it('refuses a setup write', async () => {
      await seed({ shared: ahead() });

      const result = await setup(['docker', 'global', '']);

      expect(result.err).toContain(refusal);
      expect(await readJson(sharedFile)).toEqual(ahead());
    });

    it('refuses an agents email edit write', async () => {
      await seed({ shared: ahead() });

      const result = await editEmail(['node', 'n@x', 'global', '', '']);

      expect(result.err).toContain(refusal);
      expect(await readJson(sharedFile)).toEqual(ahead());
    });
  });

  describe('a shared file behind', () => {
    it('warns on a read, naming the file, and still allows a write', async () => {
      await seed({ shared: at('2.9.0') });

      const warning = 'global (shared) config is at 2.9.0 with 1 pending migration; run /arcanum-migrate';

      expect((await run(['get', 'git.email'], released)).err).toContain(warning);
      expect((await run(['list'], released)).err).toContain(warning);
      expect((await run(['doctor'], released)).err).toContain(warning);
      expect((await run(['set', 'git.email', 'n@x', '--global'], released)).code).toBe(0);
    });
  });

  describe('the older-install note', () => {
    const older = at('2.8.0');
    const note = `arcanum: note: ${OLDER_INSTALL_NOTE}\n`;

    it('follows an unset that changes the shared file', async () => {
      await seed({ harness: older, shared: email });

      expect((await run(['unset', 'git.email', '--global'], released)).err).toBe(note);
    });

    it('follows a --shared set and unset', async () => {
      await seed({ harness: older });

      expect((await run(['set', 'git.email', 'n@x', '--global', '--shared'], released)).err).toContain(note);
      expect((await run(['unset', 'git.email', '--global', '--shared'], released)).err).toContain(note);
    });

    it('is not printed by an unset that changes nothing or the harness file', async () => {
      await seed({ harness: older });
      expect((await run(['unset', 'git.email', '--global', '--shared'], released)).err).not.toContain(note);

      await seed({ harness: at('2.8.0', { git: { email: 'h@x' } }) });
      expect((await run(['unset', 'git.email', '--global'], released)).err).not.toContain(note);
    });

    it('follows a shortcut set and --unset', async () => {
      await seed({ harness: older });

      expect((await run(['engine', 'docker', '--global'], released)).err).toContain(note);
      expect((await run(['engine', '--unset', '--global'], released)).err).toContain(note);
    });

    it('follows an agents email unset', async () => {
      await seed({ harness: older, shared: email });

      expect((await run(['agents', 'email', 'unset', '--global'], released)).err).toContain(note);
    });

    it('follows a setup set and unset', async () => {
      await seed({ harness: older });

      expect((await setup(['docker', 'global', ''], released)).err).toContain(note);
      expect(await readJson(sharedFile)).toEqual(docker);
      expect((await setup(['-', 'global', ''], released)).err).toContain(note);
      expect(await readJson(sharedFile)).toEqual({ engine: {} });
    });

    it('follows an agents email edit set and unset', async () => {
      await seed({ harness: older });

      expect((await editEmail(['node', 'n@x', 'global', '', ''], released)).err).toContain(note);
      expect((await editEmail(['node', '-', 'global', '', ''], released)).err).toContain(note);
      expect((await readJson(sharedFile)).git).toEqual({ agents: {} });
    });

    for (const [title, hasFolder] of [['a harness file', true], ['a harness folder', false]]) {
      it(`is not printed without ${title}`, async () => {
        await seed();

        if (!hasFolder) {
          harness.env = { HOME: harness.tmp };
        }

        for (const args of [['set', 'git.email', 'n@x', '--global'], ['unset', 'git.email', '--global']]) {
          const result = await run(args, released);

          expect(result.code).toBe(0);
          expect(result.err).not.toContain(OLDER_INSTALL_NOTE);
        }
      });
    }

    it('is not printed by doctor when the shared file holds only its pointer', async () => {
      await seed({ harness: older, shared: at('2.9.1') });

      expect((await run(['doctor'], released)).err).not.toContain(OLDER_INSTALL_NOTE);

      await seed({ harness: older, shared: at('2.9.1', email) });

      expect((await run(['doctor'], released)).err).toContain(OLDER_INSTALL_NOTE);
    });
  });
});
