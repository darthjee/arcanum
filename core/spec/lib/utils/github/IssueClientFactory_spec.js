import GithubToken from '../../../../lib/utils/github/GithubToken.js';
import IssueClientFactory from '../../../../lib/utils/github/IssueClientFactory.js';

describe('IssueClientFactory defaults', () => {
  it('self-builds a GithubToken carrying the constructor repoContext when none is injected', () => {
    const repoContext = { repoPath: '/fake/repo' };
    const factory = new IssueClientFactory({ repoContext });

    expect(factory._githubToken).toBeInstanceOf(GithubToken);
    expect(factory._githubToken._repoContext).toBe(repoContext);
  });

  it('forwards the injected execFileAsync into the self-built default GithubToken', async () => {
    const calls = [];
    const execFileAsync = jasmine.createSpy('execFileAsync').and.callFake((file, args, options) => {
      calls.push({ args, options });

      if (args[0] === 'config' && args[1] === 'user.ghuser') {
        return Promise.reject(new Error('not set'));
      }

      if (args.join(' ') === 'auth token') {
        return Promise.resolve({ stdout: 'self-built-token\n', stderr: '' });
      }

      return Promise.reject(new Error('unexpected call'));
    });
    const repoContext = { repoPath: '/fake/repo' };
    const factory = new IssueClientFactory({ repoContext, execFileAsync });

    await expectAsync(factory._githubToken.get()).toBeResolvedTo('self-built-token');

    const configCall = calls.find(({ args }) => args.join(' ') === 'config user.ghuser');
    expect(configCall.options).toEqual({ cwd: '/fake/repo' });
  });

  it('does not forward execFileAsync into an explicitly injected githubToken', () => {
    const githubToken = { get: jasmine.createSpy() };
    const execFileAsync = jasmine.createSpy('execFileAsync');
    const factory = new IssueClientFactory({ githubToken, execFileAsync });

    expect(factory._githubToken).toBe(githubToken);
  });
});

describe('IssueClientFactory#issueClient', () => {
  it('builds an IssueClient whose context resolves origin/token against the given repoPath', async () => {
    const origin = {
      resolve: jasmine.createSpy(),
      resolveWithRef: jasmine.createSpy().and.resolveTo({ domain: 'github.com', repo: 'a/b', repoRef: 'a/b' })
    };
    const githubToken = { get: jasmine.createSpy().and.resolveTo('fake-token') };
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => ({}) });
    const factory = new IssueClientFactory({ origin, githubToken, fetchFn });

    await factory.issueClient('/fake/repo').getIssue('7');

    expect(origin.resolveWithRef).toHaveBeenCalledWith('/fake/repo');
    expect(githubToken.get).toHaveBeenCalledWith('/fake/repo');
    expect(fetchFn).toHaveBeenCalledWith(
      'https://api.github.com/repos/a/b/issues/7',
      jasmine.objectContaining({ headers: { Authorization: 'Bearer fake-token' } })
    );
  });

  it('falls back to `repoContext.repoPath` when no `repoPath` argument is passed', async () => {
    const origin = {
      resolve: jasmine.createSpy(),
      resolveWithRef: jasmine.createSpy().and.resolveTo({ domain: 'github.com', repo: 'a/b', repoRef: 'a/b' })
    };
    const githubToken = { get: jasmine.createSpy().and.resolveTo('fake-token') };
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => ({}) });
    const factory = new IssueClientFactory({
      origin,
      githubToken,
      fetchFn,
      repoContext: { repoPath: '/fake/repo' }
    });

    await factory.issueClient().getIssue('7');

    expect(origin.resolveWithRef).toHaveBeenCalledWith('/fake/repo');
    expect(githubToken.get).toHaveBeenCalledWith('/fake/repo');
  });

  it('prefers an explicit `repoPath` argument over the constructor `repoContext`', async () => {
    const origin = {
      resolve: jasmine.createSpy(),
      resolveWithRef: jasmine.createSpy().and.resolveTo({ domain: 'github.com', repo: 'a/b', repoRef: 'a/b' })
    };
    const githubToken = { get: jasmine.createSpy().and.resolveTo('fake-token') };
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => ({}) });
    const factory = new IssueClientFactory({
      origin,
      githubToken,
      fetchFn,
      repoContext: { repoPath: '/fake/repo' }
    });

    await factory.issueClient('/other/repo').getIssue('7');

    expect(origin.resolveWithRef).toHaveBeenCalledWith('/other/repo');
    expect(githubToken.get).toHaveBeenCalledWith('/other/repo');
  });
});
