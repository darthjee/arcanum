import path from 'node:path';
import { harnessDir, harnessFile, inContainer, sharedFile } from '../../lib/config/globalFiles.js';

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

  describe('inContainer', () => {
    it('is true only for ARCANUM_IN_DOCKER=1', () => {
      expect(inContainer({ ARCANUM_IN_DOCKER: '1' })).toBeTrue();
      expect(inContainer({ ARCANUM_IN_DOCKER: '0' })).toBeFalse();
      expect(inContainer({ ARCANUM_IN_DOCKER: '' })).toBeFalse();
      expect(inContainer({})).toBeFalse();
    });
  });

  describe('outside a container', () => {
    it('ignores ARCANUM_HOST_HOME', () => {
      const env = { HOME: '/home/u', ARCANUM_HOST_HOME: '/host/u' };

      expect(harnessDir(env)).toEqual(path.join('/home/u', '.claude'));
      expect(sharedFile(env)).toEqual(path.join('/home/u', '.arcanum', 'config.json'));
      expect(sharedFile({ ARCANUM_HOST_HOME: '/host/u' })).toBeNull();
    });
  });

  describe('inside a container', () => {
    const container = { ARCANUM_IN_DOCKER: '1', HOME: '/container/home' };

    for (const [name, dir] of [['with', '/config'], ['without', undefined]]) {
      for (const [hostName, hostHome] of [['with', '/host/u'], ['without', undefined]]) {
        it(`resolves ${name} a harness file and ${hostName} a shared file`, () => {
          const env = { ...container, CLAUDE_CONFIG_DIR: dir, ARCANUM_HOST_HOME: hostHome };

          expect(harnessFile(env)).toEqual(dir ? path.join(dir, 'arcanum-config.json') : null);
          expect(sharedFile(env)).toEqual(hostHome ? path.join(hostHome, '.arcanum', 'config.json') : null);
        });
      }
    }

    it('treats empty variables as unset, never using HOME', () => {
      const env = { ...container, CLAUDE_CONFIG_DIR: '', ARCANUM_HOST_HOME: '' };

      expect(harnessDir(env)).toBeNull();
      expect(sharedFile(env)).toBeNull();
    });
  });

  describe('without an env argument', () => {
    let original;

    beforeEach(() => {
      original = {
        HOME: process.env.HOME,
        CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR,
        ARCANUM_IN_DOCKER: process.env.ARCANUM_IN_DOCKER
      };
      process.env.HOME = '/tmp/arcanum-spec-home';
      delete process.env.CLAUDE_CONFIG_DIR;
      delete process.env.ARCANUM_IN_DOCKER;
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
