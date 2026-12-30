import path from 'node:path';
import { harnessDir, harnessFile, sharedFile } from '../../lib/config/globalFiles.js';

describe('globalFiles', () => {
  describe('harnessDir', () => {
    it('is CLAUDE_CONFIG_DIR when set', () => {
      expect(harnessDir({ CLAUDE_CONFIG_DIR: '/config', HOME: '/home/u' })).toEqual('/config');
    });

    it('falls back to $HOME/.claude when CLAUDE_CONFIG_DIR is empty', () => {
      expect(harnessDir({ CLAUDE_CONFIG_DIR: '', HOME: '/home/u' })).toEqual(path.join('/home/u', '.claude'));
    });

    it('is null when both are unset or empty', () => {
      expect(harnessDir({})).toBeNull();
      expect(harnessDir({ CLAUDE_CONFIG_DIR: '', HOME: '' })).toBeNull();
    });
  });

  describe('harnessFile', () => {
    it('is arcanum-config.json in the harness directory', () => {
      expect(harnessFile({ CLAUDE_CONFIG_DIR: '/config' })).toEqual(path.join('/config', 'arcanum-config.json'));
    });

    it('is null when the directory is unresolved', () => {
      expect(harnessFile({})).toBeNull();
    });
  });

  describe('sharedFile', () => {
    it('is $HOME/.arcanum/config.json, whatever CLAUDE_CONFIG_DIR says', () => {
      expect(sharedFile({ CLAUDE_CONFIG_DIR: '/config', HOME: '/home/u' }))
        .toEqual(path.join('/home/u', '.arcanum', 'config.json'));
    });

    it('is null when HOME is unset or empty', () => {
      expect(sharedFile({ CLAUDE_CONFIG_DIR: '/config' })).toBeNull();
      expect(sharedFile({ HOME: '' })).toBeNull();
    });
  });

  describe('without an env argument', () => {
    let original;

    beforeEach(() => {
      original = { HOME: process.env.HOME, CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR };
      process.env.HOME = '/tmp/arcanum-spec-home';
      delete process.env.CLAUDE_CONFIG_DIR;
    });

    afterEach(() => {
      for (const [name, value] of Object.entries(original)) {
        if (value === undefined) {
          delete process.env[name];
        } else {
          process.env[name] = value;
        }
      }
    });

    it('resolves from process.env', () => {
      expect(harnessDir()).toEqual(path.join('/tmp/arcanum-spec-home', '.claude'));
      expect(harnessFile()).toEqual(path.join('/tmp/arcanum-spec-home', '.claude', 'arcanum-config.json'));
      expect(sharedFile()).toEqual(path.join('/tmp/arcanum-spec-home', '.arcanum', 'config.json'));
    });
  });
});
