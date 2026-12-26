import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDashboardSearchResults,
  getGitHubRepositoryCandidate,
} from '../src/utils/dashboardSearch.js';

test('searches workspace destinations by page names and aliases', () => {
  assert.deepEqual(
    getDashboardSearchResults('saved library', null).map(({ id }) => id),
    ['saved'],
  );
  assert.deepEqual(
    getDashboardSearchResults('settings', null).map(({ id }) => id),
    ['settings'],
  );
});

test('offers routes for the current repository and filters across its name and feature', () => {
  const repository = { owner: 'octocat', repo: 'Hello-World' };
  const results = getDashboardSearchResults('hello architecture', repository);

  assert.deepEqual(results.map(({ id }) => id), ['repository-architecture']);
  assert.equal(results[0].to, '/dashboard/repositories/octocat/Hello-World/architecture');
});

test('accepts GitHub URLs and owner/repository shortcuts, but not unrelated searches', () => {
  assert.equal(
    getGitHubRepositoryCandidate('octocat/Hello-World'),
    'https://github.com/octocat/Hello-World',
  );
  assert.equal(
    getGitHubRepositoryCandidate('https://github.com/octocat/Hello-World/'),
    'https://github.com/octocat/Hello-World',
  );
  assert.equal(getGitHubRepositoryCandidate('compare repositories'), null);
});
