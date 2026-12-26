import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeGitTreeResponse } from '../src/services/analysis/architectureTree.js';

const repository = {
  fullName: 'octocat/Hello-World',
  htmlUrl: 'https://github.com/octocat/Hello-World',
};

test('normalizes Git Trees entries and creates safe GitHub file links', () => {
  const result = normalizeGitTreeResponse(
    {
      truncated: false,
      tree: [
        { path: 'src', type: 'tree', sha: 'tree-sha' },
        { path: 'src/index.js', type: 'blob', size: 125, sha: 'file-sha' },
        { path: 'docs/Getting Started.md', type: 'blob', size: 40 },
        { path: 'vendor/module', type: 'commit', sha: 'submodule-sha' },
      ],
    },
    {
      repository,
      defaultBranch: 'release/v1',
      commitSha: 'commit-sha',
      treeSha: 'root-tree-sha',
    },
  );

  assert.equal(result.entries[0].type, 'directory');
  assert.equal(result.entries[1].size, 125);
  assert.equal(
    result.entries[1].htmlUrl,
    'https://github.com/octocat/Hello-World/blob/release/v1/src/index.js',
  );
  assert.equal(
    result.entries[2].htmlUrl,
    'https://github.com/octocat/Hello-World/blob/release/v1/docs/Getting%20Started.md',
  );
  assert.equal(result.entries[3].type, 'submodule');
  assert.equal(result.commitSha, 'commit-sha');
  assert.equal(result.truncated, false);
});

test('reports GitHub truncation, entry caps and invalid entries', () => {
  const result = normalizeGitTreeResponse(
    {
      truncated: true,
      tree: [
        { path: '../outside.js', type: 'blob' },
        { path: 'src/index.js', type: 'blob' },
        { path: 'src', type: 'tree' },
      ],
    },
    { repository, defaultBranch: 'main', maxEntries: 2 },
  );

  assert.equal(result.entries.length, 1);
  assert.equal(result.truncated, true);
  assert.equal(result.truncatedByGitHub, true);
  assert.equal(result.entryLimitReached, true);
  assert.equal(result.truncationReasons.length, 3);
});

test('does not make file links for non-GitHub repository URLs', () => {
  const result = normalizeGitTreeResponse(
    { tree: [{ path: 'README.md', type: 'blob' }] },
    {
      repository: { htmlUrl: 'https://example.test/octocat/Hello-World' },
      defaultBranch: 'main',
    },
  );

  assert.equal(result.entries[0].htmlUrl, null);
});
