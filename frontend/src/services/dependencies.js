import api from './api.js';
import {
  clearCachedRepositoryData,
  getCachedRepositoryData,
  getCachedRepositoryDataVersion,
  loadCachedRepositoryData,
  storeCachedRepositoryData,
} from './repositoryDataCache.js';

const DEPENDENCY_TIMEOUT_MS = 120000;

export async function getRepositoryDependencies(
  owner,
  repository,
  { signal, forceRefresh = false } = {},
) {
  const cached = getCachedRepositoryData('dependencies', owner, repository);
  if (cached && !forceRefresh) return cached.data;
  if (forceRefresh) clearCachedRepositoryData('dependencies', owner, repository);

  async function fetchDependencies() {
    const { data } = await api.get(
      `/dependencies/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`,
      {
        timeout: DEPENDENCY_TIMEOUT_MS,
        signal,
      },
    );
    return { data: data.data, fetchedAt: new Date().toISOString() };
  }

  if (signal) {
    const requestVersion = getCachedRepositoryDataVersion(
      'dependencies',
      owner,
      repository,
    );
    const result = await fetchDependencies();
    if (!signal.aborted) {
      storeCachedRepositoryData('dependencies', owner, repository, result, {
        expectedVersion: requestVersion,
      });
    }
    return result.data;
  }
  const result = await loadCachedRepositoryData(
    'dependencies',
    owner,
    repository,
    fetchDependencies,
    { force: forceRefresh },
  );
  return result.data;
}

export function getCachedRepositoryDependencies(owner, repository) {
  const cached = getCachedRepositoryData('dependencies', owner, repository);
  return cached?.data || null;
}
