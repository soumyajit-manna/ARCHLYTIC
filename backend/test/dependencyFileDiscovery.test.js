import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getRepositoryDependencyFiles,
  getRepositoryTechnologyEvidence,
} from '../src/services/githubService.js';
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

test('technology evidence discovery finds nested manifests and excludes generated directories', async () => {
  const loaded = await getRepositoryTechnologyEvidence(
    'example',
    'project',
    {
      loadRepository: async () => ({
        name: 'project',
        full_name: 'example/project',
        default_branch: 'main',
      }),
      loadTree: async () => ({
        entries: [
          { path: 'frontend/package.json', type: 'file' },
          { path: 'backend/requirements.txt', type: 'file' },
          { path: '.github/workflows/build.yml', type: 'file' },
          { path: 'node_modules/pkg/package.json', type: 'file' },
          { path: 'dist/package.json', type: 'file' },
        ],
        truncated: false,
      }),
      loadFile: async (path) => githubFile(
        path.endsWith('.yml')
          ? 'name: build\n'
          : JSON.stringify({ dependencies: { react: '18.3.1' } }),
      ),
    },
  );

  assert.deepEqual(
    loaded.evidence.map((item) => item.path).sort(),
    ['.github/workflows/build.yml', 'backend/requirements.txt', 'frontend/package.json'],
  );
  assert.equal(loaded.discovery.recursiveTreeTruncated, false);
});

test('health evidence excludes generated paths and bounds GitHub file concurrency', async () => {
  let activeLoads = 0;
  let maximumActiveLoads = 0;
  const paths = [
    'README.md',
    '.github/workflows/ci.yml',
    'config/production.pem',
    '.env.example',
    'node_modules/test/test.spec.js',
    'tests/example.test.js',
    ...Array.from({ length: 8 }, (_, index) => `packages/app-${index}/package.json`),
  ];
  const loaded = await getRepositoryTechnologyEvidence(
    'example',
    'project',
    {
      loadRepository: async () => ({ name: 'project', default_branch: 'main' }),
      loadTree: async () => ({
        entries: paths.map((path) => ({ path, type: 'file' })),
        truncated: false,
      }),
      loadFile: async () => {
        activeLoads += 1;
        maximumActiveLoads = Math.max(maximumActiveLoads, activeLoads);
        await new Promise((resolve) => setTimeout(resolve, 1));
        activeLoads -= 1;
        return githubFile('# Evidence');
      },
    },
  );

  assert.ok(maximumActiveLoads <= 6);
  assert.ok(loaded.healthSignals.testPaths.includes('tests/example.test.js'));
  assert.ok(!loaded.healthSignals.testPaths.includes('node_modules/test/test.spec.js'));
  assert.deepEqual(loaded.healthSignals.sensitiveFilePaths, ['config/production.pem']);
  assert.equal(loaded.healthSignals.treeTruncated, false);
});

test('technology evidence discovery reports truncated trees and traverses fallback contents', async () => {
  const loaded = await getRepositoryTechnologyEvidence(
    'example',
    'project',
    {
      loadRepository: async () => ({ name: 'project', default_branch: 'main' }),
      loadTree: async () => ({
        entries: [
          { path: 'frontend/package.json', type: 'file' },
        ],
        truncated: true,
      }),
      loadContents: async (path) => {
        if (path === '') return [{ path: 'admin', type: 'dir' }];
        if (path === 'admin') return [{ path: 'admin/package.json', type: 'file' }];
        return [];
      },
      loadFile: async (path) => githubFile(
        path === 'admin/package.json'
          ? JSON.stringify({ dependencies: { vite: '6.0.0' } })
          : JSON.stringify({ dependencies: { react: '19.0.0' } }),
      ),
    },
  );

  assert.equal(loaded.discovery.recursiveTreeTruncated, true);
  assert.ok(loaded.warnings.some((item) => item.code === 'TREE_TRUNCATED'));
  assert.ok(loaded.evidence.some((item) => item.path === 'frontend/package.json'));
  assert.ok(loaded.evidence.some((item) => item.path === 'admin/package.json'));
});
