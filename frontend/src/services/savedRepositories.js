import api from './api.js';

const SAVED_REPOSITORY_PATH = '/saved-repositories';

function repositoryPath(owner, repository) {
  return `${SAVED_REPOSITORY_PATH}/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
}

export async function listSavedRepositories({
  search = '',
  sort = 'recent',
  offset = 0,
  limit = 12,
  signal,
} = {}) {
  const { data } = await api.get(SAVED_REPOSITORY_PATH, {
    params: { search, sort, offset, limit },
    signal,
  });
  return data.data;
}

export async function getSavedRepositoryStatus(owner, repository, { signal } = {}) {
  const { data } = await api.get(repositoryPath(owner, repository), { signal });
  return data.data;
}

export async function saveRepository(owner, repository, { signal } = {}) {
  const { data } = await api.put(repositoryPath(owner, repository), undefined, { signal });
  return data.data;
}

export async function removeSavedRepository(owner, repository, { signal } = {}) {
  const { data } = await api.delete(repositoryPath(owner, repository), { signal });
  return data.data;
}
