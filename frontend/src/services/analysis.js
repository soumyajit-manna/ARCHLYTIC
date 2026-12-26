import api from './api.js';

const ANALYSIS_TIMEOUT_MS = 45000;

export function createAnalysisRequestId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function getRepositoryAnalysis(
  owner,
  repository,
  { requestId, skipHistory = false } = {},
) {
  const path = `/analysis/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
  const { data } = await api.get(path, {
    timeout: ANALYSIS_TIMEOUT_MS,
    headers: {
      ...(requestId ? { 'X-Analysis-Request-ID': requestId } : {}),
      ...(skipHistory ? { 'X-Analysis-Skip-History': 'true' } : {}),
    },
  });
  return data.data;
}

export async function getRepositoryArchitecture(owner, repository) {
  const path = `/analysis/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/tree`;
  const { data } = await api.get(path, { timeout: ANALYSIS_TIMEOUT_MS });
  return data.data;
}
