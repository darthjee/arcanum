import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SplitFlowConfig, {
  DEFAULT_ASK_SPEC_FLOW, DEFAULT_SPEC_FLOW, SPEC_FLOWS
} from '../../../../lib/utils/config/SplitFlowConfig.js';
import ConfigChain from '../../../../../shared/lib/config/ConfigChain.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

describe('SplitFlowConfig', () => {
  let dir;
  let repoFile;
  let localFile;
  let globalFile;
  let stderr;
  let config;

  beforeEach(async () => {
    dir = await createTempDir();
    repoFile = path.join(dir, '.claude', 'configuration', 'arcanum-repo-config.json');
    localFile = path.join(dir, '.claude', 'state', 'arcanum-config.json');

    const globalDir = path.join(dir, 'global');

    await mkdir(globalDir, { recursive: true });
    globalFile = path.join(globalDir, 'arcanum-config.json');
    stderr = jasmine.createSpyObj('stderr', ['write']);
    config = new SplitFlowConfig({
      configChain: new ConfigChain({ env: { CLAUDE_CONFIG_DIR: globalDir } }),
      stderr
    });
  });

  afterEach(async () => {
    await removeTempDir(dir);
  });

  async function writeSection(file, section) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ 'arcanum-split-issue': section }));
  }

  describe('exported constants', () => {
    it('defaults spec_flow to none', () => {
      expect(DEFAULT_SPEC_FLOW).toEqual('none');
    });

    it('defaults ask_spec_flow to true', () => {
      expect(DEFAULT_ASK_SPEC_FLOW).toBeTrue();
    });

    it('lists the recognized flows in a frozen array', () => {
      expect(SPEC_FLOWS).toEqual(['specs-first', 'specs-inline', 'none']);
      expect(Object.isFrozen(SPEC_FLOWS)).toBeTrue();
    });
  });

  describe('#resolve', () => {
    it('returns the defaults when no config exists anywhere', async () => {
      expect(await config.resolve(dir)).toEqual({ specFlow: 'none', specFlowTier: 'default', askSpecFlow: true, specFlowInvalid: false });
      expect(stderr.write).not.toHaveBeenCalled();
    });

    it('treats null values as unset, without warning', async () => {
      await writeSection(repoFile, { spec_flow: null, ask_spec_flow: null });

      expect(await config.resolve(dir)).toEqual({ specFlow: 'none', specFlowTier: 'default', askSpecFlow: true, specFlowInvalid: false });
      expect(stderr.write).not.toHaveBeenCalled();
    });

    ['local', 'repo', 'global'].forEach((tier) => {
      it(`reads spec_flow from the ${tier} tier and reports it`, async () => {
        const file = { local: localFile, repo: repoFile, global: globalFile }[tier];

        await writeSection(file, { spec_flow: 'specs-first' });

        expect(await config.resolve(dir)).toEqual({ specFlow: 'specs-first', specFlowTier: tier, askSpecFlow: true, specFlowInvalid: false });
      });
    });

    it('lets the local tier beat the repo tier', async () => {
      await writeSection(repoFile, { spec_flow: 'specs-first', ask_spec_flow: true });
      await writeSection(localFile, { spec_flow: 'specs-inline', ask_spec_flow: false });

      expect(await config.resolve(dir)).toEqual({ specFlow: 'specs-inline', specFlowTier: 'local', askSpecFlow: false, specFlowInvalid: false });
    });

    it('accepts an explicitly configured none, reporting its tier', async () => {
      await writeSection(repoFile, { spec_flow: 'none' });

      expect(await config.resolve(dir)).toEqual({ specFlow: 'none', specFlowTier: 'repo', askSpecFlow: true, specFlowInvalid: false });
    });

    [
      { value: 'later', formatted: 'later' },
      { value: '', formatted: '' },
      { value: 3, formatted: '3' },
      { value: ['none'], formatted: '["none"]' }
    ].forEach(({ value, formatted }) => {
      it(`warns and falls back on spec_flow ${JSON.stringify(value)}`, async () => {
        await writeSection(repoFile, { spec_flow: value });

        expect(await config.resolve(dir)).toEqual({ specFlow: 'none', specFlowTier: 'default', askSpecFlow: true, specFlowInvalid: true });
        expect(stderr.write.calls.allArgs()).toEqual([[
          `Warning: unrecognized arcanum-split-issue.spec_flow value '${formatted}' — falling back to 'none'.\n`
        ]]);
      });
    });

    [
      { value: 'false', formatted: 'false' },
      { value: 0, formatted: '0' },
      { value: '', formatted: '' }
    ].forEach(({ value, formatted }) => {
      it(`warns and asks the question on ask_spec_flow ${JSON.stringify(value)}`, async () => {
        await writeSection(repoFile, { ask_spec_flow: value });

        expect((await config.resolve(dir)).askSpecFlow).toBeTrue();
        expect(stderr.write.calls.allArgs()).toEqual([[
          `Warning: unrecognized arcanum-split-issue.ask_spec_flow value '${formatted}' — falling back to 'true'.\n`
        ]]);
      });
    });

    it('flags only an unrecognized spec_flow as invalid, not an unset or valid one', async () => {
      expect((await config.resolve(dir)).specFlowInvalid).toBeFalse();

      await writeSection(repoFile, { spec_flow: 'specs-first' });
      expect((await config.resolve(dir)).specFlowInvalid).toBeFalse();

      await writeSection(repoFile, { spec_flow: 'later' });
      expect((await config.resolve(dir)).specFlowInvalid).toBeTrue();
    });

    it('does not flag an invalid ask_spec_flow as an invalid spec_flow', async () => {
      await writeSection(repoFile, { ask_spec_flow: 'false' });

      expect((await config.resolve(dir)).specFlowInvalid).toBeFalse();
    });

    it('returns ask_spec_flow false with spec_flow unset', async () => {
      await writeSection(repoFile, { ask_spec_flow: false });

      expect(await config.resolve(dir)).toEqual({ specFlow: 'none', specFlowTier: 'default', askSpecFlow: false, specFlowInvalid: false });
    });
  });
});
