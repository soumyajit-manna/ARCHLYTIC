const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 60;

export function createTimedCache({
  ttlMs = CACHE_TTL_MS,
  maxEntries = MAX_CACHE_ENTRIES,
  now = () => Date.now(),
} = {}) {
  const entries = new Map();
  const inFlight = new Map();
  const generations = new Map();

  function getEntry(key) {
    const entry = entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= now()) {
      entries.delete(key);
      return null;
    }
    entries.delete(key);
    entries.set(key, entry);
    return entry;
  }

  function set(key, value) {
    entries.delete(key);
    entries.set(key, {
      value,
      storedAt: now(),
      expiresAt: now() + ttlMs,
    });
    while (entries.size > maxEntries) {
      entries.delete(entries.keys().next().value);
    }
  }

  function invalidate(key) {
    entries.delete(key);
    generations.set(key, (generations.get(key) || 0) + 1);
    for (const pendingKey of inFlight.keys()) {
      if (pendingKey === key || pendingKey.startsWith(`${key}:`)) {
        inFlight.delete(pendingKey);
      }
    }
  }

  function getVersion(key) {
    return generations.get(key) || 0;
  }

  function getOrLoad(key, loader, { force = false, inFlightKey = key } = {}) {
    if (!force) {
      const cached = getEntry(key);
      if (cached) return Promise.resolve(cached.value);
    }

    let generation = generations.get(key) || 0;
    const pending = inFlight.get(inFlightKey);
    if (
      pending &&
      pending.generation === generation &&
      (!force || pending.force)
    ) {
      return pending.promise;
    }

    if (force) {
      generation += 1;
      generations.set(key, generation);
    }

    const request = Promise.resolve()
      .then(loader)
      .then((value) => {
        if ((generations.get(key) || 0) === generation) set(key, value);
        return value;
      })
      .finally(() => {
        if (inFlight.get(inFlightKey)?.promise === request) {
          inFlight.delete(inFlightKey);
        }
      });
    inFlight.set(inFlightKey, { force, generation, promise: request });
    return request;
  }

  return { getEntry, getOrLoad, getVersion, invalidate, set };
}

const repositoryDataCache = createTimedCache();

function repositoryKey(owner, repository) {
  return `${encodeURIComponent(owner.trim().toLowerCase())}/${encodeURIComponent(repository.trim().toLowerCase())}`;
}

function cacheKey(resource, owner, repository) {
  return `${resource}:${repositoryKey(owner, repository)}`;
}

export function getCachedRepositoryData(resource, owner, repository) {
  const entry = repositoryDataCache.getEntry(cacheKey(resource, owner, repository));
  return entry?.value || null;
}

export function loadCachedRepositoryData(
  resource,
  owner,
  repository,
  loader,
  { force = false, inFlightKey } = {},
) {
  const key = cacheKey(resource, owner, repository);
  return repositoryDataCache.getOrLoad(key, loader, {
    force,
    inFlightKey: inFlightKey || key,
  });
}

export function getCachedRepositoryDataVersion(resource, owner, repository) {
  return repositoryDataCache.getVersion(cacheKey(resource, owner, repository));
}

export function storeCachedRepositoryData(
  resource,
  owner,
  repository,
  value,
  { expectedVersion } = {},
) {
  const key = cacheKey(resource, owner, repository);
  if (
    expectedVersion === undefined ||
    expectedVersion === repositoryDataCache.getVersion(key)
  ) {
    repositoryDataCache.set(key, value);
  }
}

export function clearRepositoryDataCache(owner, repository) {
  for (const resource of ['analysis', 'architecture', 'dependencies', 'health-score']) {
    repositoryDataCache.invalidate(cacheKey(resource, owner, repository));
  }
}

export function clearCachedRepositoryData(resource, owner, repository) {
  repositoryDataCache.invalidate(cacheKey(resource, owner, repository));
}

export const REPOSITORY_DATA_CACHE_TTL_MS = CACHE_TTL_MS;

export function isRepositoryDataFresh(fetchedAt) {
  const timestamp = Date.parse(fetchedAt);
  if (!Number.isFinite(timestamp)) return false;
  const age = Date.now() - timestamp;
  return age >= 0 && age <= CACHE_TTL_MS;
}
