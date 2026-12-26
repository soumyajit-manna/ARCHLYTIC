export function buildAnalysisHistoryQuery({
  search = '',
  language = '',
  status = '',
  sort = 'newest',
  offset = 0,
  limit = 12,
} = {}) {
  const params = {
    sort,
    offset,
    limit,
  };
  if (search.trim()) params.search = search.trim();
  if (language.trim()) params.language = language.trim();
  if (status) params.status = status;
  return params;
}

export function getAnalysisHistoryPageMode({
  loading,
  error,
  history,
  search,
}) {
  if (loading) return 'loading';
  if (error) return 'error';
  if (history.length) return 'list';
  return search ? 'empty-results' : 'empty';
}

export function getAnalysisHistoryError(error, fallback) {
  return error.response?.data?.message || error.message || fallback;
}

export function formatAnalysisHistoryDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
