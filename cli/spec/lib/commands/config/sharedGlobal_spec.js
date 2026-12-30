import { access, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import ConfigChain from '../../../../../shared/lib/config/ConfigChain.js';
import { LOCAL_FILE, makeRepo, writeTier } from '../../../support/fixtures.js';
import { scriptedPrompter } from '../../../support/prompter.js';
import { shortcutHarness } from '../../../support/shortcuts.js';

describe('config reads with the shared global file', () => {
  const harness = shortcutHarness();
  let sharedFile;

  const run = (...args) => harness.run(['config', ...args]);
  const json = async (...args) => (await run(...args, '--json')).json();
  const seedShared = (content) => writeTier(sharedFile, content);
  const exists = (file) => access(file).then(() => true, () => false);

  beforeEach(async () => {
    await harness.setup();
    harness.env = { CLAUDE_CONFIG_DIR: harness.account, HOME: harness.tmp };
    sharedFile = path.join(harness.tmp, '.arcanum', 'config.json');
  });

  afterEach(() => harness.teardown());

  describe('get', () => {
    it('falls back to the shared file, naming it', async () => {
      await seedShared({ git: { email: 's@x' } });

      expect((await run('get', 'git.email')).out).toBe(`s@x   (global: ${sharedFile})\n`);
      expect(await json('get', 'git.email')).toEqual({
        key: 'git.email', set: true, value: 's@x', source: 'global', file: sharedFile, origin: 'shared', default: null
      });
      expect((await run('get', 'git.email', '--global')).out).toBe('s@x\n');
      expect((await json('get', 'git.email', '--global')).origin).toBe('shared');
    });

    it('prefers the harness file, key by key', async () => {
      await harness.seed({ global: { git: { email: 'h@x' } } });
      await seedShared({ git: { email: 's@x', merge_body_mode: 'full' } });

      expect((await json('get', 'git.email')).origin).toBe('harness');
      expect((await json('get', 'git.merge_body_mode')).origin).toBe('shared');
    });

    it('ranks the local tier above both global files', async () => {
      await writeTier(path.join(harness.root, LOCAL_FILE), { engine: { mode: 'shell' } });
      await seedShared({ engine: { mode: 'docker' } });

      const found = await json('get', 'engine.mode');

      expect(found.source).toBe('local');
      expect('origin' in found).toBeFalse();
    });

    it('reports both sources with --all-tiers', async () => {
      await harness.seed({ global: { git: { email: 'h@x' } } });
      await seedShared({ git: { email: 's@x' } });

      expect((await json('get', 'git.email', '--all-tiers')).tiers.global).toEqual({
        set: true,
        value: 'h@x',
        file: harness.globalFile,
        origin: 'harness',
        sources: {
          harness: { set: true, value: 'h@x', file: harness.globalFile },
          shared: { set: true, value: 's@x', file: sharedFile }
        },
        allowed: true
      });
    });

    it('still reads the shared file after a --claude-config-dir harness file', async () => {
      const other = path.join(harness.tmp, 'other-account');

      await mkdir(other);
      await seedShared({ git: { email: 's@x' } });

      expect((await json('get', 'git.email', '--claude-config-dir', other)).file).toBe(sharedFile);
    });

    it('skips the shared file without HOME', async () => {
      harness.env = { CLAUDE_CONFIG_DIR: harness.account };
      await seedShared({ git: { email: 's@x' } });

      expect((await run('get', 'git.email')).code).toBe(1);
    });

    it('warns on a malformed shared file and still applies the harness one', async () => {
      await harness.seed({ global: { git: { email: 'h@x' } } });
      await seedShared('{oops');

      const result = await run('get', 'git.email');

      expect(result.code).toBe(0);
      expect(result.err).toContain(`${sharedFile} is not valid JSON`);
    });

    it('creates nothing', async () => {
      await run('get', 'git.email');

      expect(await exists(path.dirname(sharedFile))).toBeFalse();
    });

    it('agrees with ConfigChain', async () => {
      await harness.seed({ global: { git: { email: null, safe_branch: '' } } });
      await seedShared({ git: { email: 's@x', safe_branch: 'origin/dev' } });

      const chain = new ConfigChain({ env: harness.env });

      for (const key of ['email', 'safe_branch']) {
        const expected = await chain.readWithSource(harness.root, 'git', key);
        const actual = await json('get', `git.${key}`);

        expect([actual.value, actual.origin, actual.file]).toEqual([expected.value, expected.origin, expected.file]);
      }
    });
  });

  describe('writes', () => {
    it('keep to the harness file, previous being what it held', async () => {
      await seedShared({ git: { email: 's@x' } });
      const before = await readFile(sharedFile, 'utf8');

      const set = await run('set', 'git.email', 'h@x', '--global');

      expect(set.out).toContain(harness.globalFile);
      expect(set.out).not.toContain('s@x');

      await run('unset', 'git.email', '--global');

      expect(await readFile(sharedFile, 'utf8')).toBe(before);
    });
  });

  describe('list and doctor', () => {
    it('report the harness file alone', async () => {
      await seedShared({ git: { email: 's@x' }, engine: { mode: 'bogus' } });

      expect((await run('list')).out).not.toContain('s@x');
      expect((await run('doctor')).code).toBe(0);
    });
  });

  describe('shortcuts', () => {
    it('list next-step auto keys from both files, the harness one winning', async () => {
      await harness.seed({ global: { next_step: { auto: { 'discuss-issue': true } } } });
      await seedShared({ next_step: { auto: { 'discuss-issue': false, 'enhance-issue': true } } });

      expect((await json('next-step', 'auto', '--global')).entries.map(({ key, value }) => [key, value])).toEqual([
        ['next_step.auto.discuss-issue', true],
        ['next_step.auto.enhance-issue', true]
      ]);
    });

    it('show agent emails from the shared file in the listing, detail and matrix', async () => {
      await seedShared({ git: { agents: { node: 'node@x' } } });

      expect((await json('agents', 'email')).agents).toEqual([
        { agent: 'node', email: 'node@x', source: 'global', key: 'git.agents.node', in_repo: false }
      ]);

      const detail = await json('agents', 'email', 'node');

      expect(detail.tiers.global).toEqual({
        agents: { set: true, value: 'node@x' }, email: { set: false, value: null }, file: sharedFile
      });
      expect((await run('agents', 'email', '--all-tiers')).out).toContain('node@x');
    });
  });

  describe('setup', () => {
    const wizard = (section, answers) => harness.run(['config', 'setup', section], {
      deps: { ...harness.deps, isInteractive: true, prompter: scriptedPrompter(answers) }
    });

    it('shows a shared value as the current one', async () => {
      await seedShared({ engine: { mode: 'docker' } });

      expect((await wizard('engine', [''])).err).toContain('current: docker (global)\n');
    });

    it('resolves each agent against the shared file', async () => {
      await writeTier(path.join(harness.root, '.claude', 'agents', 'node.md'), '# node\n');
      await makeRepo(harness.root, { repoConfig: { version: '2.4.0' } });
      await seedShared({ git: { agents: { node: 'node@x' } } });

      expect((await wizard('identity', ['', 'y', ''])).err).toContain('node@x');
    });
  });
});
