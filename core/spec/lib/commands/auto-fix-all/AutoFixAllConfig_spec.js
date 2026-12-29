import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import AutoFixAllConfig from '../../../../lib/commands/auto-fix-all/AutoFixAllConfig.js';
import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import ConfigChain from '../../../../../shared/lib/config/ConfigChain.js';
import Lock from '../../../../../shared/lib/file/Lock.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

describe('AutoFixAllConfig', () => {
  let dir;
  let newFile;
  let stateFile;
  let legacyFile;

  beforeEach(async () => {
    dir = await createTempDir();
    newFile = path.join(dir, '.claude', 'configuration', 'arcanum-repo-config.json');
    stateFile = path.join(dir, '.claude', 'state', 'arcanum-config.json');
    legacyFile = path.join(dir, '.claude', 'configuration', 'auto-fix-all.json');
  });

  afterEach(async () => {
    await removeTempDir(dir);
  });

  async function writeJson(file, content) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(content));
  }

  // Isolated from the real global config file, which now takes effect
  // for clear_context/finish_on_empty_queue.
  function newConfig({ lock } = {}) {
    return new AutoFixAllConfig({
      lock: lock || new Lock({ sleepMs: 5 }),
      configChain: new ConfigChain({ env: { ...process.env, HOME: path.join(dir, 'home'), CLAUDE_CONFIG_DIR: '' } })
    });
  }

  describe('#get', () => {
    it('returns the value present in the new file', async () => {
      await writeJson(newFile, { 'auto-fix-all': { auto_merge: true } });

      const config = newConfig();

      await expectAsync(config.get(dir, 'auto_merge')).toBeResolvedTo('true\n');
    });

    it('ignores a legacy auto-fix-all.json that is present when the new file is missing the key', async () => {
      await writeJson(newFile, { 'auto-fix-all': { other: false } });
      await writeJson(legacyFile, { auto_merge: true });

      const config = newConfig();

      await expectAsync(config.get(dir, 'auto_merge')).toBeResolvedTo('false\n');
    });

    it('ignores a legacy auto-fix-all.json that is present when the new file is missing entirely', async () => {
      await writeJson(legacyFile, { auto_merge: true });

      const config = newConfig();

      await expectAsync(config.get(dir, 'auto_merge')).toBeResolvedTo('false\n');
    });

    it('defaults to "false" when absent', async () => {
      const config = newConfig();

      await expectAsync(config.get(dir, 'auto_merge')).toBeResolvedTo('false\n');
    });

    it('ignores a legacy auto-fix-all.json that is present for clear_context/finish_on_empty_queue', async () => {
      await writeJson(legacyFile, { clear_context: true });

      const config = newConfig();

      await expectAsync(config.get(dir, 'clear_context')).toBeResolvedTo('false\n');
    });

    describe('for the local/global state keys (read through ConfigChain)', () => {
      let globalFile;
      let config;

      beforeEach(() => {
        const home = path.join(dir, 'home');

        globalFile = path.join(home, '.claude', 'arcanum-config.json');
        config = new AutoFixAllConfig({
          lock: new Lock({ sleepMs: 5 }),
          configChain: new ConfigChain({ env: { ...process.env, HOME: home, CLAUDE_CONFIG_DIR: '' } })
        });
      });

      it('ignores finish_on_empty_queue set only in the repo config', async () => {
        await writeJson(newFile, { 'auto-fix-all': { finish_on_empty_queue: true } });

        await expectAsync(config.get(dir, 'finish_on_empty_queue')).toBeResolvedTo('false\n');
      });

      it('reads finish_on_empty_queue set only in the global config', async () => {
        await writeJson(globalFile, { 'auto-fix-all': { finish_on_empty_queue: true } });

        await expectAsync(config.get(dir, 'finish_on_empty_queue')).toBeResolvedTo('true\n');
      });

      it('lets a local finish_on_empty_queue override the global one', async () => {
        await writeJson(stateFile, { 'auto-fix-all': { finish_on_empty_queue: false } });
        await writeJson(globalFile, { 'auto-fix-all': { finish_on_empty_queue: true } });

        await expectAsync(config.get(dir, 'finish_on_empty_queue')).toBeResolvedTo('false\n');
      });

      it('reads finish_on_empty_queue set locally', async () => {
        await writeJson(stateFile, { 'auto-fix-all': { finish_on_empty_queue: true } });

        await expectAsync(config.get(dir, 'finish_on_empty_queue')).toBeResolvedTo('true\n');
      });

      it('lets an explicit local null fall through to the default', async () => {
        await writeJson(stateFile, { 'auto-fix-all': { clear_context: null } });

        await expectAsync(config.get(dir, 'clear_context')).toBeResolvedTo('false\n');
      });

      it('stops at an explicit local false', async () => {
        await writeJson(stateFile, { 'auto-fix-all': { clear_context: false } });
        await writeJson(newFile, { 'auto-fix-all': { clear_context: true } });

        await expectAsync(config.get(dir, 'clear_context')).toBeResolvedTo('false\n');
      });
    });
  });

  describe('#isEnabled', () => {
    it('resolves with no thrown error when the resolved value is "true"', async () => {
      await writeJson(newFile, { 'auto-fix-all': { auto_merge: true } });

      const config = newConfig();

      await expectAsync(config.isEnabled(dir, 'auto_merge')).toBeResolved();
    });

    it('rejects with a DispatchFailure (stdout "", exit code 1) when the resolved value is "false"', async () => {
      await writeJson(newFile, { 'auto-fix-all': { auto_merge: false } });

      const config = newConfig();
      const thrown = await captureRejection(config.isEnabled(dir, 'auto_merge'));

      expect(thrown).toBeInstanceOf(DispatchFailure);
      expect(thrown.stdout).toEqual('');
      expect(thrown.exitCode).toEqual(1);
    });

    it('rejects with a DispatchFailure when the value is absent everywhere', async () => {
      const config = newConfig();
      const thrown = await captureRejection(config.isEnabled(dir, 'auto_merge'));

      expect(thrown).toBeInstanceOf(DispatchFailure);
      expect(thrown.stdout).toEqual('');
      expect(thrown.exitCode).toEqual(1);
    });

    it('ignores a legacy auto-fix-all.json that is present, rejecting with a DispatchFailure', async () => {
      await writeJson(legacyFile, { auto_merge: true });

      const config = newConfig();
      const thrown = await captureRejection(config.isEnabled(dir, 'auto_merge'));

      expect(thrown).toBeInstanceOf(DispatchFailure);
      expect(thrown.stdout).toEqual('');
      expect(thrown.exitCode).toEqual(1);
    });
  });

});
