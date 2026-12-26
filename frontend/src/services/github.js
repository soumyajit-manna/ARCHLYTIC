import api from './api.js';

const REPOSITORY_DATA_TIMEOUT_MS = 45000;

function repositoryPath(owner, repository) {
  return `/github/repository/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
}

export async function validateRepository(repositoryUrl) {
  const { data } = await api.post('/github/validate', { repositoryUrl });
  return data;
}

export async function getRepositoryOverview(owner, repository, { signal } = {}) {
  const { data } = await api.get(repositoryPath(owner, repository), {
    timeout: REPOSITORY_DATA_TIMEOUT_MS,
    signal,
  });
  return data.data;
}

export async function getRepositoryLanguages(owner, repository) {
  const { data } = await api.get(`${repositoryPath(owner, repository)}/languages`, {
    timeout: REPOSITORY_DATA_TIMEOUT_MS,
  });
  return data.data;
}

export async function getRepositoryContributors(owner, repository) {
  const { data } = await api.get(`${repositoryPath(owner, repository)}/contributors`, {
    timeout: REPOSITORY_DATA_TIMEOUT_MS,
  });
  return data.data;
}

export async function getRepositoryCommits(owner, repository) {
  const { data } = await api.get(`${repositoryPath(owner, repository)}/commits`, {
    timeout: REPOSITORY_DATA_TIMEOUT_MS,
  });
  return data.data;
}

export async function getRepositoryContents(owner, repository) {
  const { data } = await api.get(`${repositoryPath(owner, repository)}/contents`, {
    timeout: REPOSITORY_DATA_TIMEOUT_MS,
  });
  return data.data;
}
