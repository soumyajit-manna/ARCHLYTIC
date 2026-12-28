import api from './api.js';
import {
  clearRepositoryDataCache,
  getCachedRepositoryData,
  loadCachedRepositoryData,
} from './repositoryDataCache.js';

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
  { requestId, skipHistory = false, forceRefresh = false } = {},
) {
  if (forceRefresh) clearRepositoryDataCache(owner, repository);
  const cached = getCachedRepositoryData('analysis', owner, repository);
  if (
    cached &&
    !forceRefresh &&
    (skipHistory || cached.historyRecorded)
  ) {
    return cached.analysis;
  }

  const shouldRecordHistory = !skipHistory;
  const cacheEntry = await loadCachedRepositoryData(
    'analysis',
    owner,
    repository,
    async () => {
      const path = `/analysis/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
      const { data } = await api.get(path, {
        timeout: ANALYSIS_TIMEOUT_MS,
        headers: {
          ...(requestId ? { 'X-Analysis-Request-ID': requestId } : {}),
          ...(skipHistory ? { 'X-Analysis-Skip-History': 'true' } : {}),
        },
      });
      return {
        analysis: data.data,
        fetchedAt: new Date().toISOString(),
        historyRecorded: shouldRecordHistory,
      };
    },
    {
      force: forceRefresh || Boolean(cached && shouldRecordHistory && !cached.historyRecorded),
      inFlightKey: `analysis:${encodeURIComponent(owner.trim().toLowerCase())}/${encodeURIComponent(repository.trim().toLowerCase())}:${shouldRecordHistory ? 'history' : 'silent'}`,
    },
  );
  return cacheEntry.analysis;
}

export function getCachedRepositoryAnalysis(owner, repository) {
  const cached = getCachedRepositoryData('analysis', owner, repository);
  return cached
    ? { analysis: cached.analysis, fetchedAt: cached.fetchedAt }
    : null;
}

export function getCachedRepositoryHealthScore(owner, repository) {
  const cached = getCachedRepositoryData('health-score', owner, repository);
  if (cached) return cached;
  return getCachedRepositoryAnalysis(owner, repository)?.analysis?.healthScore || null;
}

export async function getRepositoryHealthScore(
  owner,
  repository,
  { forceRefresh = false } = {},
) {
  if (!forceRefresh) {
    const cachedAssessment = getCachedRepositoryData('health-score', owner, repository);
    if (cachedAssessment) return cachedAssessment;
    const cachedAnalysis = getCachedRepositoryAnalysis(owner, repository);
    if (cachedAnalysis?.analysis?.healthScore) {
      return cachedAnalysis.analysis.healthScore;
    }
  }

  const assessment = await loadCachedRepositoryData(
    'health-score',
    owner,
    repository,
    async () => {
      const path = `/analysis/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/health-score`;
      const { data } = await api.get(path, { timeout: ANALYSIS_TIMEOUT_MS });
      return data.data;
    },
    { force: forceRefresh },
  );
  return assessment;
}

export async function getRepositoryArchitecture(owner, repository, { forceRefresh = false } = {}) {
  const cached = getCachedRepositoryData('architecture', owner, repository);
  if (cached && !forceRefresh) return cached.tree;
  const result = await loadCachedRepositoryData(
    'architecture',
    owner,
    repository,
    async () => {
      const path = `/analysis/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/tree`;
      const { data } = await api.get(path, { timeout: ANALYSIS_TIMEOUT_MS });
      return { tree: data.data, fetchedAt: new Date().toISOString() };
    },
    { force: forceRefresh },
  );
  return result.tree;
}

export function getCachedRepositoryArchitecture(owner, repository) {
  const cached = getCachedRepositoryData('architecture', owner, repository);
  return cached ? { tree: cached.tree, fetchedAt: cached.fetchedAt } : null;
}
