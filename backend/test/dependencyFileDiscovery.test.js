import assert from 'node:assert/strict';
import test from 'node:test';
import { getRepositoryDependencyFiles } from '../src/services/githubService.js';
import HttpError from '../src/utils/HttpError.js';

function githubFile(content) {
  return {
    type: 'file',
    size: Buffer.byteLength(content),
    encoding: 'base64',
    content: Buffer.from(content).toString('base64'),
    html_url: 'https://github.com/example/project/blob/main/package.json',
  };
}

test('truncated recursive tree falls back to nested contents traversal', async () => {
  const loaded = await getRepositoryDependencyFiles(
    'example',
    'project',
    {
      loadRepository: async () => ({
        name: 'project',
        full_name: 'example/project',
        private: false,
        visibility: 'public',
        default_branch: 'main',
      }),
      loadTree: async () => ({
        entries: [
          { path: 'frontend/package.json', type: 'file' },
        ],
        truncated: true,
      }),
      loadContents: async (path) => {
        if (path === '') {
          return [
            { path: 'admin', type: 'dir' },
            { path: 'package.json', type: 'file' },
          ];
        }
        if (path === 'admin') {
          return [
            { path: 'admin/package.json', type: 'file' },
            { path: 'admin/package-lock.json', type: 'file' },
          ];
        }
        return [];
      },
      loadFile: async (path) => {
        if (
          path === 'package-lock.json' ||
          path === 'yarn.lock' ||
          path === 'pnpm-lock.yaml'
        ) {
          throw new HttpError(404, 'Dependency file not found.');
        }
        return githubFile(JSON.stringify({ dependencies: {} }));
      },
    },
  );

  assert.deepEqual(
    Object.keys(loaded.files).sort(),
    [
      'admin/package-lock.json',
      'admin/package.json',
      'frontend/package.json',
      'package.json',
    ],
  );
  assert.equal(loaded.discovery.recursiveTreeTruncated, true);
  assert.equal(loaded.discovery.fallbackRootPathsUsed, true);
  assert.ok(loaded.discoveryWarnings.some((item) =>
    item.code === 'TREE_TRUNCATED'));
});

test('dependency discovery excludes generated directories', async () => {
  const loaded = await getRepositoryDependencyFiles(
    'example',
    'project',
    {
      loadRepository: async () => ({
        name: 'project',
        full_name: 'example/project',
        private: false,
        visibility: 'public',
        default_branch: 'main',
      }),
      loadTree: async () => ({
        entries: [
          { path: 'src/package.json', type: 'file' },
          { path: 'node_modules/pkg/package.json', type: 'file' },
          { path: 'dist/package.json', type: 'file' },
          { path: 'build/package-lock.json', type: 'file' },
          { path: 'coverage/package.json', type: 'file' },
          { path: '.git/package.json', type: 'file' },
        ],
        truncated: false,
      }),
      loadFile: async () => githubFile(JSON.stringify({ dependencies: {} })),
    },
  );

  assert.deepEqual(Object.keys(loaded.files), ['src/package.json']);
});
