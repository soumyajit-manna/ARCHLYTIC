import HttpError from '../../utils/HttpError.js';

function parsePackageNameFromPath(packagePath) {
  const marker = packagePath.lastIndexOf('/node_modules/');
  const packageSegment = marker >= 0
    ? packagePath.slice(marker + '/node_modules/'.length)
    : packagePath.startsWith('node_modules/')
      ? packagePath.slice('node_modules/'.length)
      : packagePath;
  if (!packageSegment) return null;
  const parts = packageSegment.split('/');
  if (packageSegment.startsWith('@')) {
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : null;
  }
  return parts[0] || null;
}

function packagePathCandidates(packagePath, dependencyName) {
  const candidates = [];
  let current = packagePath;
  while (true) {
    candidates.push(
      current
        ? `${current}/node_modules/${dependencyName}`
        : `node_modules/${dependencyName}`,
    );
    const marker = current.lastIndexOf('/node_modules/');
    if (marker === -1) break;
    current = current.slice(0, marker);
  }
  candidates.push(`node_modules/${dependencyName}`);
  return [...new Set(candidates)];
}

function resolvePackagePath(packagePath, dependencyName, packagesByPath) {
  for (const candidate of packagePathCandidates(packagePath, dependencyName)) {
    if (packagesByPath.has(candidate)) return candidate;
  }
  return null;
}

function parseModernLock(lock) {
  const packages = lock.packages && typeof lock.packages === 'object'
    ? lock.packages
    : {};
  const packagesByPath = new Map();
  const parsedPackages = [];

  for (const [packagePath, entry] of Object.entries(packages)) {
    if (!packagePath || !entry || typeof entry !== 'object') continue;
    const name = typeof entry.name === 'string'
      ? entry.name
      : parsePackageNameFromPath(packagePath);
    if (!name) continue;
    const version = typeof entry.version === 'string' ? entry.version : null;
    const parsed = {
      name,
      version,
      packagePath,
      dependencies: {
        ...(entry.dependencies || {}),
        ...(entry.optionalDependencies || {}),
      },
      license: typeof entry.license === 'string' ? entry.license : null,
      link: entry.link === true,
    };
    parsedPackages.push(parsed);
    packagesByPath.set(packagePath, parsed);
  }

  const relationships = [];
  for (const parsed of parsedPackages) {
    for (const [dependencyName, requestedRange] of Object.entries(parsed.dependencies)) {
      if (typeof requestedRange !== 'string') continue;
      const targetPath = resolvePackagePath(
        parsed.packagePath,
        dependencyName,
        packagesByPath,
      );
      const target = targetPath ? packagesByPath.get(targetPath) : null;
      if (!target) continue;
      relationships.push({
        fromName: parsed.name,
        fromVersion: parsed.version,
        toName: target.name,
        toVersion: target.version,
        requestedRange,
        source: 'package-lock.json',
      });
    }
  }

  const root = packages[''] || {};
  const directResolved = new Map();
  const directRanges = new Map();
  const rootDirectRanges = {
    ...(root.dependencies || {}),
    ...(root.optionalDependencies || {}),
    ...(root.devDependencies || {}),
  };
  for (const [name, requestedRange] of Object.entries(rootDirectRanges)) {
    const inProduction = Object.hasOwn(root.dependencies || {}, name) ||
      Object.hasOwn(root.optionalDependencies || {}, name);
    const inDevelopment = Object.hasOwn(root.devDependencies || {}, name);
    directRanges.set(name, {
      requestedRange,
      dependencyType: inProduction && inDevelopment
        ? 'mixed'
        : inDevelopment
          ? 'development'
          : 'production',
    });
    const entry = packagesByPath.get(`node_modules/${name}`);
    if (entry?.version) directResolved.set(name, entry.version);
  }

  return {
    packages: parsedPackages.map(({ packagePath, dependencies, ...item }) => item),
    relationships,
    directResolved,
    directRanges,
  };
}

function parseLegacyLock(lock) {
  const dependencies = lock.dependencies && typeof lock.dependencies === 'object'
    ? lock.dependencies
    : {};
  const parsedPackages = [];
  const relationships = [];
  const directResolved = new Map();
  const directRanges = new Map();

  function walk(dependencyMap, parent = null) {
    for (const [name, entry] of Object.entries(dependencyMap)) {
      if (!entry || typeof entry !== 'object') continue;
      const version = typeof entry.version === 'string' ? entry.version : null;
      const parsed = {
        name,
        version,
        dependencies: {},
        license: typeof entry.license === 'string' ? entry.license : null,
        link: false,
      };
      parsedPackages.push(parsed);
      if (parent) {
        relationships.push({
          fromName: parent.name,
          fromVersion: parent.version,
          toName: name,
          toVersion: version,
          requestedRange: entry.version || null,
          source: 'package-lock.json',
        });
      } else {
        directResolved.set(name, version);
        directRanges.set(name, {
          requestedRange: entry.version || null,
          dependencyType: 'production',
        });
      }

      if (entry.dependencies && typeof entry.dependencies === 'object') {
        walk(entry.dependencies, parsed);
      }
    }
  }

  walk(dependencies);

  const packageByName = new Map();
  for (const parsed of parsedPackages) {
    const entries = packageByName.get(parsed.name) || [];
    entries.push(parsed);
    packageByName.set(parsed.name, entries);
  }
  for (const parsed of parsedPackages) {
    const requires = dependenciesForLegacyEntry(parsed.name, parsed.version, dependencies);
    for (const [dependencyName, requestedRange] of Object.entries(requires)) {
      const candidates = packageByName.get(dependencyName) || [];
      if (candidates.length !== 1) continue;
      relationships.push({
        fromName: parsed.name,
        fromVersion: parsed.version,
        toName: dependencyName,
        toVersion: candidates[0].version,
        requestedRange,
        source: 'package-lock.json',
      });
    }
  }

  return {
    packages: parsedPackages,
    relationships,
    directResolved,
    directRanges,
  };
}

function dependenciesForLegacyEntry(name, version, dependencyMap) {
  const found = [];
  function walk(map) {
    for (const [entryName, entry] of Object.entries(map)) {
      if (entryName === name && (!version || entry.version === version)) {
        found.push(entry.requires || {});
      }
      if (entry.dependencies && typeof entry.dependencies === 'object') {
        walk(entry.dependencies);
      }
    }
  }
  walk(dependencyMap);
  return found[0] || {};
}

export function parseNpmLock(content) {
  let lock;
  try {
    lock = JSON.parse(content);
  } catch {
    throw new HttpError(422, 'package-lock.json contains invalid JSON.');
  }
  if (!lock || typeof lock !== 'object' || Array.isArray(lock)) {
    throw new HttpError(422, 'package-lock.json must contain a JSON object.');
  }

  if (lock.packages && typeof lock.packages === 'object') {
    return parseModernLock(lock);
  }
  if (lock.dependencies && typeof lock.dependencies === 'object') {
    return parseLegacyLock(lock);
  }
  return {
    packages: [],
    relationships: [],
    directResolved: new Map(),
  };
}
