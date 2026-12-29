import AutoFixAllCheckoutFromMain from '../../../../lib/commands/auto-fix-all/AutoFixAllCheckoutFromMain.js';

const USAGE = 'Usage: checkout_from_main.sh <repo_path> <id> [--if-exists]';

describe('AutoFixAllCheckoutFromMain', () => {
  describe('#run (stubbed collaborators)', () => {
    it('rejects with the Usage error when repoPath is missing, before any git call', async () => {
      const execFileSpy = jasmine.createSpy('execFileAsync');
      const checkoutFromMain = new AutoFixAllCheckoutFromMain({ repoPath: '' }, { execFileAsync: execFileSpy });

      await expectAsync(checkoutFromMain.run('42')).toBeRejectedWithError(USAGE);
      expect(execFileSpy).not.toHaveBeenCalled();
    });

    it('rejects with the Usage error when id is missing, before any git call', async () => {
      const execFileSpy = jasmine.createSpy('execFileAsync');
      const checkoutFromMain = new AutoFixAllCheckoutFromMain(
        { repoPath: '/repo' },
        { execFileAsync: execFileSpy }
      );

      await expectAsync(checkoutFromMain.run('')).toBeRejectedWithError(USAGE);
      expect(execFileSpy).not.toHaveBeenCalled();
    });

    [
      ['an unknown flag', ['--force']],
      ['--if-exists followed by another argument', ['--if-exists', 'extra']],
      ['two --if-exists flags', ['--if-exists', '--if-exists']]
    ].forEach(([title, flags]) => {
      it(`rejects with the Usage error for ${title}, before any git call`, async () => {
        const execFileSpy = jasmine.createSpy('execFileAsync');
        const checkoutFromMain = new AutoFixAllCheckoutFromMain(
          { repoPath: '/repo' },
          { execFileAsync: execFileSpy }
        );

        await expectAsync(checkoutFromMain.run('42', ...flags)).toBeRejectedWithError(USAGE);
        expect(execFileSpy).not.toHaveBeenCalled();
      });
    });

    it('with --if-exists, fetches first and checks nothing out when the branch is absent', async () => {
      const execFileSpy = jasmine.createSpy('execFileAsync').and.callFake((file, args) => {
        if (args[0] === 'show-ref') {
          return Promise.reject(Object.assign(new Error('not found'), { code: 1 }));
        }

        return Promise.resolve({ stdout: '', stderr: '' });
      });
      const checkoutFromMain = new AutoFixAllCheckoutFromMain(
        { repoPath: '/repo' },
        { execFileAsync: execFileSpy }
      );

      await expectAsync(checkoutFromMain.run('42', '--if-exists')).toBeResolvedTo('BRANCH=issue-42\nSTATUS=absent\n');

      const commands = execFileSpy.calls.allArgs().map(([, args]) => args.join(' '));

      expect(commands).toEqual([
        'fetch origin main',
        'fetch origin issue-42',
        'show-ref --verify --quiet refs/heads/issue-42',
        'show-ref --verify --quiet refs/remotes/origin/issue-42'
      ]);
    });

    it('tolerates a missing-remote-ref fetch failure and proceeds', async () => {
      const missingRefError = Object.assign(new Error('fetch failed'), {
        stderr: 'fatal: couldn\'t find remote ref main\n'
      });
      const execFileSpy = jasmine.createSpy('execFileAsync').and.callFake((file, args) => {
        if (args[0] === 'fetch' && args[2] === 'main') {
          return Promise.reject(missingRefError);
        }

        if (args[0] === 'show-ref') {
          return Promise.reject(Object.assign(new Error('not found'), { code: 1 }));
        }

        return Promise.resolve({ stdout: '', stderr: '' });
      });
      const checkoutFromMain = new AutoFixAllCheckoutFromMain(
        { repoPath: '/repo' },
        { execFileAsync: execFileSpy }
      );

      await expectAsync(checkoutFromMain.run('42')).toBeResolvedTo('BRANCH=issue-42\nSTATUS=ok\n');
    });

    it('rejects with the shell-matching message on a non-tolerated main-fetch failure', async () => {
      const fetchError = Object.assign(new Error('fetch failed'), { stderr: 'fatal: unable to access remote\n' });
      const execFileSpy = jasmine.createSpy('execFileAsync').and.callFake((file, args) => {
        if (args[0] === 'fetch' && args[2] === 'main') {
          return Promise.reject(fetchError);
        }

        return Promise.resolve({ stdout: '', stderr: '' });
      });
      const checkoutFromMain = new AutoFixAllCheckoutFromMain(
        { repoPath: '/repo' },
        { execFileAsync: execFileSpy }
      );

      await expectAsync(checkoutFromMain.run('42')).toBeRejectedWithError(
        'Error: git fetch origin main failed: fatal: unable to access remote'
      );
    });

    it('rejects with the shell-matching message on a non-tolerated branch-fetch failure', async () => {
      const fetchError = Object.assign(new Error('fetch failed'), { stderr: 'fatal: unable to access remote\n' });
      const execFileSpy = jasmine.createSpy('execFileAsync').and.callFake((file, args) => {
        if (args[0] === 'fetch' && args[2] === 'main') {
          return Promise.resolve({ stdout: '', stderr: '' });
        }

        if (args[0] === 'fetch' && args[2] === 'issue-42') {
          return Promise.reject(fetchError);
        }

        return Promise.resolve({ stdout: '', stderr: '' });
      });
      const checkoutFromMain = new AutoFixAllCheckoutFromMain(
        { repoPath: '/repo' },
        { execFileAsync: execFileSpy }
      );

      await expectAsync(checkoutFromMain.run('42')).toBeRejectedWithError(
        'Error: git fetch origin issue-42 failed: fatal: unable to access remote'
      );
    });
  });

});
