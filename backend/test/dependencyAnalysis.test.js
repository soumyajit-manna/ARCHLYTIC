import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePackageJson } from '../src/services/dependencies/packageJsonParser.js';
import { parseNpmLock } from '../src/services/dependencies/npmLockParser.js';
import { parseYarnLock } from '../src/services/dependencies/yarnLockParser.js';
import { parsePnpmLock } from '../src/services/dependencies/pnpmLockParser.js';
import { createDependencyAnalysisService } from '../src/services/dependencies/dependencyAnalysisService.js';

function loadedFiles(files, errors = []) {
  return {
    repository: {
      fullName: 'example/project',
      htmlUrl: 'https://github.com/example/project',
    },
    files,
    errors,
  };
}

test('package.json separates production, development, optional, and peer dependencies', () => {
  const parsed = parsePackageJson(JSON.stringify({
    name: 'example',
    dependencies: { react: '^19.0.0' },
    optionalDependencies: { fsevents: '^2.3.0' },
    devDependencies: { vite: '^7.0.0', react: '^19.0.0' },
    peerDependencies: { 'react-dom': '^19.0.0' },
  }));

  assert.deepEqual(
    parsed.directDependencies.map((item) => [item.name, item.dependencyType]),
    [
      ['react', 'mixed'],
      ['fsevents', 'production'],
      ['vite', 'development'],
      ['react-dom', 'peer'],
    ],
  );
});

test('npm lock v3 produces actual direct and transitive relationships', () => {
  const lock = parseNpmLock(JSON.stringify({
    lockfileVersion: 3,
    packages: {
      '': {
        dependencies: { foo: '^1.0.0' },
        devDependencies: { bar: '^2.0.0' },
      },
      'node_modules/foo': {
        version: '1.2.3',
        dependencies: { baz: '^1.0.0' },
      },
      'node_modules/bar': {
        version: '2.0.0',
      },
      'node_modules/baz': {
        version: '1.1.0',
      },
    },
  }));

  assert.equal(lock.directResolved.get('foo'), '1.2.3');
  assert.equal(lock.directResolved.get('bar'), '2.0.0');
  assert.deepEqual(
    lock.relationships.map((item) => [item.fromName, item.toName]),
    [['foo', 'baz']],
  );
});

test('npm lock v1 parses nested dependencies and direct versions', () => {
  const lock = parseNpmLock(JSON.stringify({
    lockfileVersion: 1,
    dependencies: {
      foo: {
        version: '1.2.3',
        requires: { baz: '^1.0.0' },
        dependencies: {
          baz: { version: '1.1.0' },
        },
      },
    },
  }));

  assert.equal(lock.directResolved.get('foo'), '1.2.3');
  assert.ok(lock.packages.some((item) => item.name === 'baz' && item.version === '1.1.0'));
  assert.ok(lock.relationships.some((item) =>
    item.fromName === 'foo' && item.toName === 'baz'));
});

test('Yarn lock resolves direct and transitive entries from selectors', () => {
  const lock = parseYarnLock(`
"foo@^1.0.0":
  version "1.2.3"
  dependencies:
    baz "^1.0.0"

"bar@^2.0.0":
  version "2.0.0"

"baz@^1.0.0":
  version "1.1.0"
`, [
    { name: 'foo', requestedRange: '^1.0.0', dependencyType: 'production' },
    { name: 'bar', requestedRange: '^2.0.0', dependencyType: 'development' },
  ]);

  assert.equal(lock.directResolved.get('foo'), '1.2.3');
  assert.equal(lock.directResolved.get('bar'), '2.0.0');
  assert.deepEqual(
    lock.relationships.map((item) => [item.fromName, item.toName]),
    [['foo', 'baz']],
  );
});

test('pnpm lock resolves importer direct dependencies and snapshots', () => {
  const lock = parsePnpmLock(`
lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      foo:
        specifier: ^1.0.0
        version: 1.2.3
    devDependencies:
      bar:
        specifier: ^2.0.0
        version: 2.0.0
packages:
  foo@1.2.3:
    resolution: {integrity: test}
  bar@2.0.0:
    resolution: {integrity: test}
  baz@1.1.0:
    resolution: {integrity: test}
snapshots:
  foo@1.2.3:
    dependencies:
      baz: 1.1.0
  bar@2.0.0: {}
  baz@1.1.0: {}
`);

  assert.equal(lock.directResolved.get('foo'), '1.2.3');
  assert.equal(lock.directResolved.get('bar'), '2.0.0');
  assert.deepEqual(
    lock.relationships.map((item) => [item.fromName, item.toName]),
    [['foo', 'baz']],
  );
});

test('dependency service merges manifest and lock data without fabricating versions', async () => {
  const service = createDependencyAnalysisService({
    loadFiles: async () => loadedFiles({
      'package.json': {
        content: JSON.stringify({
          dependencies: { foo: '^1.0.0' },
          devDependencies: { bar: '^2.0.0' },
        }),
      },
      'package-lock.json': {
        content: JSON.stringify({
          lockfileVersion: 3,
          packages: {
            '': {
              dependencies: { foo: '^1.0.0' },
              devDependencies: { bar: '^2.0.0' },
            },
            'node_modules/foo': {
              version: '1.2.3',
              dependencies: { baz: '^1.0.0' },
            },
            'node_modules/bar': { version: '2.0.0' },
            'node_modules/baz': { version: '1.1.0' },
          },
        }),
      },
    }),
  });

  const result = await service.analyze({ owner: 'example', repository: 'project' });
  assert.equal(result.status, 'complete');
  assert.equal(result.summary.totalDependencies, 3);
  assert.equal(result.summary.productionDependencies, 2);
  assert.equal(result.summary.developmentDependencies, 1);
  assert.equal(result.summary.directDependencies, 2);
  assert.equal(result.summary.transitiveDependencies, 1);
  assert.equal(result.summary.unknownResolvedVersions, 0);
  assert.deepEqual(
    result.graph.edges.map((item) => [item.source, item.target]),
    [
      ['root', 'foo@1.2.3'],
      ['root', 'bar@2.0.0'],
      ['foo@1.2.3', 'baz@1.1.0'],
    ],
  );
});

test('dependency service keeps unknown versions when lockfile is missing', async () => {
  const service = createDependencyAnalysisService({
    loadFiles: async () => loadedFiles({
      'package.json': {
        content: JSON.stringify({ dependencies: { react: '^19.0.0' } }),
      },
    }),
  });

  const result = await service.analyze({ owner: 'example', repository: 'project' });
  assert.equal(result.status, 'partial');
  assert.equal(result.packages[0].installedVersion, null);
  assert.equal(result.packages[0].resolvedVersionVerified, false);
  assert.equal(result.packages[0].versionStatus, 'unknown');
  assert.ok(result.warnings.some((item) => item.code === 'MISSING_LOCKFILE'));
});

test('dependency service reports invalid manifest and invalid lockfile separately', async () => {
  const service = createDependencyAnalysisService({
    loadFiles: async () => loadedFiles({
      'package.json': { content: '{ invalid json' },
      'package-lock.json': { content: '{ invalid json' },
    }),
  });

  const result = await service.analyze({ owner: 'example', repository: 'project' });
  assert.equal(result.status, 'partial');
  assert.ok(result.warnings.some((item) => item.code === 'INVALID_MANIFEST'));
  assert.ok(result.warnings.some((item) => item.code === 'INVALID_LOCKFILE'));
});

test('dependency service groups nested applications and aggregates without merging versions', async () => {
  const service = createDependencyAnalysisService({
    loadFiles: async () => loadedFiles({
      'frontend/package.json': {
        content: JSON.stringify({ dependencies: { react: '^19.0.0' } }),
      },
      'frontend/package-lock.json': {
        content: JSON.stringify({
          lockfileVersion: 3,
          packages: {
            '': { dependencies: { react: '^19.0.0' } },
            'node_modules/react': { version: '19.1.0' },
          },
        }),
      },
      'admin/package.json': {
        content: JSON.stringify({ dependencies: { react: '^18.0.0' } }),
      },
      'admin/package-lock.json': {
        content: JSON.stringify({
          lockfileVersion: 3,
          packages: {
            '': { dependencies: { react: '^18.0.0' } },
            'node_modules/react': { version: '18.3.1' },
          },
        }),
      },
      'backend/package.json': {
        content: JSON.stringify({ dependencies: { express: '^5.0.0' } }),
      },
      'backend/package-lock.json': {
        content: JSON.stringify({
          lockfileVersion: 3,
          packages: {
            '': { dependencies: { express: '^5.0.0' } },
            'node_modules/express': { version: '5.1.0' },
          },
        }),
      },
    }),
  });

  const result = await service.analyze({ owner: 'example', repository: 'project' });
  assert.equal(result.status, 'complete');
  assert.deepEqual(
    result.applications.map((item) => item.applicationPath),
    ['admin', 'backend', 'frontend'],
  );
  assert.equal(result.summary.totalDependencies, 3);
  assert.equal(result.summary.uniquePackages, 2);

  const frontend = result.applications.find((item) =>
    item.applicationPath === 'frontend');
  const admin = result.applications.find((item) =>
    item.applicationPath === 'admin');
  assert.equal(frontend.packages[0].installedVersion, '19.1.0');
  assert.equal(admin.packages[0].installedVersion, '18.3.1');
  assert.ok(result.packages.some((item) =>
    item.applicationPath === 'frontend' &&
    item.installedVersion === '19.1.0'));
  assert.ok(result.packages.some((item) =>
    item.applicationPath === 'admin' &&
    item.installedVersion === '18.3.1'));
});
