import { reportGlobalWrite } from '../../../../lib/utils/config/reportGlobalWrite.js';
import ConfigError from '../../../../../shared/lib/config/ConfigError.js';

describe('reportGlobalWrite', () => {
  beforeEach(() => {
    spyOn(process.stderr, 'write');
  });

  const failing = (error) => () => Promise.reject(error);
  const fsError = (code, path) => Object.assign(new Error(code), { code, path });

  it('returns the result and names the written file', async () => {
    const result = { changed: true, file: '/f.json', skipped: null };

    await expectAsync(reportGlobalWrite('ns.k', async () => result)).toBeResolvedTo(result);
    expect(process.stderr.write).toHaveBeenCalledOnceWith('arcanum: wrote ns.k to /f.json\n');
  });

  it('reports a write refused inside a container', async () => {
    const result = { changed: false, file: null, origin: null, skipped: 'container' };

    await expectAsync(reportGlobalWrite('ns.k', async () => result)).toBeResolvedTo(result);
    expect(process.stderr.write).toHaveBeenCalledOnceWith(
      'Warning: global config files are read-only inside a container — \'ns.k\' was not written.\n'
    );
  });

  ['MALFORMED', 'NOT_AN_OBJECT'].forEach((code) => {
    it(`reports a ${code} refusal as a malformed file`, async () => {
      const write = failing(new ConfigError(code, 'boom', { file: '/f.json' }));

      await expectAsync(reportGlobalWrite('ns.k', write)).toBeResolvedTo(null);
      expect(process.stderr.write).toHaveBeenCalledOnceWith(
        'Warning: /f.json is malformed — \'ns.k\' was not written.\n'
      );
    });
  });

  [
    ['an UNWRITABLE refusal', new ConfigError('UNWRITABLE', 'boom', { file: '/f.json' })],
    ['an EACCES on the lock file', fsError('EACCES', '/f.json.lock')],
    ['an EROFS on the temporary file', fsError('EROFS', '/f.json.tmp')]
  ].forEach(([name, error]) => {
    it(`reports ${name} as an unwritable directory`, async () => {
      await expectAsync(reportGlobalWrite('ns.k', failing(error))).toBeResolvedTo(null);
      expect(process.stderr.write).toHaveBeenCalledOnceWith(
        'Warning: could not create the global config directory for /f.json — \'ns.k\' was not written.\n'
      );
    });
  });

  it('propagates any other failure, reporting nothing', async () => {
    const error = fsError('ENOSPC', '/f.json.tmp');

    await expectAsync(reportGlobalWrite('ns.k', failing(error))).toBeRejectedWith(error);
    expect(process.stderr.write).not.toHaveBeenCalled();
  });
});
