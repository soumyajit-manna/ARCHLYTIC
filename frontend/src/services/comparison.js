import api from './api.js';

const COMPARISON_TIMEOUT_MS = 90000;

export async function compareRepositories(repositories) {
  const { data } = await api.post(
    '/comparison',
    { repositories },
    { timeout: COMPARISON_TIMEOUT_MS },
  );
  return data.data;
}
