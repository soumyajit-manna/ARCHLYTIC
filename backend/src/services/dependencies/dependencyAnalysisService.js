import HttpError from '../../utils/HttpError.js';
import { getRepositoryDependencyFiles } from '../githubService.js';
import { parsePackageJson } from './packageJsonParser.js';
import { parseNpmLock } from './npmLockParser.js';
import { parsePnpmLock } from './pnpmLockParser.js';
import { parseYarnLock } from './yarnLockParser.js';

function packageId(name, version) {
  return `${name}@${version || 'unknown'}`;
}

function relationshipId(from, to) {
  return `${from}->${to}`;
}

function mergeDirectDependencies(manifestDirect, lockDirectRanges) {
  const direct = new Map();
  for (const item of manifestDirect || []) {
    direct.set(item.name, {
      name: item.name,
      requestedRange: item.requestedRange,
      dependencyType: item.dependencyType,
      relationship: 'direct',
    });
  }
  for (const [name, lockItem] of lockDirectRanges.entries()) {
    const existing = direct.get(name);
    direct.set(name, {
      name,
      requestedRange: existing?.requestedRange || lockItem.requestedRange || null,
      dependencyType: existing?.dependencyType || lockItem.dependencyType || 'production',
      relationship: 'direct',
    });
  }
  return direct;
}

function normalizeLockPackages(lockResult) {
  const packages = new Map();
  for (const item of lockResult?.packages || []) {
    if (!item?.name) continue;
    const version = typeof item.version === 'string' ? item.version : null;
    const id = packageId(item.name, version);
    packages.set(id, {
      id,
      name: item.name,
      installedVersion: version,
      requestedRange: null,
      requestedRanges: [],
      dependencyType: 'unknown',
      relationship: 'transitive',
      resolvedVersionVerified: Boolean(version),
      latestVersionVerified: false,
      versionStatus: 'unknown',
      license: item.license || null,
      source: lockResult.source || 'lockfile',
    });
  }
  return packages;
}

function normalizeRelationships(lockResult, packageMap) {
  const relationships = [];
  const seen = new Set();
  for (const relationship of lockResult?.relationships || []) {
    const sourceId = packageId(relationship.fromName, relationship.fromVersion);
    const targetId = packageId(relationship.toName, relationship.toVersion);
    if (!packageMap.has(sourceId) || !packageMap.has(targetId)) continue;
    const id = relationshipId(sourceId, targetId);
    if (seen.has(id)) continue;
    seen.add(id);
    relationships.push({
      id,
      source: sourceId,
      target: targetId,
      requestedRange: relationship.requestedRange || null,
      sourceFile: relationship.source || 'lockfile',
    });
  }
  return relationships;
}

function propagateDependencyTypes(packageMap, relationships, directPackages) {
  const adjacency = new Map();
  for (const relationship of relationships) {
    const targets = adjacency.get(relationship.source) || [];
    targets.push(relationship.target);
    adjacency.set(relationship.source, targets);
  }

  const queue = [];
  const visited = new Set();
  for (const direct of directPackages.values()) {
    const packageItem = packageMap.get(direct.id);
    if (!packageItem) continue;
    queue.push({ id: direct.id, type: direct.dependencyType });
  }

  while (queue.length) {
    const current = queue.shift();
    const visitKey = `${current.id}:${current.type}`;
    if (visited.has(visitKey)) continue;
    visited.add(visitKey);
    const packageItem = packageMap.get(current.id);
    if (!packageItem) continue;
    const combined = packageItem.dependencyType === 'unknown'
      ? current.type
      : packageItem.dependencyType === current.type
        ? packageItem.dependencyType
        : 'mixed';
    packageItem.dependencyType = combined;
    for (const targetId of adjacency.get(current.id) || []) {
      queue.push({ id: targetId, type: current.type });
    }
  }
}

function buildGraphNodes(packageMap, repository) {
  const rootNode = {
    id: 'root',
    type: 'repository',
    label: repository.fullName || `${repository.owner}/${repository.repository}`,
    name: repository.fullName || `${repository.owner}/${repository.repository}`,
    version: null,
    relationship: 'root',
    dependencyType: 'root',
  };
  const packageNodes = [...packageMap.values()].map((item) => ({
    id: item.id,
    type: 'package',
    label: item.name,
    name: item.name,
    version: item.installedVersion,
    relationship: item.relationship,
    dependencyType: item.dependencyType,
    resolvedVersionVerified: item.resolvedVersionVerified,
    versionStatus: item.versionStatus,
  }));
  return [rootNode, ...packageNodes];
}

function buildGraphEdges(directPackages, relationships) {
  const edges = [];
  for (const direct of directPackages.values()) {
    edges.push({
      id: `root->${direct.id}`,
      source: 'root',
      target: direct.id,
      relationship: 'direct',
      dependencyType: direct.dependencyType,
      requestedRange: direct.requestedRange,
      sourceFile: direct.sourceFile,
    });
  }
  return [
    ...edges,
    ...relationships.map((relationship) => ({
      id: relationship.id,
      source: relationship.source,
      target: relationship.target,
      relationship: 'transitive',
      requestedRange: relationship.requestedRange,
      sourceFile: relationship.sourceFile,
    })),
  ];
}

function buildSummary(packages) {
  const packageItems = [...packages.values()];
  const uniqueNames = new Set(packageItems.map((item) => item.name));
  return {
    totalDependencies: packageItems.length,
    productionDependencies: packageItems.filter((item) =>
      item.dependencyType === 'production' ||
      item.dependencyType === 'mixed' ||
      item.dependencyType === 'production+development').length,
    developmentDependencies: packageItems.filter((item) =>
      item.dependencyType === 'development' ||
      item.dependencyType === 'mixed' ||
      item.dependencyType === 'production+development').length,
    directDependencies: packageItems.filter((item) =>
      item.relationship === 'direct').length,
    transitiveDependencies: packageItems.filter((item) =>
      item.relationship === 'transitive').length,
    uniquePackages: uniqueNames.size,
    verifiedResolvedVersions: packageItems.filter((item) =>
      item.resolvedVersionVerified).length,
    unknownResolvedVersions: packageItems.filter((item) =>
      !item.resolvedVersionVerified).length,
    outdatedDependencies: null,
  };
}

function parseLockfile(files, manifestDirect) {
  const lockfileOrder = [
    ['package-lock.json', parseNpmLock, 'npm'],
    ['pnpm-lock.yaml', parsePnpmLock, 'pnpm'],
    ['yarn.lock', parseYarnLock, 'yarn'],
  ];

  for (const [path, parser, packageManager] of lockfileOrder) {
    if (!files[path]) continue;
    try {
      const result = parser(files[path].content, manifestDirect);
      return {
        ...result,
        source: packageManager,
        path,
        directRanges: result.directRanges || new Map(),
      };
    } catch (error) {
      return {
        packages: [],
        relationships: [],
        directResolved: new Map(),
        directRanges: new Map(),
        source: packageManager,
        path,
        error: error.message,
      };
    }
  }
  return null;
}

function applicationPathForFile(path) {
  const separator = path.lastIndexOf('/');
  return separator === -1 ? '' : path.slice(0, separator);
}

function fileNameForPath(path) {
  return path.slice(path.lastIndexOf('/') + 1);
}

function buildApplicationFiles(files) {
  const groups = new Map();
  for (const [path, file] of Object.entries(files)) {
    const fileName = fileNameForPath(path);
    if (!['package.json', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']
      .includes(fileName)) continue;
    const applicationPath = applicationPathForFile(path);
    const group = groups.get(applicationPath) || {};
    group[fileName] = file;
    group.filePaths = group.filePaths || {};
    group.filePaths[fileName] = path;
    groups.set(applicationPath, group);
  }
  return groups;
}

function normalizeApplicationPackageIds(application) {
  const packageMap = new Map();
  for (const item of application.packages) {
    const id = `${application.applicationPath || 'root'}:${item.id}`;
    packageMap.set(id, { ...item, id });
  }
  return packageMap;
}

function analyzeApplication({
  applicationPath,
  files,
  repository,
  warnings,
}) {
  const source = {
    manifest: files['package.json']
      ? files.filePaths?.['package.json'] || 'package.json'
      : null,
    lockfile: null,
    packageManager: null,
  };

  let manifest = null;
  let manifestDirect = [];
  if (files['package.json']) {
    try {
      manifest = parsePackageJson(files['package.json'].content);
      manifestDirect = manifest.directDependencies;
      source.packageManager = manifest.packageManager;
    } catch (error) {
      warnings.push({
        code: 'INVALID_MANIFEST',
        applicationPath,
        message: error.message,
      });
    }
  } else {
    warnings.push({
      code: 'MISSING_MANIFEST',
      applicationPath,
      message: 'package.json was not found for this application.',
    });
  }

  const lockResult = parseLockfile(files, manifestDirect);
  if (lockResult) {
    source.lockfile = files.filePaths?.[lockResult.path] || lockResult.path;
    source.packageManager = source.packageManager || lockResult.source;
    if (lockResult.error) {
      warnings.push({
        code: 'INVALID_LOCKFILE',
        applicationPath,
        message: `${source.lockfile}: ${lockResult.error}`,
      });
    }
  } else {
    warnings.push({
      code: 'MISSING_LOCKFILE',
      applicationPath,
      message: 'No supported lockfile was found; installed versions cannot be verified.',
    });
  }

  const directMap = mergeDirectDependencies(
    manifestDirect,
    lockResult?.directRanges || new Map(),
  );
  const packageMap = normalizeLockPackages(lockResult);
  const directResolved = lockResult?.directResolved || new Map();

  for (const direct of directMap.values()) {
    const resolvedVersion = directResolved.get(direct.name) || null;
    const id = packageId(direct.name, resolvedVersion);
    const existing = packageMap.get(id);
    const packageItem = existing || {
      id,
      name: direct.name,
      installedVersion: resolvedVersion,
      requestedRange: direct.requestedRange,
      requestedRanges: direct.requestedRange ? [direct.requestedRange] : [],
      dependencyType: direct.dependencyType,
      relationship: 'direct',
      resolvedVersionVerified: Boolean(resolvedVersion),
      latestVersionVerified: false,
      versionStatus: 'unknown',
      license: null,
      source: lockResult?.source || 'package.json',
    };
    packageItem.requestedRange = direct.requestedRange;
    packageItem.requestedRanges = direct.requestedRange
      ? [direct.requestedRange]
      : [];
    packageItem.dependencyType = direct.dependencyType;
    packageItem.relationship = 'direct';
    packageItem.resolvedVersionVerified = Boolean(resolvedVersion);
    packageMap.set(id, packageItem);
    direct.id = id;
    direct.sourceFile = source.manifest;
  }

  const relationships = normalizeRelationships(lockResult, packageMap);
  propagateDependencyTypes(packageMap, relationships, directMap);
  for (const relationship of relationships) {
    const target = packageMap.get(relationship.target);
    if (target && relationship.requestedRange) {
      target.requestedRanges = [
        ...new Set([...target.requestedRanges, relationship.requestedRange]),
      ];
    }
  }

  const graphNodes = buildGraphNodes(packageMap, {
    owner: repository.owner,
    repository: repository.repository,
    fullName: applicationPath
      ? `${repository.fullName}/${applicationPath}`
      : repository.fullName,
  });
  const graphEdges = buildGraphEdges(directMap, relationships);
  const packages = [...packageMap.values()].map((item) => ({
    ...item,
    applicationPath,
    requestedRange: item.requestedRanges.length
      ? item.requestedRanges[0]
      : null,
  }));

  const status = manifest && lockResult && !lockResult.error
    ? 'complete'
    : manifest || lockResult
      ? 'partial'
      : 'unavailable';

  return {
    applicationPath,
    label: applicationPath || 'Repository root',
    source,
    status,
    packages,
    relationships,
    graph: {
      nodes: graphNodes,
      edges: graphEdges,
    },
    summary: buildSummary(packageMap),
    unavailable: {
      manifest: !files['package.json'],
      lockfile: !lockResult || Boolean(lockResult.error),
      latestVersions: true,
    },
  };
}

function aggregateApplications(applications) {
  if (
    applications.length === 1 &&
    applications[0].applicationPath === ''
  ) {
    const application = applications[0];
    return {
      packages: application.packages,
      relationships: application.relationships,
      graph: application.graph,
      summary: application.summary,
    };
  }
  const packageMap = new Map();
  const relationships = [];
  const graphNodes = [];
  const graphEdges = [];

  for (const application of applications) {
    const applicationKey = application.applicationPath || 'root';
    const applicationNodeId = `application:${applicationKey}`;
    graphNodes.push({
      id: applicationNodeId,
      type: 'application',
      label: application.label,
      applicationPath: application.applicationPath,
    });
    for (const item of application.packages) {
      const id = `${applicationKey}:${item.id}`;
      const packageItem = {
        ...item,
        id,
        sourcePackageId: item.id,
        applicationPath: application.applicationPath,
      };
      packageMap.set(id, packageItem);
      graphNodes.push({
        id,
        type: 'package',
        label: item.name,
        applicationPath: application.applicationPath,
      });
      if (item.relationship === 'direct') {
        graphEdges.push({
          id: `${applicationNodeId}->${id}`,
          source: applicationNodeId,
          target: id,
          relationship: 'direct',
        });
      }
    }
    for (const relationship of application.relationships) {
      relationships.push({
        ...relationship,
        id: `${applicationKey}:${relationship.id}`,
        source: `${applicationKey}:${relationship.source}`,
        target: `${applicationKey}:${relationship.target}`,
        applicationPath: application.applicationPath,
      });
      graphEdges.push({
        id: `${applicationKey}:${relationship.id}`,
        source: `${applicationKey}:${relationship.source}`,
        target: `${applicationKey}:${relationship.target}`,
        relationship: 'transitive',
        requestedRange: relationship.requestedRange,
      });
    }
  }

  const packageItems = [...packageMap.values()];
  return {
    packages: packageItems,
    relationships,
    graph: {
      nodes: graphNodes,
      edges: graphEdges,
    },
    summary: {
      totalDependencies: packageItems.length,
      productionDependencies: packageItems.filter((item) =>
        item.dependencyType === 'production' ||
        item.dependencyType === 'mixed').length,
      developmentDependencies: packageItems.filter((item) =>
        item.dependencyType === 'development' ||
        item.dependencyType === 'mixed').length,
      directDependencies: packageItems.filter((item) =>
        item.relationship === 'direct').length,
      transitiveDependencies: packageItems.filter((item) =>
        item.relationship === 'transitive').length,
      uniquePackages: new Set(packageItems.map((item) => item.name)).size,
      verifiedResolvedVersions: packageItems.filter((item) =>
        item.resolvedVersionVerified).length,
      unknownResolvedVersions: packageItems.filter((item) =>
        !item.resolvedVersionVerified).length,
      outdatedDependencies: null,
    },
  };
}

export function createDependencyAnalysisService({
  loadFiles = getRepositoryDependencyFiles,
} = {}) {
  return {
    async analyze({ owner, repository }) {
      const loaded = await loadFiles(owner, repository);
      const files = loaded.files || {};
      const warnings = [];
      const applicationFiles = buildApplicationFiles(files);
      const applications = [...applicationFiles.entries()]
        .sort(([left], [right]) => {
          if (!left) return -1;
          if (!right) return 1;
          return left.localeCompare(right);
        })
        .map(
        ([applicationPath, application]) =>
          analyzeApplication({
            applicationPath,
            files: application,
            repository: {
              owner,
              repository,
              fullName: loaded.repository?.fullName ||
                `${owner}/${repository}`,
            },
            warnings,
          }),
        );
      const aggregated = aggregateApplications(applications);

      for (const error of loaded.errors || []) {
        warnings.push({
          code: 'FILE_LOAD_ERROR',
          path: error.path,
          message: error.message,
          statusCode: error.statusCode,
        });
      }

      return {
        repository: loaded.repository || {
          owner,
          repository,
          fullName: `${owner}/${repository}`,
        },
        source: {
          manifest: files['package.json'] ? 'package.json' : null,
          lockfile: null,
          packageManager: null,
        },
        status: applications.length
          ? applications.every((item) => item.status === 'complete')
            ? 'complete'
            : 'partial'
          : 'unavailable',
        applications,
        ...aggregated,
        warnings,
        unavailable: {
          manifest: !files['package.json'],
          lockfile: applications.every((item) => item.unavailable.lockfile),
          latestVersions: true,
        },
        discovery: loaded.discovery || null,
        discoveryWarnings: loaded.discoveryWarnings || [],
      };
    },
  };
}
