import HttpError from '../../utils/HttpError.js';

function normalizeDependencyMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value;
}

function directDependencyEntries(dependencies, dependencyType) {
  return Object.entries(normalizeDependencyMap(dependencies))
    .filter(([name, range]) => typeof name === 'string' && typeof range === 'string')
    .map(([name, requestedRange]) => ({
      name,
      requestedRange,
      dependencyType,
      relationship: 'direct',
    }));
}

export function parsePackageJson(content) {
  let manifest;
  try {
    manifest = JSON.parse(content);
  } catch {
    throw new HttpError(422, 'package.json contains invalid JSON.');
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new HttpError(422, 'package.json must contain a JSON object.');
  }

  const production = directDependencyEntries(manifest.dependencies, 'production');
  const optional = directDependencyEntries(
    manifest.optionalDependencies,
    'production',
  );
  const development = directDependencyEntries(
    manifest.devDependencies,
    'development',
  );
  const peers = directDependencyEntries(manifest.peerDependencies, 'peer');

  const directByName = new Map();
  for (const dependency of [...production, ...optional, ...development, ...peers]) {
    const existing = directByName.get(dependency.name);
    if (!existing) {
      directByName.set(dependency.name, dependency);
      continue;
    }
    const types = new Set([
      existing.dependencyType,
      dependency.dependencyType,
    ]);
    directByName.set(dependency.name, {
      ...existing,
      dependencyType: types.size > 1 ? 'mixed' : existing.dependencyType,
    });
  }

  return {
    name: typeof manifest.name === 'string' ? manifest.name : null,
    version: typeof manifest.version === 'string' ? manifest.version : null,
    packageManager: typeof manifest.packageManager === 'string'
      ? manifest.packageManager
      : null,
    directDependencies: [...directByName.values()],
  };
}
