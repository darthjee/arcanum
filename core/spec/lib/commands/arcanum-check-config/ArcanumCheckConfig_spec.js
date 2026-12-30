import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumCheckConfig from '../../../../lib/commands/arcanum-check-config/ArcanumCheckConfig.js';
import ConfigChain from '../../../../../shared/lib/config/ConfigChain.js';
import { createRepoContextMock } from '../../../support/factories/repoContextFactory.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

describe('ArcanumCheckConfig', () => {
  let repoPath;
  let globalDir;
  let localFile;
  let repoFile;
  let globalFile;
  let homeDir;
  let sharedConfigFile;

  beforeEach(async () => {
    homeDir = await createTempDir('arcanum-core-spec-home-');
    sharedConfigFile = path.join(homeDir, '.arcanum', 'config.json');
    repoPath = await createTempDir();
    globalDir = await createTempDir('arcanum-core-spec-global-');
    localFile = path.join(repoPath, '.claude', 'state', 'arcanum-config.json');
    repoFile = path.join(repoPath, '.claude', 'configuration', 'arcanum-repo-config.json');
    globalFile = path.join(globalDir, 'arcanum-config.json');
  });

  afterEach(async () => {
    await removeTempDir(repoPath);
    await removeTempDir(globalDir);
    await removeTempDir(homeDir);
  });

  function holding(file, value) {
    return value === undefined ? { file, set: false } : { file, set: true, value };
  }

  function globalEntry(effective, harness, shared) {
    return { ...effective, sources: { harness, shared } };
  }

  function harnessOnly(value) {
    return globalEntry(holding(globalFile, value), holding(globalFile, value), holding(sharedConfigFile));
  }

  function unresolvedGlobal() {
    return globalEntry(holding(null), holding(null), holding(null));
  }

  async function writeJson(file, content) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(content));
  }

  function newCommand(env = { CLAUDE_CONFIG_DIR: globalDir, HOME: homeDir }) {
    const repoContext = createRepoContextMock({ repoPath });

    return new ArcanumCheckConfig(repoContext, { configChain: new ConfigChain({ env, repoContext }) });
  }

  function render(result) {
    return `${JSON.stringify(result, null, 2)}\n`;
  }

  describe('#run', () => {
    it('reports a shadowed global tier and resolves from the repo tier', async () => {
      await writeJson(repoFile, { git: { authors: ['repo@x.com'] } });
      await writeJson(globalFile, { git: { authors: ['global@x.com'] } });

      await expectAsync(newCommand().run('git.authors')).toBeResolvedTo(render({
        key: 'git.authors',
        local: { file: localFile, set: false },
        repo: { file: repoFile, set: true, value: ['repo@x.com'] },
        global: harnessOnly(['global@x.com']),
        final: { value: ['repo@x.com'], source: 'repo' }
      }));
    });

    it('resolves from the local tier when only it is set', async () => {
      await writeJson(localFile, { engine: { mode: 'native' } });

      await expectAsync(newCommand().run('engine.mode')).toBeResolvedTo(render({
        key: 'engine.mode',
        local: { file: localFile, set: true, value: 'native' },
        repo: { file: repoFile, set: false },
        global: harnessOnly(),
        final: { value: 'native', source: 'local' }
      }));
    });

    it('reports a null final value and source when no tier is set', async () => {
      await expectAsync(newCommand().run('engine.mode')).toBeResolvedTo(render({
        key: 'engine.mode',
        local: { file: localFile, set: false },
        repo: { file: repoFile, set: false },
        global: harnessOnly(),
        final: { value: null, source: null }
      }));
    });

    it('lets an empty string in the local tier win over a set repo tier', async () => {
      await writeJson(localFile, { git: { merge_body_mode: '' } });
      await writeJson(repoFile, { git: { merge_body_mode: 'full' } });

      await expectAsync(newCommand().run('git.merge_body_mode')).toBeResolvedTo(render({
        key: 'git.merge_body_mode',
        local: { file: localFile, set: true, value: '' },
        repo: { file: repoFile, set: true, value: 'full' },
        global: harnessOnly(),
        final: { value: '', source: 'local' }
      }));
    });

    it('emits object and array values as subtrees and scalars as scalars', async () => {
      await writeJson(localFile, { a: { b: { c: { deep: [1, { e: true }] } } } });
      await writeJson(repoFile, { a: { b: { c: 42 } } });

      await expectAsync(newCommand().run('a.b.c')).toBeResolvedTo(render({
        key: 'a.b.c',
        local: { file: localFile, set: true, value: { deep: [1, { e: true }] } },
        repo: { file: repoFile, set: true, value: 42 },
        global: harnessOnly(),
        final: { value: { deep: [1, { e: true }] }, source: 'local' }
      }));
    });

    it('marks a disallowed tier as ignored and resolves from an allowed one past it', async () => {
      await writeJson(repoFile, { git: { safe_branch: 'origin/repo' } });
      await writeJson(globalFile, { git: { safe_branch: 'origin/global' } });

      await expectAsync(newCommand().run('git.safe_branch')).toBeResolvedTo(render({
        key: 'git.safe_branch',
        local: { file: localFile, set: false },
        repo: { file: repoFile, set: true, value: 'origin/repo', allowed: false, ignored: 'tier not allowed' },
        global: harnessOnly('origin/global'),
        final: { value: 'origin/global', source: 'global', origin: 'harness' }
      }));
    });

    it('resolves to null when only disallowed tiers are set', async () => {
      await writeJson(repoFile, { git: { safe_branch: 'origin/repo' } });

      await expectAsync(newCommand().run('git.safe_branch')).toBeResolvedTo(render({
        key: 'git.safe_branch',
        local: { file: localFile, set: false },
        repo: { file: repoFile, set: true, value: 'origin/repo', allowed: false, ignored: 'tier not allowed' },
        global: harnessOnly(),
        final: { value: null, source: null }
      }));
    });

    it('marks an unset disallowed tier too', async () => {
      await writeJson(repoFile, { 'auto-fix-all': { ignored_check_patterns: ['^repo'] } });

      await expectAsync(newCommand().run('auto-fix-all.ignored_check_patterns')).toBeResolvedTo(render({
        key: 'auto-fix-all.ignored_check_patterns',
        local: { file: localFile, set: false },
        repo: { file: repoFile, set: true, value: ['^repo'] },
        global: { ...harnessOnly(), allowed: false, ignored: 'tier not allowed' },
        final: { value: ['^repo'], source: 'repo' }
      }));
    });

    it('adds no markers for a key allowed in every tier', async () => {
      await writeJson(repoFile, { git: { agents: { node: 'repo@x.com' } } });
      await writeJson(globalFile, { git: { agents: { node: 'global@x.com' } } });

      await expectAsync(newCommand().run('git.agents.node')).toBeResolvedTo(render({
        key: 'git.agents.node',
        local: { file: localFile, set: false },
        repo: { file: repoFile, set: true, value: 'repo@x.com' },
        global: harnessOnly('global@x.com'),
        final: { value: 'repo@x.com', source: 'repo' }
      }));
    });

    it('adds no markers for a non-leaf key with no registry entry', async () => {
      await writeJson(globalFile, { git: { agents: { node: 'global@x.com' } } });

      await expectAsync(newCommand().run('git.agents')).toBeResolvedTo(render({
        key: 'git.agents',
        local: { file: localFile, set: false },
        repo: { file: repoFile, set: false },
        global: harnessOnly({ node: 'global@x.com' }),
        final: { value: { node: 'global@x.com' }, source: 'global', origin: 'harness' }
      }));
    });

    it('reports a null global file when neither HOME nor CLAUDE_CONFIG_DIR is set', async () => {
      await expectAsync(newCommand({}).run('engine.mode')).toBeResolvedTo(render({
        key: 'engine.mode',
        local: { file: localFile, set: false },
        repo: { file: repoFile, set: false },
        global: unresolvedGlobal(),
        final: { value: null, source: null }
      }));
    });

    it('never emits a value key for an unset tier', async () => {
      const output = JSON.parse(await newCommand().run('engine.mode'));

      expect(Object.keys(output)).toEqual(['key', 'local', 'repo', 'global', 'final']);
      expect(Object.keys(output.local)).toEqual(['file', 'set']);
    });

    it('builds its default ConfigChain from the repo context', async () => {
      await writeJson(localFile, { engine: { mode: 'native' } });

      const command = new ArcanumCheckConfig(createRepoContextMock({ repoPath }));
      const output = JSON.parse(await command.run('engine.mode'));

      expect(output.final).toEqual({ value: 'native', source: 'local' });
    });

    it('resolves from the shared file when the harness file does not define the key', async () => {
      await writeJson(globalFile, { engine: { mode: null } });
      await writeJson(sharedConfigFile, { engine: { mode: 'native' } });

      await expectAsync(newCommand().run('engine.mode')).toBeResolvedTo(render({
        key: 'engine.mode',
        local: holding(localFile),
        repo: holding(repoFile),
        global: globalEntry(
          holding(sharedConfigFile, 'native'), holding(globalFile), holding(sharedConfigFile, 'native')
        ),
        final: { value: 'native', source: 'global', origin: 'shared' }
      }));
    });

    it('reports both global files, unmerged, when both define the key', async () => {
      await writeJson(globalFile, { git: { authors: ['harness@x.com'] } });
      await writeJson(sharedConfigFile, { git: { authors: ['shared@x.com'] } });

      await expectAsync(newCommand().run('git.authors')).toBeResolvedTo(render({
        key: 'git.authors',
        local: holding(localFile),
        repo: holding(repoFile),
        global: globalEntry(
          holding(globalFile, ['harness@x.com']),
          holding(globalFile, ['harness@x.com']),
          holding(sharedConfigFile, ['shared@x.com'])
        ),
        final: { value: ['harness@x.com'], source: 'global', origin: 'harness' }
      }));
    });

    it('omits origin from final when a repo tier wins over the shared file', async () => {
      await writeJson(repoFile, { engine: { mode: 'shell' } });
      await writeJson(sharedConfigFile, { engine: { mode: 'native' } });

      const output = JSON.parse(await newCommand().run('engine.mode'));

      expect(output.final).toEqual({ value: 'shell', source: 'repo' });
    });

    it('marks a disallowed global tier set only in the shared file', async () => {
      await writeJson(sharedConfigFile, { 'auto-fix-all': { ignored_check_patterns: ['^shared'] } });

      const output = JSON.parse(await newCommand().run('auto-fix-all.ignored_check_patterns'));

      expect(output.global.allowed).toBeFalse();
      expect(output.global.sources.shared).toEqual(holding(sharedConfigFile, ['^shared']));
      expect(output.final).toEqual({ value: null, source: null });
    });

    [undefined, ''].forEach((key) => {
      it(`throws the usage error for a ${JSON.stringify(key)} key`, async () => {
        await expectAsync(newCommand().run(key)).toBeRejectedWithError(
          'Usage: /arcanum-check-config <namespace.key[.sub...]>'
        );
      });
    });

    ['git', 'git.', '.x', 'a..b'].forEach((key) => {
      it(`rejects the malformed key '${key}'`, async () => {
        await expectAsync(newCommand().run(key)).toBeRejectedWithError(
          `invalid key '${key}': expected <namespace.key[.sub...]>`
        );
      });
    });
  });
});
