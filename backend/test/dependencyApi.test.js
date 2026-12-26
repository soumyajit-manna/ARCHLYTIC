import assert from 'node:assert/strict';
import express from 'express';
import test from 'node:test';
import { createDependencyApiService } from '../src/services/dependencies/dependencyApiService.js';
import { createNpmRegistryService } from '../src/services/dependencies/npmRegistryService.js';
import { createDependenciesRouter } from '../src/routes/dependencies.js';

function extractionResult() {
  return {
    repository: {
      fullName: 'example/project',
      htmlUrl: 'https://github.com/example/project',
    },
    source: {
      manifest: 'package.json',
      lockfile: 'package-lock.json',
      packageManager: 'npm',
    },
    status: 'complete',
    packages: [
      {
        id: 'major@1.0.0',
        name: 'major',
        installedVersion: '1.0.0',
        relationship: 'direct',
        dependencyType: 'production',
        resolvedVersionVerified: true,
        latestVersionVerified: false,
        versionStatus: 'unknown',
      },
      {
        id: 'minor@1.0.0',
        name: 'minor',
        installedVersion: '1.0.0',
        relationship: 'transitive',
        dependencyType: 'production',
        resolvedVersionVerified: true,
        latestVersionVerified: false,
        versionStatus: 'unknown',
      },
      {
        id: 'current@1.2.3',
        name: 'current',
        installedVersion: '1.2.3',
        relationship: 'direct',
        dependencyType: 'development',
        resolvedVersionVerified: true,
        latestVersionVerified: false,
        versionStatus: 'unknown',
      },
      {
        id: 'unknown@unknown',
        name: 'unknown',
        installedVersion: null,
        relationship: 'direct',
        dependencyType: 'production',
        resolvedVersionVerified: false,
        latestVersionVerified: false,
        versionStatus: 'unknown',
      },
    ],
    relationships: [],
    graph: {
      nodes: [],
      edges: [],
    },
    summary: {
      totalDependencies: 4,
      productionDependencies: 3,
      developmentDependencies: 1,
      directDependencies: 3,
      transitiveDependencies: 1,
      uniquePackages: 4,
      verifiedResolvedVersions: 3,
      unknownResolvedVersions: 1,
      outdatedDependencies: null,
    },
    warnings: [],
    unavailable: {
      manifest: false,
      lockfile: false,
      latestVersions: true,
    },
  };
}

test('registry service validates latest versions and caches results', async () => {
  let requestCount = 0;
  const registry = createNpmRegistryService({
    httpClient: {
      async get() {
        requestCount += 1;
        return { data: { version: '2.3.4' } };
      },
    },
  });

  assert.deepEqual(await registry.getLatestVersion('React'), {
    verified: true,
    latestVersion: '2.3.4',
  });
  assert.deepEqual(await registry.getLatestVersion('react'), {
    verified: true,
    latestVersion: '2.3.4',
  });
  assert.equal(requestCount, 1);
});

test('dependency API service verifies latest versions and classifies update status', async () => {
  const latestByName = {
    major: '2.0.0',
    minor: '1.1.0',
    current: '1.2.3',
    unknown: '3.0.0',
  };
  const service = createDependencyApiService({
    extractionService: {
      async analyze() {
        return extractionResult();
      },
    },
    registryService: {
      async getLatestVersion(name) {
        return {
          verified: true,
          latestVersion: latestByName[name],
        };
      },
    },
  });

  test('dependency API service applies registry status to application-specific packages', async () => {
    const resultTemplate = extractionResult();
    resultTemplate.applications = [
      {
        applicationPath: 'frontend',
        label: 'frontend',
        packages: [
          {
            id: 'react@19.0.0',
            name: 'react',
            installedVersion: '19.0.0',
            relationship: 'direct',
            dependencyType: 'production',
            resolvedVersionVerified: true,
            latestVersionVerified: false,
            versionStatus: 'unknown',
          },
        ],
        summary: {
          totalDependencies: 1,
          outdatedDependencies: null,
        },
      },
      {
        applicationPath: 'admin',
        label: 'admin',
        packages: [
          {
            id: 'react@18.0.0',
            name: 'react',
            installedVersion: '18.0.0',
            relationship: 'direct',
            dependencyType: 'production',
            resolvedVersionVerified: true,
            latestVersionVerified: false,
            versionStatus: 'unknown',
          },
        ],
        summary: {
          totalDependencies: 1,
          outdatedDependencies: null,
        },
      },
    ];
    const service = createDependencyApiService({
      extractionService: {
        async analyze() {
          return resultTemplate;
        },
      },
      registryService: {
        async getLatestVersion() {
          return { verified: true, latestVersion: '19.1.0' };
        },
      },
    });

    const result = await service.analyze({
      owner: 'example',
      repository: 'project',
    });
    const frontend = result.applications.find((item) =>
      item.applicationPath === 'frontend');
    const admin = result.applications.find((item) =>
      item.applicationPath === 'admin');
    assert.equal(frontend.packages[0].versionStatus, 'update-available');
    assert.equal(admin.packages[0].versionStatus, 'major-update');
  });

  const result = await service.analyze({
    owner: 'example',
    repository: 'project',
  });
  const byName = new Map(result.packages.map((item) => [item.name, item]));

  assert.equal(byName.get('major').versionStatus, 'major-update');
  assert.equal(byName.get('minor').versionStatus, 'update-available');
  assert.equal(byName.get('current').versionStatus, 'up-to-date');
  assert.equal(byName.get('unknown').versionStatus, 'unknown');
  assert.equal(result.summary.outdatedDependencies, 2);
  assert.equal(result.summary.verifiedLatestVersions, 4);
  assert.equal(result.registryVerification.checkedPackages, 4);
});

test('dependency API service limits registry verification and reports it', async () => {
  const service = createDependencyApiService({
    extractionService: {
      async analyze() {
        const result = extractionResult();
        result.packages = Array.from({ length: 4 }, (_, index) => ({
          id: `package-${index}@1.0.0`,
          name: `package-${index}`,
          installedVersion: '1.0.0',
          relationship: 'transitive',
          dependencyType: 'production',
          resolvedVersionVerified: true,
          latestVersionVerified: false,
          versionStatus: 'unknown',
        }));
        result.summary.uniquePackages = 4;
        return result;
      },
    },
    registryService: {
      async getLatestVersion() {
        return { verified: true, latestVersion: '1.0.0' };
      },
    },
    maxRegistryPackages: 2,
  });

  const result = await service.analyze({
    owner: 'example',
    repository: 'project',
  });
  assert.equal(result.registryVerification.checkedPackages, 2);
  assert.equal(result.registryVerification.totalUniquePackages, 4);
  assert.equal(result.registryVerification.limited, true);
  assert.ok(result.warnings.some((item) =>
    item.code === 'REGISTRY_VERIFICATION_LIMITED'));
});

test('dependency API requires authentication and validates repository params', async () => {
  const app = express();
  app.use('/api/dependencies', createDependenciesRouter({
    authenticate(req, res, next) {
      if (req.headers.authorization !== 'Bearer test') {
        res.status(401).json({ success: false, message: 'Authentication required.' });
        return;
      }
      req.user = { _id: 'user-one' };
      next();
    },
    controller: {
      async get(req, res) {
        res.status(200).json({
          success: true,
          data: {
            owner: req.params.owner,
            repository: req.params.repo,
          },
        });
      },
    },
  }));
  const server = app.listen(0);
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/dependencies`;
    const unauthenticated = await fetch(`${baseUrl}/example/project`);
    assert.equal(unauthenticated.status, 401);

    const invalid = await fetch(`${baseUrl}/bad_owner/project`, {
      headers: { Authorization: 'Bearer test' },
    });
    assert.equal(invalid.status, 400);

    const valid = await fetch(`${baseUrl}/example/project`, {
      headers: { Authorization: 'Bearer test' },
    });
    assert.equal(valid.status, 200);
    assert.deepEqual((await valid.json()).data, {
      owner: 'example',
      repository: 'project',
    });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
