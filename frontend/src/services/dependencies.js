import api from './api.js';

const DEPENDENCY_TIMEOUT_MS = 120000;

export async function getRepositoryDependencies(owner, repository, { signal } = {}) {
  const { data } = await api.get(
    `/dependencies/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`,
    {
      timeout: DEPENDENCY_TIMEOUT_MS,
      signal,
    },
  );
  return data.data;
}
