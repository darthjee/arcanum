import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { OLDER_INSTALL_NOTE } from '../../../../lib/globalTarget.js';
import { writeTier } from '../../../support/fixtures.js';
import { scriptedPrompter } from '../../../support/prompter.js';
import { shortcutHarness } from '../../../support/shortcuts.js';

describe('config and the shared global file', () => {
  const harness = shortcutHarness();
  let harnessFile;
  let sharedFile;

  const run = (args, options) => harness.run(['config', ...args], options);
  const json = async (...args) => (await run([...args, '--json'])).json();
  const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
  const exists = (file) => access(file).then(() => true, () => false);
  const seed = async ({ harness: own, shared } = {}) => {
    await harness.seed({ global: own });

    if (shared !== undefined) {
      await writeTier(sharedFile, shared);
    }
  };
  const email = (value) => ({ git: { email: value } });

  beforeEach(async () => {
    await harness.setup();
    harnessFile = harness.globalFile;
    sharedFile = harness.sharedFile;
  });

  afterEach(() => harness.teardown());

  describe('set', () => {
    it('updates the harness file when it defines the key', async () => {
      await seed({ harness: email('h@x'), shared: email('s@x') });

      const result = await json('set', 'git.email', 'n@x', '--global');

      expect(result).toEqual(jasmine.objectContaining({ file: harnessFile, origin: 'harness', previous: { set: true, value: 'h@x' } }));
      expect(await readJson(sharedFile)).toEqual(email('s@x'));
    });

    it('writes the shared file otherwise, previous being what it held', async () => {
      await seed({ harness: { git: { email: null } }, shared: email('s@x') });

      const result = await run(['set', 'git.email', 'n@x', '--global']);

      expect(result.out).toBe(`set git.email = n@x   (global: ${sharedFile}, was: s@x)\n`);
      expect(await readJson(harnessFile)).toEqual({ git: { email: null } });
      expect(await readJson(sharedFile)).toEqual(email('n@x'));
    });

    it('reports an unchanged value, naming the file', async () => {
      await seed({ shared: email('s@x') });

      const result = await json('set', 'git.email', 's@x', '--global');

      expect(result).toEqual(jasmine.objectContaining({ changed: false, file: sharedFile, origin: 'shared' }));
    });

    it('notes that the harness file still overrides a --shared write', async () => {
      await seed({ harness: email('h@x') });

      const result = await run(['set', 'git.email', 'n@x', '--global', '--shared']);

      expect(result.err).toBe(`arcanum: note: the harness file ${harnessFile} still overrides git.email (value: h@x)\n`);
      expect(await readJson(sharedFile)).toEqual(email('n@x'));
      expect(await readJson(harnessFile)).toEqual(email('h@x'));
    });

    it('writes that directory\'s file with --claude-config-dir', async () => {
      await seed({ shared: email('s@x') });

      const result = await json('set', 'git.email', 'n@x', '--global', '--claude-config-dir', harness.account);

      expect(result.origin).toBe('harness');
      expect(await readJson(harnessFile)).toEqual(email('n@x'));
    });

    it('does not create a missing harness directory', async () => {
      const dir = path.join(harness.tmp, 'absent');

      harness.env = { CLAUDE_CONFIG_DIR: dir, HOME: harness.tmp };

      expect((await run(['set', 'git.email', 'n@x', '--global'])).code).toBe(0);
      expect(await exists(dir)).toBeFalse();
      expect(await readJson(sharedFile)).toEqual(email('n@x'));
    });

    it('refuses a harness location that is not a directory, except with --shared', async () => {
      const file = path.join(harness.tmp, 'file');

      await writeFile(file, '');
      harness.env = { CLAUDE_CONFIG_DIR: file, HOME: harness.tmp };

      expect((await run(['set', 'git.email', 'n@x', '--global'])).code).toBe(4);
      expect((await run(['get', 'git.email', '--global'])).code).toBe(4);
      expect((await run(['set', 'git.email', 'n@x', '--global', '--shared'])).code).toBe(0);
      expect((await run(['get', 'git.email', '--global', '--shared'])).out).toBe('n@x\n');
    });

    it('writes the harness file without HOME, when it defines the key', async () => {
      await seed({ harness: email('h@x') });
      harness.env = { CLAUDE_CONFIG_DIR: harness.account };

      expect((await run(['set', 'git.email', 'n@x', '--global'])).code).toBe(0);
      expect((await run(['set', 'git.safe_branch', 'x', '--global'])).code).toBe(4);
      expect((await run(['set', 'git.email', 'x', '--global', '--shared'])).code).toBe(4);
    });

    it('refuses when the shared file it would write is malformed', async () => {
      await seed({ shared: '{oops' });

      expect((await run(['set', 'git.email', 'n@x', '--global'])).code).toBe(7);
      expect(await readFile(sharedFile, 'utf8')).toBe('{oops');
    });

    it('writes the harness file next to a malformed shared one', async () => {
      await seed({ harness: email('h@x'), shared: '{oops' });

      expect((await run(['set', 'git.email', 'n@x', '--global'])).code).toBe(0);
    });

    it('refuses when the shared directory is a file', async () => {
      await writeFile(path.dirname(sharedFile), '');

      expect((await run(['set', 'git.email', 'n@x', '--global'])).code).toBe(7);
    });

    it('takes the harness lock before the shared one, naming the one that times out', async () => {
      await seed({ shared: email('s@x') });
      await writeFile(`${sharedFile}.lock`, `${os.hostname()}:${process.pid}:held\n`);

      const result = await run(['set', 'git.email', 'n@x', '--global', '--lock-timeout', '0']);

      expect(result.code).toBe(6);
      expect(result.err).toContain(`waiting for ${sharedFile}.lock`);
      expect(await exists(`${harnessFile}.lock`)).toBeFalse();
    });

    for (const args of [['--shared', '--repo'], ['--shared'], ['--shared', '--global', '--claude-config-dir', '/tmp']]) {
      it(`refuses ${args.join(' ')} as a usage error`, async () => {
        expect((await run(['set', 'git.email', 'n@x', ...args])).code).toBe(2);
      });
    }

    it('refuses --shared on a command that does not take it', async () => {
      expect((await run(['info', '--shared'])).code).toBe(2);
    });
  });

  describe('unset', () => {
    it('removes one file per call, reporting what remains', async () => {
      await seed({ harness: email('h@x'), shared: email('s@x') });

      const first = await run(['unset', 'git.email', '--global']);

      expect(first.out).toBe(`unset git.email   (global: ${harnessFile}, was: h@x)\n`);
      expect(first.err).toBe(`arcanum: note: git.email is still set in the global (shared) file ${sharedFile} (value: s@x)\n`);

      const second = await json('unset', 'git.email', '--global');

      expect(second).toEqual(jasmine.objectContaining({ file: sharedFile, origin: 'shared', changed: true, remaining: null }));
    });

    it('reports the harness value left by --shared', async () => {
      await seed({ harness: email('h@x'), shared: email('s@x') });

      const result = await json('unset', 'git.email', '--global', '--shared');

      expect(result.remaining).toEqual({ origin: 'harness', file: harnessFile, value: 'h@x' });
      expect(await readJson(harnessFile)).toEqual(email('h@x'));
    });

    it('notes the shared value when there is nothing to remove from the given harness file', async () => {
      await seed({ shared: email('s@x') });

      const result = await run(['unset', 'git.email', '--global', '--claude-config-dir', harness.account]);

      expect(result.out).toBe(`git.email was not set   (global: ${harnessFile})\n`);
      expect(result.err).toContain('still set in the global (shared) file');
    });

    it('reports a key neither file holds against the harness file', async () => {
      const result = await json('unset', 'git.email', '--global');

      expect(result).toEqual(jasmine.objectContaining({ changed: false, origin: 'harness', file: harnessFile }));
      expect(await exists(path.dirname(sharedFile))).toBeFalse();
    });

    it('reports the shared file without a harness folder', async () => {
      harness.env = { HOME: harness.tmp };

      expect((await json('unset', 'git.email', '--global')).file).toBe(sharedFile);
      expect(await exists(path.dirname(sharedFile))).toBeFalse();
    });

    it('removes a null entry from the shared file', async () => {
      await seed({ shared: { git: { email: null } } });

      expect((await json('unset', 'git.email', '--global')).origin).toBe('shared');
      expect(await readJson(sharedFile)).toEqual({ git: {} });
    });

    it('warns when a malformed shared file could not be checked', async () => {
      await seed({ harness: email('h@x'), shared: '{oops' });

      const result = await run(['unset', 'git.email', '--global']);

      expect(result.code).toBe(0);
      expect(result.err).toContain(`the shared file ${sharedFile} could not be checked`);
      expect((await run(['unset', 'git.email', '--global'])).code).toBe(7);
    });
  });

  describe('get and list', () => {
    it('lists --shared in the help', async () => {
      expect((await run(['--help'])).out).toContain('--shared');
      expect((await run(['set', '--help'])).out).toContain('~/.arcanum/config.json');
    });

    it('warns that the shared file is unresolved without HOME', async () => {
      harness.env = { CLAUDE_CONFIG_DIR: harness.account };

      const result = await run(['get', 'git.email', '--global', '--shared']);

      expect(result.code).toBe(1);
      expect(result.err).toContain('HOME is unset');
    });

    it('shows one row per global file with --all-tiers', async () => {
      await seed({ harness: email('h@x'), shared: email('s@x') });

      expect((await run(['get', 'git.email', '--all-tiers'])).out).toBe([
        'local             -     (unset)',
        'repo              -     (unset)',
        'global            h@x   <- resolved',
        'global (shared)   s@x   (shadowed)',
        ''
      ].join('\n'));
    });

    it('reads the shared file alone with --global --shared', async () => {
      await seed({ harness: email('h@x'), shared: email('s@x') });

      expect((await run(['get', 'git.email', '--global', '--shared'])).out).toBe('s@x\n');
      expect((await run(['get', 'engine.mode', '--global', '--shared'])).code).toBe(1);
    });

    it('lists both files, marking shadowed shared values', async () => {
      await seed({ harness: email('h@x'), shared: email('s@x') });

      const { entries } = await json('list', '--global');

      expect(entries.map(({ value, origin, shadowed }) => [value, origin, shadowed]))
        .toEqual([['h@x', 'harness', false], ['s@x', 'shared', true]]);
      expect((await run(['list', '--global'])).out).toContain('global (shared)  git.email = "s@x"   (shadowed)');
      expect((await json('list', '--global', '--shared')).entries.length).toBe(1);
    });

    it('is silent about a missing default harness directory, but not a named one', async () => {
      harness.env = { HOME: harness.tmp };
      expect((await run(['get', 'git.email', '--global'])).err).not.toContain('does not exist');

      harness.env = { HOME: harness.tmp, CLAUDE_CONFIG_DIR: path.join(harness.tmp, 'typo') };
      expect((await run(['get', 'git.email', '--global'])).err).toContain('only the shared file is read');
    });
  });

  describe('version skew', () => {
    const versions = { repo: [], local: [], global: ['2.9.0'], shared: ['2.9.1'] };
    const at = (version) => ({ migrations: { version } });

    it('warns and refuses writes to a shared file ahead of the CLI', async () => {
      await seed({ shared: at('3.0.0') });

      const read = await run(['get', 'git.email']);
      const write = await run(['set', 'git.email', 'n@x', '--global']);

      expect(read.err).toContain('global (shared) config is at 3.0.0, newer than this CLI (2.4.0)');
      expect(write.code).toBe(5);
      expect((await run(['set', 'git.email', 'n@x', '--global', '--force'])).code).toBe(0);
    });

    it('checks only the file written', async () => {
      await seed({ harness: email('h@x'), shared: at('3.0.0') });

      expect((await run(['set', 'git.email', 'n@x', '--global'])).code).toBe(0);
    });

    it('counts shared entries only with a harness folder, every global one without', async () => {
      await seed({ shared: {} });

      const options = { version: '2.9.1', migrationVersions: versions };
      const withFolder = (await run(['info', '--json'], options)).json().shared;

      harness.env = { HOME: harness.tmp };

      const without = (await run(['info', '--json'], options)).json().shared;

      expect(withFolder.skew).toEqual({ status: 'behind', pending: 1 });
      expect(without.skew).toEqual({ status: 'behind', pending: 2 });
    });

    it('notes an account that may not read the shared file, on a write and in doctor', async () => {
      const options = { version: '2.9.1', migrationVersions: versions };

      await seed({ harness: at('2.8.0') });

      expect((await run(['set', 'git.email', 'n@x', '--global'], options)).err).toContain(OLDER_INSTALL_NOTE);

      const doctor = await run(['doctor'], options);

      expect(doctor.code).toBe(0);
      expect(doctor.err).toContain(OLDER_INSTALL_NOTE);
    });

    it('gives no note for a migrated or missing harness file', async () => {
      const options = { version: '2.9.1', migrationVersions: versions };

      expect((await run(['set', 'git.email', 'n@x', '--global'], options)).err).not.toContain(OLDER_INSTALL_NOTE);
      await seed({ harness: at('2.9.0') });
      expect((await run(['set', 'git.email', 'm@x', '--global'], options)).err).not.toContain(OLDER_INSTALL_NOTE);
    });
  });

  describe('info and doctor', () => {
    it('reports the shared file\'s state', async () => {
      await seed({ shared: '{oops' });
      expect((await run(['info'])).out).toContain(`shared config      ${sharedFile}   [malformed]`);

      await seed({ shared: {} });
      expect((await run(['info'])).out).toContain('shared version     0.0.0 (no pointer)   up to date');

      harness.env = { CLAUDE_CONFIG_DIR: harness.account };
      expect((await run(['info'])).out).toContain('(unresolved: HOME is unset)');
      expect((await json('info')).shared).toEqual({ file: null, exists: false, version: null, skew: null });
    });

    it('scans the shared file, with origin and --shared hints', async () => {
      await seed({ shared: { engine: { mode: 'bogus' }, nope: 1 } });

      const result = await run(['doctor', '--json']);

      expect(result.code).toBe(3);
      expect(result.json().problems.map(({ origin, key }) => [origin, key])).toEqual([['shared', 'engine.mode'], ['shared', 'nope']]);
      expect(result.json().problems[1].hint).toBe('arcanum config unset nope --global --shared');
    });

    it('exits 7 on a malformed shared file', async () => {
      await seed({ shared: '[1]' });

      const result = await run(['doctor', '--json']);

      expect(result.code).toBe(7);
      expect(result.json().malformed[0].origin).toBe('shared');
    });
  });

  describe('shortcuts and setup', () => {
    it('accept --global --shared, and need --global', async () => {
      expect((await run(['engine', 'docker', '--shared'])).code).toBe(2);
      expect((await run(['engine', 'docker', '--global', '--shared'])).code).toBe(0);
      expect((await run(['engine', '--global', '--shared'])).out).toBe('docker\n');
      expect((await json('next-step', 'auto', '--global', '--shared')).entries).toEqual([]);
      expect((await run(['engine', '--unset', '--global', '--shared'])).code).toBe(0);
      expect(await readJson(sharedFile)).toEqual({ engine: {} });
    });

    it('label shared values', async () => {
      await seed({ harness: email('h@x'), shared: { next_step: { auto: { x: true } }, git: { agents: { node: 'n@x' } } } });

      expect((await run(['next-step', 'auto'])).out).toContain('(global (shared))');
      expect((await run(['agents', 'email', 'node'])).out).toContain('global (shared)  git.agents.node');

      await seed({ shared: email('s@x') });

      expect((await run(['agents', 'email'])).out).toContain('(global (shared): git.email)');
    });

    it('name the file written in the wizard summary, with the unset note', async () => {
      await seed({ harness: { engine: { mode: 'shell' } }, shared: { engine: { mode: 'docker' } } });
      await rm(harness.localFile, { force: true });
      await mkdir(path.dirname(sharedFile), { recursive: true });

      const prompter = scriptedPrompter(['-', 'global', '']);
      const result = await run(['setup', 'engine'], { deps: { ...harness.deps, isInteractive: true, prompter } });

      expect(prompter.questions).toContain(`  unset engine.mode at global (${harnessFile})? [Y/n] `);
      expect(result.err).toContain(`still set in the global (shared) file ${sharedFile} (value: docker)`);
      expect(result.err).toContain(`shell -> (unset)   (${harnessFile})`);
    });
  });
});
