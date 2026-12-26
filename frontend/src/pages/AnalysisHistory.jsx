import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  CircleAlert,
  Clock3,
  FolderGit2,
  GitFork,
  History as HistoryIcon,
  LoaderCircle,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import Loader from '../components/common/Loader.jsx';
import {
  deleteAllAnalysisHistory,
  deleteAnalysisHistory,
  listAnalysisHistory,
} from '../services/analysisHistory.js';
import {
  formatAnalysisHistoryDate,
  getAnalysisHistoryError,
  getAnalysisHistoryPageMode,
} from '../utils/analysisHistory.js';

const PAGE_SIZE = 12;
const languageOptions = [
  'JavaScript',
  'TypeScript',
  'Python',
  'Java',
  'Go',
  'Rust',
  'C#',
  'C++',
  'PHP',
  'Ruby',
  'HTML',
  'CSS',
];

function SummaryCard({ icon: Icon, label, value, detail }) {
  return (
    <Card className="analysis-history-summary-card">
      <span className="analysis-history-summary-card__icon"><Icon size={17} aria-hidden="true" /></span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </Card>
  );
}

function HistorySkeleton() {
  return (
    <div className="analysis-history-skeleton" aria-hidden="true">
      {Array.from({ length: 3 }, (_, index) => (
        <Card className="analysis-history-skeleton__card" key={index}>
          <span /><span /><span /><span />
        </Card>
      ))}
    </div>
  );
}

export default function AnalysisHistory() {
  const [history, setHistory] = useState([]);
  const [summary, setSummary] = useState({
    totalAnalyses: 0,
    uniqueRepositories: 0,
    mostRecentRepository: null,
  });
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [language, setLanguage] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const [nextOffset, setNextOffset] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [deletingAll, setDeletingAll] = useState(false);
  const requestId = useRef(0);
  const loadMoreController = useRef(null);

  const loadPage = useCallback(async ({ offset, append, signal }) => {
    const page = await listAnalysisHistory({
      search,
      language,
      status,
      sort,
      offset,
      limit: PAGE_SIZE,
      signal,
    });
    setHistory((current) => append ? [...current, ...page.history] : page.history);
    setSummary(page.summary);
    setNextOffset(page.pagination.nextOffset);
  }, [language, search, sort, status]);

  useEffect(() => {
    const controller = new AbortController();
    const currentRequestId = ++requestId.current;
    setLoading(true);
    setError('');
    setHistory([]);
    setNextOffset(null);
    loadMoreController.current?.abort();
    loadMoreController.current = null;

    loadPage({ offset: 0, append: false, signal: controller.signal })
      .catch((requestError) => {
        if (!controller.signal.aborted && currentRequestId === requestId.current) {
          setError(getAnalysisHistoryError(
            requestError,
            'Could not load your analysis history.',
          ));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && currentRequestId === requestId.current) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
      loadMoreController.current?.abort();
    };
  }, [loadPage]);

  async function handleSearch(event) {
    event.preventDefault();
    setSearch(searchInput.trim());
  }

  async function handleLoadMore() {
    if (nextOffset === null || loadingMore) return;
    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoadingMore(true);
    setError('');
    try {
      await loadPage({ offset: nextOffset, append: true, signal: controller.signal });
    } catch (requestError) {
      if (!controller.signal.aborted) {
        setError(getAnalysisHistoryError(
          requestError,
          'Could not load more analysis history.',
        ));
      }
    } finally {
      if (loadMoreController.current === controller) {
        loadMoreController.current = null;
        setLoadingMore(false);
      }
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete the ${item.fullName} analysis from your history?`)) return;
    setDeletingId(item.id);
    setDeleteError('');
    try {
      await deleteAnalysisHistory(item.id);
      setHistory((current) => current.filter((entry) => entry.id !== item.id));
      setSummary((current) => ({
        ...current,
        totalAnalyses: Math.max(0, current.totalAnalyses - 1),
      }));
      await loadPage({ offset: 0, append: false });
    } catch (requestError) {
      setDeleteError(getAnalysisHistoryError(
        requestError,
        'Could not delete this analysis history record.',
      ));
    } finally {
      setDeletingId('');
    }
  }

  async function handleDeleteAll() {
    if (!window.confirm('Delete every repository analysis from your history? This cannot be undone.')) {
      return;
    }
    setDeletingAll(true);
    setDeleteError('');
    try {
      await deleteAllAnalysisHistory();
      setHistory([]);
      setSummary({
        totalAnalyses: 0,
        uniqueRepositories: 0,
        mostRecentRepository: null,
      });
      setNextOffset(null);
    } catch (requestError) {
      setDeleteError(getAnalysisHistoryError(
        requestError,
        'Could not delete your analysis history.',
      ));
    } finally {
      setDeletingAll(false);
    }
  }

  const pageMode = getAnalysisHistoryPageMode({
    loading,
    error,
    history,
    search,
  });
  const mostRecent = summary.mostRecentRepository;

  return (
    <div className="analysis-history-page">
      <header className="analysis-history-heading">
        <div className="analysis-history-heading__icon"><HistoryIcon size={21} aria-hidden="true" /></div>
        <div>
          <span className="eyebrow">Repository intelligence</span>
          <h1>Analysis history</h1>
          <p>Revisit repository snapshots exactly as they were analyzed.</p>
        </div>
      </header>

      <div className="analysis-history-summary">
        <SummaryCard
          icon={FolderGit2}
          label="Total analyses"
          value={summary.totalAnalyses.toLocaleString()}
        />
        <SummaryCard
          icon={GitFork}
          label="Unique repositories"
          value={summary.uniqueRepositories.toLocaleString()}
        />
        <SummaryCard
          icon={Clock3}
          label="Most recent"
          value={mostRecent?.fullName || 'No analyses yet'}
          detail={mostRecent ? formatAnalysisHistoryDate(mostRecent.analyzedAt) : undefined}
        />
      </div>

      <Card className="analysis-history-toolbar">
        <form className="analysis-history-search" onSubmit={handleSearch}>
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="Search analysis history"
            maxLength={100}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by repository name"
            value={searchInput}
          />
          <Button disabled={loading} size="small" type="submit">Search</Button>
        </form>
        <label>
          <span>Language</span>
          <select onChange={(event) => setLanguage(event.target.value)} value={language}>
            <option value="">All languages</option>
            {languageOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label>
          <span>Status</span>
          <select onChange={(event) => setStatus(event.target.value)} value={status}>
            <option value="">All statuses</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
          </select>
        </label>
        <label>
          <span>Sort</span>
          <select onChange={(event) => setSort(event.target.value)} value={sort}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
        {history.length > 0 && (
          <Button
            disabled={deletingAll}
            onClick={handleDeleteAll}
            size="small"
            variant="danger"
          >
            {deletingAll ? 'Deleting…' : 'Delete all'}
            {!deletingAll && <Trash2 size={14} aria-hidden="true" />}
          </Button>
        )}
      </Card>

      {deleteError && (
        <Card className="analysis-history-error" role="alert">
          <CircleAlert size={17} aria-hidden="true" />
          <p>{deleteError}</p>
        </Card>
      )}

      {pageMode === 'loading' && (
        <div className="analysis-history-loading" role="status">
          <Loader label="Loading analysis history" />
          <span>Loading your repository history…</span>
          <HistorySkeleton />
        </div>
      )}

      {pageMode === 'error' && (
        <Card className="analysis-history-error" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p>{error}</p>
        </Card>
      )}

      {pageMode === 'empty' && (
        <Card className="analysis-history-empty">
          <span className="analysis-history-empty__icon"><HistoryIcon size={22} aria-hidden="true" /></span>
          <h2>No analysis history yet</h2>
          <p>Analyze a public repository and its snapshot will appear here.</p>
          <Button href="/dashboard/repositories" icon={ArrowUpRight} size="small">
            Analyze a repository
          </Button>
        </Card>
      )}

      {pageMode === 'empty-results' && (
        <Card className="analysis-history-empty">
          <span className="analysis-history-empty__icon"><Search size={21} aria-hidden="true" /></span>
          <h2>No matching analyses</h2>
          <p>Try another repository name or clear one of the filters.</p>
        </Card>
      )}

      {pageMode === 'list' && (
        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className="analysis-history-list"
          initial={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.22 }}
        >
          {history.map((item) => (
            <Card className="analysis-history-card" key={item.id}>
              <div className="analysis-history-card__identity">
                <span className="analysis-history-card__icon"><FolderGit2 size={18} aria-hidden="true" /></span>
                <div>
                  <h2>{item.fullName}</h2>
                  <p>{item.description || 'No description provided.'}</p>
                </div>
              </div>
              <div className="analysis-history-card__meta">
                <span><Star size={13} aria-hidden="true" /> {item.statistics?.stars ?? '—'} stars</span>
                <span><GitFork size={13} aria-hidden="true" /> {item.statistics?.forks ?? '—'} forks</span>
                <span>{item.primaryLanguage || 'Language unavailable'}</span>
                <span>{formatAnalysisHistoryDate(item.analyzedAt)}</span>
              </div>
              <div className="analysis-history-card__footer">
                <span className={`analysis-history-status analysis-history-status--${item.status}`}>
                  {item.status === 'completed' ? 'Completed' : 'Failed'}
                </span>
                <div>
                  <Link
                    className="analysis-history-card__details"
                    to={`/dashboard/history/${item.id}`}
                  >
                    View details <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                  <button
                    aria-label={`Delete ${item.fullName} analysis`}
                    disabled={deletingId === item.id}
                    onClick={() => handleDelete(item)}
                    type="button"
                  >
                    {deletingId === item.id
                      ? <LoaderCircle size={14} className="comparison-button-spinner" aria-hidden="true" />
                      : <Trash2 size={14} aria-hidden="true" />}
                  </button>
                </div>
              </div>
            </Card>
          ))}
          {nextOffset !== null && (
            <div className="analysis-history-load-more">
              <Button disabled={loadingMore} onClick={handleLoadMore} variant="secondary">
                {loadingMore ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
