import { parse } from 'yaml';
import HttpError from '../../utils/HttpError.js';

function stripPeerSuffix(value) {
  const index = value.indexOf('(');
  return index === -1 ? value : value.slice(0, index);
}

function parsePnpmPackageKey(key) {
  let normalized = String(key).trim();
  if (normalized.startsWith('/')) normalized = normalized.slice(1);
  normalized = stripPeerSuffix(normalized);

  if (normalized.startsWith('@')) {
    const legacyVersionSeparator = normalized.indexOf('/', normalized.indexOf('/') + 1);
    if (
      legacyVersionSeparator > 0 &&
      normalized.indexOf('@', normalized.indexOf('/') + 1) === -1
    ) {
      return {
        name: normalized.slice(0, legacyVersionSeparator),
        version: normalized.slice(legacyVersionSeparator + 1),
      };
    }
    const separator = normalized.indexOf('@', normalized.indexOf('/') + 1);
    if (separator <= 0) return null;
    return {
      name: normalized.slice(0, separator),
      version: normalized.slice(separator + 1).replace(/^\//, ''),
    };
  }

  const separator = normalized.indexOf('@');
  if (separator > 0) {
    return {
      name: normalized.slice(0, separator),
      version: normalized.slice(separator + 1).replace(/^\//, ''),
    };
  }

  const slash = normalized.indexOf('/');
  if (slash > 0) {
    return {
      name: normalized.slice(0, slash),
      version: normalized.slice(slash + 1),
    };
  }
  return null;
}

function normalizeDependencyValue(value) {
  if (typeof value === 'string') {
    return { specifier: null, version: value };
  }
  if (value && typeof value === 'object') {
    return {
      specifier: typeof value.specifier === 'string' ? value.specifier : null,
      version: typeof value.version === 'string' ? value.version : null,
    };
  }
  return { specifier: null, version: null };
}

function extractResolvedVersion(value) {
  const normalized = normalizeDependencyValue(value).version;
  if (!normalized || /^(?:link|workspace):/.test(normalized)) return null;
  const parsed = parsePnpmPackageKey(normalized);
  if (parsed) return parsed.version;
  return normalized.replace(/^npm:/, '').replace(/^\//, '');
}

function extractPackageNameAndVersion(dependency) {
  const normalized = normalizeDependencyValue(dependency).version;
  if (!normalized || /^(?:link|workspace):/.test(normalized)) return null;
  if (dependency.name && !/^(?:npm:|\/)/.test(normalized) &&
      !normalized.includes('@')) {
    return { name: dependency.name, version: normalized };
  }
  if (normalized.startsWith('npm:')) {
    const parsed = parsePnpmPackageKey(normalized.slice(4));
    return parsed;
  }
  const parsed = parsePnpmPackageKey(normalized);
  if (parsed) return parsed;
  return null;
}

function dependencyEntries(dependencies) {
  if (!dependencies || typeof dependencies !== 'object') return [];
  return Object.entries(dependencies)
    .map(([name, value]) => ({
      name,
      ...normalizeDependencyValue(value),
    }))
    .filter((item) => item.name && item.version);
}

export function parsePnpmLock(content) {
  let lock;
  try {
    lock = parse(content);
  } catch {
    throw new HttpError(422, 'pnpm-lock.yaml contains invalid YAML.');
  }
  if (!lock || typeof lock !== 'object' || Array.isArray(lock)) {
    throw new HttpError(422, 'pnpm-lock.yaml must contain a YAML object.');
  }

  const directResolved = new Map();
  const directRanges = new Map();
  const importers = lock.importers && typeof lock.importers === 'object'
    ? lock.importers
    : { '.': lock };
  for (const importer of Object.values(importers)) {
    if (!importer || typeof importer !== 'object') continue;
    for (const [name, value] of Object.entries(importer.dependencies || {})) {
      const normalized = normalizeDependencyValue(value);
      if (normalized.specifier) {
        directRanges.set(name, {
          requestedRange: normalized.specifier,
          dependencyType: 'production',
        });
      }
      const version = extractResolvedVersion(value);
      if (version) directResolved.set(name, version);
    }
    for (const [name, value] of Object.entries(importer.devDependencies || {})) {
      const normalized = normalizeDependencyValue(value);
      if (normalized.specifier) {
        const existing = directRanges.get(name);
        directRanges.set(name, {
          requestedRange: normalized.specifier,
          dependencyType: existing ? 'mixed' : 'development',
        });
      }
      const version = extractResolvedVersion(value);
      if (version) directResolved.set(name, version);
    }
  }

  const packageEntries = new Map();
  const packageMap = lock.packages && typeof lock.packages === 'object'
    ? lock.packages
    : {};
  const snapshotMap = lock.snapshots && typeof lock.snapshots === 'object'
    ? lock.snapshots
    : {};
  for (const [key, entry] of Object.entries(packageMap)) {
    const identity = parsePnpmPackageKey(key);
    if (!identity) continue;
    const snapshot = snapshotMap[key] || {};
    packageEntries.set(`${identity.name}@${identity.version}`, {
      name: identity.name,
      version: identity.version,
      dependencies: dependencyEntries({
        ...(entry?.dependencies || {}),
        ...(snapshot?.dependencies || {}),
      }),
      license: typeof entry?.license === 'string' ? entry.license : null,
    });
  }
  for (const [key, snapshot] of Object.entries(snapshotMap)) {
    const identity = parsePnpmPackageKey(key);
    if (!identity) continue;
    const keyValue = `${identity.name}@${identity.version}`;
    const existing = packageEntries.get(keyValue);
    packageEntries.set(keyValue, {
      name: identity.name,
      version: identity.version,
      dependencies: dependencyEntries(snapshot?.dependencies || {}),
      license: existing?.license || null,
    });
  }

  const relationships = [];
  for (const parsed of packageEntries.values()) {
    for (const dependency of parsed.dependencies) {
      const targetIdentity = extractPackageNameAndVersion(dependency);
      const target = targetIdentity
        ? packageEntries.get(`${targetIdentity.name}@${targetIdentity.version}`)
        : null;
      if (!target) continue;
      relationships.push({
        fromName: parsed.name,
        fromVersion: parsed.version,
        toName: target.name,
        toVersion: target.version,
        requestedRange: dependency.specifier || dependency.version,
        source: 'pnpm-lock.yaml',
      });
    }
  }

  return {
    packages: [...packageEntries.values()].map(({ dependencies, ...item }) => item),
    relationships,
    directResolved,
    directRanges,
  };
}
