import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ConfigChain from '../../lib/config/ConfigChain.js';
import KeyRegistry from '../../lib/config/KeyRegistry.js';
import { createRepoContextMock } from '../support/factories/repoContextFactory.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

/**
 * The `global` entry `#readTiers` gives when only the harness file may be
 * set and the shared one is unresolved (no `HOME`).
 * @param {string} dir - the harness directory.
 * @param {object} [options] - `file`, `value` (set when given) and
 *   `allowed` (`undefined` leaves it out).
 * @returns {object} the expected entry.
 */
function globalEntry(dir, options = {}) {
  const { file = path.join(dir, 'arcanum-config.json'), value } = options;
  const allowed = 'allowed' in options ? options.allowed : true;
  const set = value !== undefined;
  const held = set ? { set, value } : { set };

  return {
    tier: 'global',
    file,
    ...held,
    ...(set ? { origin: 'harness' } : {}),
    sources: [{ origin: 'harness', file, ...held }, { origin: 'shared', file: null, set: false }],
    ...(allowed === undefined ? {} : { allowed })
  };
}

describe('ConfigChain', () => {
  let repoPath;
  let globalDir;

  beforeEach(async () => {
    repoPath = await createTempDir();
    globalDir = await createTempDir('arcanum-core-spec-global-');
  });

  afterEach(async () => {
    await removeTempDir(repoPath);
    await removeTempDir(globalDir);
  });

  function newConfigChain(env = {}) {
    return new ConfigChain({ env: { CLAUDE_CONFIG_DIR: globalDir, ...env } });
  }

  async function writeLocalState(content) {
    const dir = path.join(repoPath, '.claude', 'state');

    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'arcanum-config.json'), JSON.stringify(content));
  }

  async function writeRepoConfig(content) {
    const dir = path.join(repoPath, '.claude', 'configuration');

    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'arcanum-repo-config.json'), JSON.stringify(content));
  }

  async function writeGlobalConfig(content) {
    await mkdir(globalDir, { recursive: true });
    await writeFile(path.join(globalDir, 'arcanum-config.json'), JSON.stringify(content));
  }

  describe('#read', () => {
    it('returns undefined when every tier is absent', async () => {
      const configChain = newConfigChain();

      await expectAsync(configChain.read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo(undefined);
    });

    it('resolves from local state first, ahead of repo config and global config', async () => {
      await writeLocalState({ git: { merge_body_mode: 'coauthors' } });
      await writeRepoConfig({ git: { merge_body_mode: 'full' } });
      await writeGlobalConfig({ git: { merge_body_mode: 'empty' } });

      const configChain = newConfigChain();

      await expectAsync(configChain.read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo('coauthors');
    });

    it('falls back to repo config when local state is absent', async () => {
      await writeRepoConfig({ git: { merge_body_mode: 'full' } });
      await writeGlobalConfig({ git: { merge_body_mode: 'empty' } });

      const configChain = newConfigChain();

      await expectAsync(configChain.read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo('full');
    });

    it('falls back to global config when local state and repo config are both absent', async () => {
      await writeGlobalConfig({ git: { merge_body_mode: 'empty' } });

      const configChain = newConfigChain();

      await expectAsync(configChain.read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo('empty');
    });

    it('fully resolves every given key within a tier before advancing to the next tier', async () => {
      // Local state has a value under the generic key ("email"), repo
      // config has a value under the specific key ("agents.architect").
      // Since local state is fully resolved first (both keys tried
      // there), the generic local-state value wins even though repo
      // config has a more specific match.
      await writeLocalState({ git: { email: 'generic@local' } });
      await writeRepoConfig({ git: { agents: { architect: 'specific@repo' } } });

      const configChain = newConfigChain();

      await expectAsync(
        configChain.read(repoPath, 'git', 'agents.architect', 'email')
      ).toBeResolvedTo('generic@local');
    });

    it('tries keys in the given order within a tier', async () => {
      await writeLocalState({ git: { agents: { architect: 'specific@local' }, email: 'generic@local' } });

      const configChain = newConfigChain();

      await expectAsync(
        configChain.read(repoPath, 'git', 'agents.architect', 'email')
      ).toBeResolvedTo('specific@local');
    });

    it('resolves a dot-separated nested key path', async () => {
      await writeLocalState({ git: { agents: { architect: 'architect@local' } } });

      const configChain = newConfigChain();

      await expectAsync(configChain.read(repoPath, 'git', 'agents.architect')).toBeResolvedTo('architect@local');
    });

    it('treats a JSON null value the same as absent, falling through to the next tier', async () => {
      await writeLocalState({ git: { merge_body_mode: null } });
      await writeRepoConfig({ git: { merge_body_mode: 'full' } });

      const configChain = newConfigChain();

      await expectAsync(configChain.read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo('full');
    });

    it('treats a JSON null value the same as absent, falling through to the next key within the same tier', async () => {
      await writeLocalState({ git: { agents: { architect: null }, email: 'generic@local' } });

      const configChain = newConfigChain();

      await expectAsync(
        configChain.read(repoPath, 'git', 'agents.architect', 'email')
      ).toBeResolvedTo('generic@local');
    });

    it('treats an explicit empty string as a real value, stopping the chain there', async () => {
      await writeLocalState({ git: { merge_body_mode: '' } });
      await writeRepoConfig({ git: { merge_body_mode: 'full' } });

      const configChain = newConfigChain();

      await expectAsync(configChain.read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo('');
    });

    it('resolves a non-string value (e.g. a boolean/array) unchanged', async () => {
      await writeLocalState({ git: { omit_model_coauthor: true, remove_coauthors: ['a@x.com'] } });

      const configChain = newConfigChain();

      await expectAsync(configChain.read(repoPath, 'git', 'omit_model_coauthor')).toBeResolvedTo(true);
      await expectAsync(configChain.read(repoPath, 'git', 'remove_coauthors')).toBeResolvedTo(['a@x.com']);
    });

    it('fails open (falls through) on a missing global config location', async () => {
      await writeLocalState({});

      const configChain = new ConfigChain({ env: {} });

      await expectAsync(configChain.read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo(undefined);
    });

    it('fails open (falls through) on malformed JSON at any tier', async () => {
      const dir = path.join(repoPath, '.claude', 'state');

      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, 'arcanum-config.json'), '{not valid json');
      await writeRepoConfig({ git: { merge_body_mode: 'full' } });

      const configChain = newConfigChain();

      await expectAsync(configChain.read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo('full');
    });

    it('falls back to $HOME/.claude when CLAUDE_CONFIG_DIR is unset', async () => {
      await mkdir(path.join(globalDir, '.claude'), { recursive: true });
      await writeFile(
        path.join(globalDir, '.claude', 'arcanum-config.json'),
        JSON.stringify({ git: { merge_body_mode: 'coauthors' } })
      );

      const configChain = new ConfigChain({ env: { HOME: globalDir } });

      await expectAsync(configChain.read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo('coauthors');
    });

    it('resolves from a constructor-injected repoContext when repoPath is omitted', async () => {
      await writeLocalState({ git: { merge_body_mode: 'coauthors' } });

      const repoContext = createRepoContextMock({ repoPath });
      const configChain = new ConfigChain({ env: { CLAUDE_CONFIG_DIR: globalDir }, repoContext });

      await expectAsync(configChain.read(undefined, 'git', 'merge_body_mode')).toBeResolvedTo('coauthors');
    });

    it('prefers an explicit per-call repoPath over a constructor-injected repoContext', async () => {
      const otherRepoPath = await createTempDir();

      try {
        await writeLocalState({ git: { merge_body_mode: 'coauthors' } });
        await mkdir(path.join(otherRepoPath, '.claude', 'state'), { recursive: true });
        await writeFile(
          path.join(otherRepoPath, '.claude', 'state', 'arcanum-config.json'),
          JSON.stringify({ git: { merge_body_mode: 'full' } })
        );

        const repoContext = createRepoContextMock({ repoPath: otherRepoPath });
        const configChain = new ConfigChain({ env: { CLAUDE_CONFIG_DIR: globalDir }, repoContext });

        await expectAsync(configChain.read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo('coauthors');
      } finally {
        await removeTempDir(otherRepoPath);
      }
    });
  });

  describe('#read with the strict-keys guard', () => {
    function strictConfigChain() {
      return newConfigChain({ ARCANUM_STRICT_CONFIG_KEYS: '1' });
    }

    it('throws on a key that matches no registry entry', async () => {
      await expectAsync(strictConfigChain().read(repoPath, 'foo', 'bar')).toBeRejectedWithError(
        /config key "foo\.bar" is not in shared\/lib\/config\/keys\.json/
      );
    });

    it('throws when any one of several keys is unregistered', async () => {
      await expectAsync(strictConfigChain().read(repoPath, 'git', 'merge_body_mode', 'nope')).toBeRejectedWithError(
        /"git\.nope"/
      );
    });

    it('reads an exactly registered key', async () => {
      await writeRepoConfig({ git: { merge_body_mode: 'full' } });

      await expectAsync(strictConfigChain().read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo('full');
    });

    it('reads a key matching a wildcard entry', async () => {
      await writeRepoConfig({ git: { agents: { architect: 'specific@repo' } } });

      await expectAsync(strictConfigChain().read(repoPath, 'git', 'agents.architect', 'email')).toBeResolvedTo(
        'specific@repo'
      );
    });

    it('never throws when the variable is unset', async () => {
      await expectAsync(newConfigChain().read(repoPath, 'foo', 'bar')).toBeResolvedTo(undefined);
    });

    it('never throws when the variable is set to anything but 1', async () => {
      await expectAsync(newConfigChain({ ARCANUM_STRICT_CONFIG_KEYS: 'true' }).read(repoPath, 'foo', 'bar'))
        .toBeResolvedTo(undefined);
    });

    it('does not guard #readTiers', async () => {
      const tiers = await strictConfigChain().readTiers(repoPath, 'foo', 'bar');

      expect(tiers.map(({ set }) => set)).toEqual([false, false, false]);
    });

    it('guards #readWithSource too', async () => {
      await expectAsync(strictConfigChain().readWithSource(repoPath, 'foo', 'bar')).toBeRejectedWithError(
        /"foo\.bar"/
      );
    });
  });

  describe('#readWithSource', () => {
    const localFile = () => path.join(repoPath, '.claude', 'state', 'arcanum-config.json');
    const repoFile = () => path.join(repoPath, '.claude', 'configuration', 'arcanum-repo-config.json');
    const globalFile = () => path.join(globalDir, 'arcanum-config.json');

    it('returns undefined when nothing resolves', async () => {
      await writeRepoConfig({ git: { email: null } });

      await expectAsync(newConfigChain().readWithSource(repoPath, 'git', 'email')).toBeResolvedTo(undefined);
    });

    it('reports the local tier, its file and the key', async () => {
      await writeLocalState({ git: { email: 'local@x' } });
      await writeRepoConfig({ git: { email: 'repo@x' } });

      await expectAsync(newConfigChain().readWithSource(repoPath, 'git', 'email'))
        .toBeResolvedTo({ value: 'local@x', tier: 'local', file: localFile(), key: 'email' });
    });

    it('reports the repo tier', async () => {
      await writeRepoConfig({ git: { email: 'repo@x' } });
      await writeGlobalConfig({ git: { email: 'global@x' } });

      await expectAsync(newConfigChain().readWithSource(repoPath, 'git', 'email'))
        .toBeResolvedTo({ value: 'repo@x', tier: 'repo', file: repoFile(), key: 'email' });
    });

    it('reports the global tier', async () => {
      await writeGlobalConfig({ git: { email: 'global@x' } });

      await expectAsync(newConfigChain().readWithSource(repoPath, 'git', 'email'))
        .toBeResolvedTo({ value: 'global@x', tier: 'global', origin: 'harness', file: globalFile(), key: 'email' });
    });

    it('reports the winning key as passed, a nested path included', async () => {
      await writeRepoConfig({ git: { agents: { node: 'node@x' }, email: 'generic@x' } });

      await expectAsync(newConfigChain().readWithSource(repoPath, 'git', 'agents.node', 'email'))
        .toBeResolvedTo({ value: 'node@x', tier: 'repo', file: repoFile(), key: 'agents.node' });
    });

    it('lets a generic key in a higher tier beat a specific key in a lower tier', async () => {
      await writeLocalState({ git: { email: 'generic@x' } });
      await writeGlobalConfig({ git: { agents: { node: 'node@x' } } });

      await expectAsync(newConfigChain().readWithSource(repoPath, 'git', 'agents.node', 'email'))
        .toBeResolvedTo({ value: 'generic@x', tier: 'local', file: localFile(), key: 'email' });
    });

    it('reports an explicit empty string, stopping the chain there', async () => {
      await writeRepoConfig({ git: { agents: { node: '' } } });
      await writeGlobalConfig({ git: { email: 'global@x' } });

      await expectAsync(newConfigChain().readWithSource(repoPath, 'git', 'agents.node', 'email'))
        .toBeResolvedTo({ value: '', tier: 'repo', file: repoFile(), key: 'agents.node' });
    });

    it('skips an unresolvable global tier', async () => {
      const configChain = new ConfigChain({ env: {} });

      await expectAsync(configChain.readWithSource(repoPath, 'git', 'email')).toBeResolvedTo(undefined);
    });

    it('yields an absolute file path for a relative repoPath', async () => {
      await writeRepoConfig({ git: { email: 'repo@x' } });
      const relative = path.relative(process.cwd(), repoPath);

      const result = await newConfigChain().readWithSource(relative, 'git', 'email');

      expect(result.file).toEqual(repoFile());
    });

    it('falls back to a constructor-injected repoContext when repoPath is omitted', async () => {
      await writeRepoConfig({ git: { email: 'repo@x' } });
      const repoContext = createRepoContextMock({ repoPath });
      const configChain = new ConfigChain({ env: { CLAUDE_CONFIG_DIR: globalDir }, repoContext });

      await expectAsync(configChain.readWithSource(undefined, 'git', 'email'))
        .toBeResolvedTo({ value: 'repo@x', tier: 'repo', file: repoFile(), key: 'email' });
    });
  });

  describe('#readTiers', () => {
    function localFile() {
      return path.join(repoPath, '.claude', 'state', 'arcanum-config.json');
    }

    function repoFile() {
      return path.join(repoPath, '.claude', 'configuration', 'arcanum-repo-config.json');
    }

    function globalFile() {
      return path.join(globalDir, 'arcanum-config.json');
    }

    it('reports every tier with its value when all three tiers are set', async () => {
      await writeLocalState({ git: { merge_body_mode: 'coauthors' } });
      await writeRepoConfig({ git: { merge_body_mode: 'full' } });
      await writeGlobalConfig({ git: { merge_body_mode: 'empty' } });

      await expectAsync(newConfigChain().readTiers(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo([
        { tier: 'local', file: localFile(), set: true, value: 'coauthors', allowed: true },
        { tier: 'repo', file: repoFile(), set: true, value: 'full', allowed: true },
        globalEntry(globalDir, { value: 'empty' })
      ]);
    });

    it('reports only the global tier as set when only it holds the value', async () => {
      await writeGlobalConfig({ git: { merge_body_mode: 'empty' } });

      await expectAsync(newConfigChain().readTiers(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo([
        { tier: 'local', file: localFile(), set: false, allowed: true },
        { tier: 'repo', file: repoFile(), set: false, allowed: true },
        globalEntry(globalDir, { value: 'empty' })
      ]);
    });

    it('reports every tier as unset, without a value key, when no tier is set', async () => {
      const tiers = await newConfigChain().readTiers(repoPath, 'git', 'merge_body_mode');

      expect(tiers).toEqual([
        { tier: 'local', file: localFile(), set: false, allowed: true },
        { tier: 'repo', file: repoFile(), set: false, allowed: true },
        globalEntry(globalDir)
      ]);
      tiers.forEach((tier) => expect(Object.keys(tier)).not.toContain('value'));
    });

    it('treats a null value as unset', async () => {
      await writeLocalState({ git: { merge_body_mode: null } });

      const [local] = await newConfigChain().readTiers(repoPath, 'git', 'merge_body_mode');

      expect(local).toEqual({ tier: 'local', file: localFile(), set: false, allowed: true });
    });

    it('treats an empty string as set', async () => {
      await writeLocalState({ git: { merge_body_mode: '' } });

      const [local] = await newConfigChain().readTiers(repoPath, 'git', 'merge_body_mode');

      expect(local).toEqual({ tier: 'local', file: localFile(), set: true, value: '', allowed: true });
    });

    it('treats a missing file and malformed JSON as unset', async () => {
      await mkdir(path.dirname(localFile()), { recursive: true });
      await writeFile(localFile(), '{not valid json');

      const [local, repo] = await newConfigChain().readTiers(repoPath, 'git', 'merge_body_mode');

      expect(local).toEqual({ tier: 'local', file: localFile(), set: false, allowed: true });
      expect(repo).toEqual({ tier: 'repo', file: repoFile(), set: false, allowed: true });
    });

    it('reports a null global file when neither HOME nor CLAUDE_CONFIG_DIR is set', async () => {
      const configChain = new ConfigChain({ env: {} });
      const [, , global] = await configChain.readTiers(repoPath, 'git', 'merge_body_mode');

      expect(global).toEqual(globalEntry(globalDir, { file: null }));
    });

    it('uses CLAUDE_CONFIG_DIR over HOME when both are set', async () => {
      await writeGlobalConfig({ git: { merge_body_mode: 'empty' } });

      const configChain = new ConfigChain({ env: { CLAUDE_CONFIG_DIR: globalDir, HOME: repoPath } });
      const [, , global] = await configChain.readTiers(repoPath, 'git', 'merge_body_mode');

      expect(global).toEqual(jasmine.objectContaining({
        tier: 'global', file: globalFile(), set: true, value: 'empty', origin: 'harness', allowed: true
      }));
      expect(global.sources[1].file).toEqual(path.join(repoPath, '.arcanum', 'config.json'));
    });

    it('falls back to $HOME/.claude when CLAUDE_CONFIG_DIR is unset', async () => {
      const configChain = new ConfigChain({ env: { HOME: globalDir } });
      const [, , global] = await configChain.readTiers(repoPath, 'git', 'merge_body_mode');

      expect(global.file).toEqual(path.join(globalDir, '.claude', 'arcanum-config.json'));
    });

    it('resolves a nested key and returns object/array values as subtrees', async () => {
      await writeLocalState({ a: { b: { c: { deep: [1, 2] } } } });
      await writeRepoConfig({ a: { b: { c: ['x', 'y'] } } });

      const [local, repo] = await newConfigChain().readTiers(repoPath, 'a', 'b.c');

      expect(local.value).toEqual({ deep: [1, 2] });
      expect(repo.value).toEqual(['x', 'y']);
    });

    it('yields absolute file paths for a relative repoPath', async () => {
      const relative = path.relative(process.cwd(), repoPath);
      const tiers = await newConfigChain().readTiers(relative, 'git', 'merge_body_mode');

      expect(tiers.map((tier) => tier.file)).toEqual([
        path.resolve(localFile()), path.resolve(repoFile()), path.resolve(globalFile())
      ]);
      tiers.forEach((tier) => expect(path.isAbsolute(tier.file)).toBeTrue());
    });

    it('falls back to a constructor-injected repoContext when repoPath is omitted', async () => {
      await writeLocalState({ git: { merge_body_mode: 'coauthors' } });

      const repoContext = createRepoContextMock({ repoPath });
      const configChain = new ConfigChain({ env: { CLAUDE_CONFIG_DIR: globalDir }, repoContext });
      const [local] = await configChain.readTiers(undefined, 'git', 'merge_body_mode');

      expect(local).toEqual({ tier: 'local', file: localFile(), set: true, value: 'coauthors', allowed: true });
    });
  });

  describe('tier filtering from keys.json', () => {
    const ALL = ['global', 'repo', 'local'];

    const localFile = () => path.join(repoPath, '.claude', 'state', 'arcanum-config.json');
    const repoFile = () => path.join(repoPath, '.claude', 'configuration', 'arcanum-repo-config.json');
    const globalFile = () => path.join(globalDir, 'arcanum-config.json');

    function chainWith(...keys) {
      const registry = new KeyRegistry({ format_version: 1, keys });

      return new ConfigChain({ env: { CLAUDE_CONFIG_DIR: globalDir }, registry });
    }

    describe('with a global and local key (git.safe_branch)', () => {
      it('ignores a value set only in the repo tier', async () => {
        await writeRepoConfig({ git: { safe_branch: 'origin/repo' } });

        await expectAsync(newConfigChain().read(repoPath, 'git', 'safe_branch')).toBeResolvedTo(undefined);
        await expectAsync(newConfigChain().readWithSource(repoPath, 'git', 'safe_branch')).toBeResolvedTo(undefined);
      });

      it('skips the repo value and resolves the global one when local is unset', async () => {
        await writeRepoConfig({ git: { safe_branch: 'origin/repo' } });
        await writeGlobalConfig({ git: { safe_branch: 'origin/global' } });

        await expectAsync(newConfigChain().readWithSource(repoPath, 'git', 'safe_branch'))
          .toBeResolvedTo({ value: 'origin/global', tier: 'global', origin: 'harness', file: globalFile(), key: 'safe_branch' });
      });

      it('still reports the disallowed repo tier and its value in #readTiers', async () => {
        await writeRepoConfig({ git: { safe_branch: 'origin/repo' } });
        await writeGlobalConfig({ git: { safe_branch: 'origin/global' } });

        await expectAsync(newConfigChain().readTiers(repoPath, 'git', 'safe_branch')).toBeResolvedTo([
          { tier: 'local', file: localFile(), set: false, allowed: true },
          { tier: 'repo', file: repoFile(), set: true, value: 'origin/repo', allowed: false },
          globalEntry(globalDir, { value: 'origin/global' })
        ]);
      });

      it('resolves the local value when every tier is set', async () => {
        await writeLocalState({ git: { safe_branch: 'origin/local' } });
        await writeRepoConfig({ git: { safe_branch: 'origin/repo' } });
        await writeGlobalConfig({ git: { safe_branch: 'origin/global' } });

        await expectAsync(newConfigChain().readWithSource(repoPath, 'git', 'safe_branch'))
          .toBeResolvedTo({ value: 'origin/local', tier: 'local', file: localFile(), key: 'safe_branch' });
      });
    });

    describe('with a repo and local key (auto-fix-all.ignored_check_patterns)', () => {
      it('lets the local value override the repo one', async () => {
        await writeLocalState({ 'auto-fix-all': { ignored_check_patterns: ['local'] } });
        await writeRepoConfig({ 'auto-fix-all': { ignored_check_patterns: ['repo'] } });
        await writeGlobalConfig({ 'auto-fix-all': { ignored_check_patterns: ['global'] } });

        await expectAsync(newConfigChain().readWithSource(repoPath, 'auto-fix-all', 'ignored_check_patterns'))
          .toBeResolvedTo({ value: ['local'], tier: 'local', file: localFile(), key: 'ignored_check_patterns' });
      });

      it('skips the global value and resolves the repo one when local is unset', async () => {
        await writeRepoConfig({ 'auto-fix-all': { ignored_check_patterns: ['repo'] } });
        await writeGlobalConfig({ 'auto-fix-all': { ignored_check_patterns: ['global'] } });

        await expectAsync(newConfigChain().readWithSource(repoPath, 'auto-fix-all', 'ignored_check_patterns'))
          .toBeResolvedTo({ value: ['repo'], tier: 'repo', file: repoFile(), key: 'ignored_check_patterns' });
      });

      it('resolves nothing when only the global tier is set', async () => {
        await writeGlobalConfig({ 'auto-fix-all': { ignored_check_patterns: ['global'] } });

        await expectAsync(newConfigChain().read(repoPath, 'auto-fix-all', 'ignored_check_patterns'))
          .toBeResolvedTo(undefined);
      });
    });

    describe('with a global and local workflow key (auto-fix-all.clear_context)', () => {
      it('resolves the global value when local does not set it', async () => {
        await writeGlobalConfig({ 'auto-fix-all': { clear_context: true } });

        await expectAsync(newConfigChain().readWithSource(repoPath, 'auto-fix-all', 'clear_context'))
          .toBeResolvedTo({ value: true, tier: 'global', origin: 'harness', file: globalFile(), key: 'clear_context' });
      });

      it('lets an explicit local false win over the global true', async () => {
        await writeLocalState({ 'auto-fix-all': { clear_context: false } });
        await writeGlobalConfig({ 'auto-fix-all': { clear_context: true } });

        await expectAsync(newConfigChain().readWithSource(repoPath, 'auto-fix-all', 'clear_context'))
          .toBeResolvedTo({ value: false, tier: 'local', file: localFile(), key: 'clear_context' });
      });
    });

    describe('with several keys allowing different tiers', () => {
      let configChain;

      beforeEach(() => {
        configChain = chainWith(
          { key: 'ns.specific', type: 'string', tiers: ['repo'], description: 'd' },
          { key: 'ns.generic', type: 'string', tiers: ALL, description: 'd' }
        );
      });

      it('only tries the allowed keys within a tier', async () => {
        await writeLocalState({ ns: { specific: 'specific@local', generic: 'generic@local' } });

        await expectAsync(configChain.readWithSource(repoPath, 'ns', 'specific', 'generic'))
          .toBeResolvedTo({ value: 'generic@local', tier: 'local', file: localFile(), key: 'generic' });
      });

      it('keeps the tier order, resolving a whole tier before the next one', async () => {
        await writeLocalState({ ns: { specific: 'specific@local' } });
        await writeRepoConfig({ ns: { specific: 'specific@repo', generic: 'generic@repo' } });

        await expectAsync(configChain.readWithSource(repoPath, 'ns', 'specific', 'generic'))
          .toBeResolvedTo({ value: 'specific@repo', tier: 'repo', file: repoFile(), key: 'specific' });
      });
    });

    it('does not read a tier file no key allows', async () => {
      const configChain = chainWith({ key: 'ns.only', type: 'string', tiers: ['local'], description: 'd' });

      spyOn(configChain, '_readJson').and.callThrough();
      await configChain.read(repoPath, 'ns', 'only');

      expect(configChain._readJson.calls.allArgs()).toEqual([[localFile()]]);
    });

    describe('with a wildcard key (git.agents.<agent>)', () => {
      let configChain;

      beforeEach(() => {
        configChain = chainWith({ key: 'git.agents.<agent>', type: 'string', tiers: ['global'], description: 'd' });
      });

      it('filters the tiers through the wildcard entry', async () => {
        await writeLocalState({ git: { agents: { node: 'node@local' } } });
        await writeGlobalConfig({ git: { agents: { node: 'node@global' } } });

        await expectAsync(configChain.read(repoPath, 'git', 'agents.node')).toBeResolvedTo('node@global');
      });

      it('flags the tiers in #readTiers', async () => {
        const tiers = await configChain.readTiers(repoPath, 'git', 'agents.node');

        expect(tiers.map(({ allowed }) => allowed)).toEqual([false, false, true]);
      });

      it('reads every tier with the real registry', async () => {
        const tiers = await newConfigChain().readTiers(repoPath, 'git', 'agents.node');

        expect(tiers.map(({ allowed }) => allowed)).toEqual([true, true, true]);
      });
    });

    describe('with an unknown key, outside strict mode', () => {
      it('reads every tier', async () => {
        await writeGlobalConfig({ foo: { bar: 'global' } });

        await expectAsync(newConfigChain().read(repoPath, 'foo', 'bar')).toBeResolvedTo('global');
      });

      it('leaves allowed out of #readTiers', async () => {
        await writeLocalState({ foo: { bar: 'local' } });

        await expectAsync(newConfigChain().readTiers(repoPath, 'foo', 'bar')).toBeResolvedTo([
          { tier: 'local', file: localFile(), set: true, value: 'local' },
          { tier: 'repo', file: repoFile(), set: false },
          globalEntry(globalDir, { allowed: undefined })
        ]);
      });
    });
  });

  describe('the two global files', () => {
    let home;
    let env;

    const harnessPath = () => path.join(globalDir, 'arcanum-config.json');
    const sharedPath = () => path.join(home, '.arcanum', 'config.json');
    const chain = () => new ConfigChain({ env });

    beforeEach(async () => {
      home = await createTempDir('arcanum-shared-spec-home-');
      env = { CLAUDE_CONFIG_DIR: globalDir, HOME: home };
    });

    afterEach(async () => {
      await removeTempDir(home);
    });

    async function writeRaw(file, content) {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, content);
    }

    const writeHarness = (content) => writeRaw(harnessPath(), JSON.stringify(content));
    const writeShared = (content) => writeRaw(sharedPath(), JSON.stringify(content));
    const readSource = (...keys) => chain().readWithSource(repoPath, 'git', ...keys);
    const globalTier = async (key = 'email') => (await chain().readTiers(repoPath, 'git', key))[2];

    describe('precedence across the four files', () => {
      const files = [
        { name: 'local', write: writeLocalState },
        { name: 'repo', write: writeRepoConfig },
        { name: 'harness', write: writeHarness },
        { name: 'shared', write: writeShared }
      ];

      for (let mask = 0; mask < 16; mask += 1) {
        const present = files.filter((_, index) => mask & (1 << index));
        const names = present.map(({ name }) => name);

        it(`resolves the first of [${names.join(', ')}]`, async () => {
          for (const { name, write } of present) {
            await write({ git: { email: name } });
          }

          await expectAsync(chain().read(repoPath, 'git', 'email')).toBeResolvedTo(names[0]);
        });
      }
    });

    it('reports a shared result with its origin and file', async () => {
      await writeShared({ git: { email: 'shared@x' } });

      await expectAsync(readSource('email'))
        .toBeResolvedTo({ value: 'shared@x', tier: 'global', origin: 'shared', file: sharedPath(), key: 'email' });
    });

    it('reads the shared file when CLAUDE_CONFIG_DIR is unset', async () => {
      env = { HOME: home };
      await writeShared({ git: { email: 'shared@x' } });

      await expectAsync(chain().read(repoPath, 'git', 'email')).toBeResolvedTo('shared@x');
    });

    it('tries every key in the harness file before the shared one', async () => {
      await writeHarness({ git: { email: 'generic@harness' } });
      await writeShared({ git: { agents: { node: 'node@shared' } } });

      await expectAsync(readSource('agents.node', 'email')).toBeResolvedTo(
        { value: 'generic@harness', tier: 'global', origin: 'harness', file: harnessPath(), key: 'email' }
      );
    });

    it('does not read the shared file when the harness one resolves', async () => {
      await writeHarness({ git: { email: 'harness@x' } });
      const configChain = chain();

      spyOn(configChain, '_readJson').and.callThrough();
      await configChain.read(repoPath, 'git', 'email');

      expect(configChain._readJson.calls.allArgs().flat()).not.toContain(sharedPath());
    });

    for (const [label, value] of [['an array', ['a']], ['an object', { a: 1 }]]) {
      it(`takes ${label} from one file, without merging`, async () => {
        await writeHarness({ git: { remove_coauthors: value } });
        await writeShared({ git: { remove_coauthors: Array.isArray(value) ? ['b'] : { b: 2 } } });

        await expectAsync(chain().read(repoPath, 'git', 'remove_coauthors')).toBeResolvedTo(value);
      });
    }

    for (const value of ['', false, 0, []]) {
      it(`stops at ${JSON.stringify(value)} in the harness file`, async () => {
        await writeHarness({ git: { email: value } });
        await writeShared({ git: { email: 'shared@x' } });

        await expectAsync(chain().read(repoPath, 'git', 'email')).toBeResolvedTo(value);
      });
    }

    it('falls through a null in the harness file', async () => {
      await writeHarness({ git: { email: null } });
      await writeShared({ git: { email: 'shared@x' } });

      await expectAsync(chain().read(repoPath, 'git', 'email')).toBeResolvedTo('shared@x');
    });

    for (const [label, section] of [['a string', 'x'], ['an array', ['x']]]) {
      it(`falls through ${label} on the way to the key`, async () => {
        await writeHarness({ git: { agents: section } });
        await writeShared({ git: { agents: { 0: 'shared@x' } } });

        await expectAsync(chain().read(repoPath, 'git', 'agents.0')).toBeResolvedTo('shared@x');
      });
    }

    for (const content of ['{not json', '42', 'null', '']) {
      it(`ignores a harness file holding ${JSON.stringify(content)}`, async () => {
        await writeRaw(harnessPath(), content);
        await writeShared({ git: { email: 'shared@x' } });

        await expectAsync(chain().read(repoPath, 'git', 'email')).toBeResolvedTo('shared@x');
      });
    }

    it('ignores a malformed shared file', async () => {
      await writeRaw(sharedPath(), '{not json');
      await writeHarness({ git: { email: 'harness@x' } });

      await expectAsync(chain().read(repoPath, 'git', 'email')).toBeResolvedTo('harness@x');
      await expectAsync(chain().read(repoPath, 'git', 'merge_body_mode')).toBeResolvedTo(undefined);
    });

    it('ignores an unreadable shared file (a directory in its place)', async () => {
      await mkdir(sharedPath(), { recursive: true });

      await expectAsync(chain().read(repoPath, 'git', 'email')).toBeResolvedTo(undefined);
    });

    it('creates nothing on read', async () => {
      env = { HOME: home };
      await chain().read(repoPath, 'git', 'email');
      await chain().readTiers(repoPath, 'git', 'email');

      await expectAsync(readdir(home)).toBeResolvedTo([]);
    });

    it('skips both global files when HOME and CLAUDE_CONFIG_DIR are empty', async () => {
      env = { HOME: '', CLAUDE_CONFIG_DIR: '' };

      await expectAsync(readSource('email')).toBeResolvedTo(undefined);
    });

    it('reports both sources, the harness file winning', async () => {
      await writeHarness({ git: { email: 'harness@x' } });
      await writeShared({ git: { email: 'shared@x' } });

      await expectAsync(globalTier()).toBeResolvedTo({
        tier: 'global',
        file: harnessPath(),
        set: true,
        value: 'harness@x',
        origin: 'harness',
        sources: [
          { origin: 'harness', file: harnessPath(), set: true, value: 'harness@x' },
          { origin: 'shared', file: sharedPath(), set: true, value: 'shared@x' }
        ],
        allowed: true
      });
    });

    it('reports the shared file as effective when only it sets the key', async () => {
      await writeShared({ git: { email: 'shared@x' } });

      await expectAsync(globalTier()).toBeResolvedTo({
        tier: 'global',
        file: sharedPath(),
        set: true,
        value: 'shared@x',
        origin: 'shared',
        sources: [
          { origin: 'harness', file: harnessPath(), set: false },
          { origin: 'shared', file: sharedPath(), set: true, value: 'shared@x' }
        ],
        allowed: true
      });
    });

    it('names the harness file, with no origin, when neither file sets the key', async () => {
      await expectAsync(globalTier()).toBeResolvedTo({
        tier: 'global',
        file: harnessPath(),
        set: false,
        sources: [
          { origin: 'harness', file: harnessPath(), set: false },
          { origin: 'shared', file: sharedPath(), set: false }
        ],
        allowed: true
      });
    });

    it('keeps the global tier file on the harness file', async () => {
      await writeShared({ git: { email: 'shared@x' } });

      expect(chain().tierFile(repoPath, 'global')).toEqual(harnessPath());
    });

    it('filters both global files through the key\'s tiers', async () => {
      await writeShared({ 'auto-fix-all': { ignored_check_patterns: ['shared'] } });

      await expectAsync(chain().read(repoPath, 'auto-fix-all', 'ignored_check_patterns'))
        .toBeResolvedTo(undefined);
    });
  });

  describe('#tierFile', () => {
    it('maps the local tier to the repo\'s state file', () => {
      expect(newConfigChain().tierFile(repoPath, 'local'))
        .toBe(path.resolve(repoPath, '.claude', 'state', 'arcanum-config.json'));
    });

    it('maps the repo tier to the repo\'s configuration file', () => {
      expect(newConfigChain().tierFile(repoPath, 'repo'))
        .toBe(path.resolve(repoPath, '.claude', 'configuration', 'arcanum-repo-config.json'));
    });

    it('maps the global tier to CLAUDE_CONFIG_DIR', () => {
      expect(newConfigChain().tierFile(repoPath, 'global')).toBe(path.resolve(globalDir, 'arcanum-config.json'));
    });

    it('falls back to HOME/.claude for the global tier', () => {
      const configChain = new ConfigChain({ env: { HOME: globalDir } });

      expect(configChain.tierFile(repoPath, 'global'))
        .toBe(path.resolve(globalDir, '.claude', 'arcanum-config.json'));
    });

    it('returns null for an unresolvable global tier', () => {
      expect(new ConfigChain({ env: {} }).tierFile(repoPath, 'global')).toBeNull();
    });

    it('falls back to the injected repoContext\'s repoPath', () => {
      const repoContext = createRepoContextMock({ repoPath });
      const configChain = new ConfigChain({ env: { CLAUDE_CONFIG_DIR: globalDir }, repoContext });

      expect(configChain.tierFile(undefined, 'local'))
        .toBe(path.resolve(repoPath, '.claude', 'state', 'arcanum-config.json'));
    });

    it('returns null for a repo-scoped tier with no repo path', () => {
      expect(newConfigChain().tierFile(undefined, 'repo')).toBeNull();
    });

    it('returns null for an unknown tier', () => {
      expect(newConfigChain().tierFile(repoPath, 'team')).toBeNull();
    });
  });
});
