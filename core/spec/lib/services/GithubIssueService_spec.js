import { readFile } from 'node:fs/promises';
import path from 'node:path';
import GithubIssueService from '../../../lib/services/GithubIssueService.js';
import IssueClientFactory from '../../../lib/utils/github/IssueClientFactory.js';
import { loadFixture, stubDeps } from '../../support/factories/githubIssue.js';
import { registerGithubIssueCreateSharedExamples } from '../../support/sharedExamples/githubIssueCreateSharedExamples.js';
import { createTempDir, removeTempDir } from '../../support/utils/tempDir.js';

describe('GithubIssueService#create', () => {
  const { getRepoPath, writeBodyFile } = registerGithubIssueCreateSharedExamples(
    (deps) => new GithubIssueService(deps)
  );

  it('falls back to `repoContext.repoPath` when no `repoPath` argument is passed', async () => {
    const repoPath = getRepoPath();
    const payload = await loadFixture('github_issue_create_success.json');
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => payload });
    const file = await writeBodyFile('the body');
    const service = new GithubIssueService({ ...stubDeps(), fetchFn, repoContext: { repoPath } });

    await service.create(undefined, 'New feature: dark mode', file);

    const written = await readFile(path.join(repoPath, 'docs/agents/issues/42-new-feature-dark-mode.md'), 'utf8');
    expect(written).toEqual('the body\n');
  });

  it('prefers an explicit `repoPath` argument over the constructor `repoContext`', async () => {
    const repoPath = getRepoPath();
    const payload = await loadFixture('github_issue_create_success.json');
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => payload });
    const file = await writeBodyFile('the body');
    const otherRepoPath = await createTempDir();

    try {
      const service = new GithubIssueService({ ...stubDeps(), fetchFn, repoContext: { repoPath: otherRepoPath } });

      await service.create(repoPath, 'New feature: dark mode', file);

      const written = await readFile(
        path.join(repoPath, 'docs/agents/issues/42-new-feature-dark-mode.md'),
        'utf8'
      );
      expect(written).toEqual('the body\n');
      await expectAsync(
        readFile(path.join(otherRepoPath, 'docs/agents/issues/42-new-feature-dark-mode.md'), 'utf8')
      ).toBeRejected();
    } finally {
      await removeTempDir(otherRepoPath);
    }
  });
});

describe('GithubIssueService#createWithLabels', () => {
  let repoPath;

  beforeEach(async () => {
    repoPath = await createTempDir();
  });

  afterEach(async () => {
    await removeTempDir(repoPath);
  });

  function newService(fetchFn, overrides = {}) {
    return new GithubIssueService({ ...stubDeps(), fetchFn, timeoutMs: 5, ...overrides });
  }

  it('creates the issue with its labels in a single POST and returns number/html_url', async () => {
    const created = { number: 42, html_url: 'https://github.com/darthjee/arcanum/issues/42', title: 'T' };
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => created });

    const result = await newService(fetchFn).createWithLabels(repoPath, {
      title: 'T', body: 'B', labels: ['Epic']
    });

    expect(fetchFn).toHaveBeenCalledOnceWith(
      'https://api.github.com/repos/darthjee/arcanum/issues',
      jasmine.objectContaining({
        method: 'POST',
        body: JSON.stringify({ title: 'T', body: 'B', labels: ['Epic'] })
      })
    );
    expect(result).toEqual({ number: 42, html_url: 'https://github.com/darthjee/arcanum/issues/42' });
  });

  it('omits labels when none are given', async () => {
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => ({ number: 1 }) });

    await newService(fetchFn).createWithLabels(repoPath, { title: 'T', body: 'B' });

    expect(fetchFn).toHaveBeenCalledWith(
      jasmine.any(String),
      jasmine.objectContaining({ body: JSON.stringify({ title: 'T', body: 'B' }) })
    );
  });

  it('never writes a local issue file', async () => {
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => ({ number: 42 }) });

    await newService(fetchFn).createWithLabels(repoPath, { title: 'T', body: 'B', labels: [] });

    await expectAsync(readFile(path.join(repoPath, 'docs/agents/issues/42-t.md'), 'utf8')).toBeRejected();
  });

  it('falls back to `repoContext.repoPath` when no `repoPath` argument is passed', async () => {
    const origin = {
      resolve: jasmine.createSpy(),
      resolveWithRef: jasmine.createSpy().and.resolveTo({ domain: 'github.com', repo: 'a/b', repoRef: 'a/b' })
    };
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: true, json: async () => ({ number: 1 }) });

    await newService(fetchFn, { origin, repoContext: { repoPath } })
      .createWithLabels(undefined, { title: 'T', body: 'B' });

    expect(origin.resolveWithRef).toHaveBeenCalledWith(repoPath);
  });

  it('rejects once, without retrying, when the request fails', async () => {
    const fetchFn = jasmine.createSpy('fetch').and.resolveTo({ ok: false });

    await expectAsync(
      newService(fetchFn).createWithLabels(repoPath, { title: 'T', body: 'B', labels: ['x'] })
    ).toBeRejectedWithError('Error: could not create issue on darthjee/arcanum');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe('GithubIssueService defaults', () => {
  it('self-builds an IssueClientFactory from its own collaborators', () => {
    const deps = { ...stubDeps(), fetchFn: jasmine.createSpy('fetch'), timeoutMs: 5, repoContext: { repoPath: '/r' } };
    const { _issueClientFactory: factory } = new GithubIssueService(deps);

    expect(factory).toBeInstanceOf(IssueClientFactory);
    expect(factory._origin).toBe(deps.origin);
    expect(factory._githubToken).toBe(deps.githubToken);
    expect(factory._fetch).toBe(deps.fetchFn);
    expect(factory._timeoutMs).toEqual(5);
    expect(factory._repoContext).toBe(deps.repoContext);
  });

  it('uses an injected issueClientFactory', async () => {
    const createIssue = jasmine.createSpy('createIssue').and.resolveTo({ number: 1, html_url: 'url' });
    const issueClient = jasmine.createSpy('issueClient').and.returnValue({ createIssue });
    const service = new GithubIssueService({ issueClientFactory: { issueClient } });

    await service.createWithLabels('/fake/repo', { title: 'T', body: 'B' });

    expect(issueClient).toHaveBeenCalledWith('/fake/repo');
  });
});
