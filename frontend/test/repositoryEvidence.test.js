import test from 'node:test';
import assert from 'node:assert/strict';
import { getRepositoryEvidenceUrl } from '../src/utils/repositoryEvidence.js';

const structure = {
  rootFiles: [
    {
      name: 'package.json',
      path: 'package.json',
      htmlUrl: 'https://github.com/example/project/blob/main/package.json',
    },
  ],
  rootDirectories: [
    {
      name: 'src',
      path: 'src',
      htmlUrl: 'https://github.com/example/project/tree/main/src',
    },
  ],
};

test('links only evidence that exactly matches a returned repository entry', () => {
  assert.equal(
    getRepositoryEvidenceUrl('package.json', structure),
    'https://github.com/example/project/blob/main/package.json',
  );
  assert.equal(
    getRepositoryEvidenceUrl('src/', structure),
    'https://github.com/example/project/tree/main/src',
  );
  assert.equal(getRepositoryEvidenceUrl('TypeScript', structure), null);
  assert.equal(getRepositoryEvidenceUrl('package.json/../README.md', structure), null);
});

test('does not link malformed or non-GitHub entry URLs', () => {
  const unsafeStructure = {
    rootFiles: [{
      name: 'package.json',
      path: 'package.json',
      htmlUrl: 'https://example.com/package.json',
    }],
  };
  assert.equal(getRepositoryEvidenceUrl('package.json', unsafeStructure), null);
  assert.equal(getRepositoryEvidenceUrl('README.md', {
    rootFiles: [{
      name: 'README.md',
      path: 'README.md',
      htmlUrl: 'not a URL',
    }],
  }), null);
});
