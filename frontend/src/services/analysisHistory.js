import api from './api.js';
import { buildAnalysisHistoryQuery } from '../utils/analysisHistory.js';

export async function listAnalysisHistory({
  search = '',
  language = '',
  status = '',
  sort = 'newest',
  offset = 0,
  limit = 12,
  signal,
} = {}) {
  const { data } = await api.get('/analysis-history', {
    params: buildAnalysisHistoryQuery({
      search,
      language,
      status,
      sort,
      offset,
      limit,
    }),
    signal,
  });
  return data.data;
}

export async function getAnalysisHistory(id, { signal } = {}) {
  const { data } = await api.get(`/analysis-history/${encodeURIComponent(id)}`, {
    signal,
  });
  return data.data;
}

export async function deleteAnalysisHistory(id) {
  const { data } = await api.delete(`/analysis-history/${encodeURIComponent(id)}`);
  return data.data;
}

export async function deleteAllAnalysisHistory() {
  const { data } = await api.delete('/analysis-history');
  return data.data;
}
