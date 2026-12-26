import axios from 'axios';
import semver from 'semver';

const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const DEFAULT_MAX_CACHE_ENTRIES = 5000;

function normalizePackageName(name) {
  return typeof name === 'string' ? name.trim().toLowerCase() : '';
}

function registryErrorResult(error) {
  if (error.response?.status === 404) {
    return { verified: false, reason: 'not-found' };
  }
  if (error.response?.status === 429) {
    return {
      verified: false,
      reason: 'rate-limited',
      retryAfterSeconds: Number.isInteger(error.response?.data?.retryAfterSeconds)
        ? error.response.data.retryAfterSeconds
        : undefined,
    };
  }
  return { verified: false, reason: 'unavailable' };
}

export function createNpmRegistryService({
  httpClient = axios.create({
    baseURL: 'https://registry.npmjs.org',
    timeout: 7000,
    maxContentLength: 1024 * 1024,
    maxBodyLength: 1024 * 1024,
    headers: {
      Accept: 'application/json',
      'User-Agent': 'ARCHLYTIC',
    },
  }),
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  maxCacheEntries = DEFAULT_MAX_CACHE_ENTRIES,
} = {}) {
  const cache = new Map();
  const pending = new Map();

  function readCache(key) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      cache.delete(key);
      return null;
    }
    return entry.value;
  }

  function remember(key, value, ttlMs = cacheTtlMs) {
    if (cache.size >= maxCacheEntries && !cache.has(key)) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
    cache.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  return {
    async getLatestVersion(name) {
      const normalizedName = normalizePackageName(name);
      if (!normalizedName) {
        return { verified: false, reason: 'invalid-package-name' };
      }

      const cached = readCache(normalizedName);
      if (cached) return cached;
      const inFlight = pending.get(normalizedName);
      if (inFlight) return inFlight;

      const request = (async () => {
        try {
          const response = await httpClient.get(
            `/${encodeURIComponent(normalizedName)}/latest`,
          );
          const latest = response.data?.version;
          if (!semver.valid(latest)) {
            const result = { verified: false, reason: 'invalid-version' };
            remember(normalizedName, result);
            return result;
          }
          const result = {
            verified: true,
            latestVersion: semver.clean(latest),
          };
          remember(normalizedName, result);
          return result;
        } catch (error) {
          const result = registryErrorResult(error);
          remember(normalizedName, result, 60 * 1000);
          return result;
        } finally {
          pending.delete(normalizedName);
        }
      })();
      pending.set(normalizedName, request);
      return request;
    },
  };
}
