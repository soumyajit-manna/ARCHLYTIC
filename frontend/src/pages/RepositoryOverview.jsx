import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Boxes,
  CircleAlert,
  X,
  Network,
  PackageSearch,
  Sparkles,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import Loader from '../components/common/Loader.jsx';
import { useDashboardNotifications } from '../context/DashboardNotificationContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { clearLastRepository } from '../utils/repositoryNavigation.js';
import RepositoryAnalysisSnapshot from '../components/analysis/RepositoryAnalysisSnapshot.jsx';
import AnalysisReportExport from '../components/analysis/AnalysisReportExport.jsx';
import {
  createAnalysisRequestId,
  getCachedRepositoryAnalysis,
  getRepositoryAnalysis,
} from '../services/analysis.js';
import { isRepositoryDataFresh } from '../services/repositoryDataCache.js';
import {
  getSavedRepositoryStatus,
  removeSavedRepository,
  saveRepository,
} from '../services/savedRepositories.js';

function getErrorMessage(error) {
  const message = error.response?.data?.message ||
    'Could not analyze this repository. Check your connection and try again.';
  const retryAfter = error.response?.data?.retryAfterSeconds;
  return error.response?.status === 429 && Number.isInteger(retryAfter)
    ? `${message} Retry in about ${retryAfter} seconds.`
    : message;
}

function AnalysisLoading() {
  return (
    <div className="analysis-page-state analysis-page-state--repository-loading" role="status">
      <Loader label="Analyzing repository metadata" variant="repository" />
      <span>Analyzing repository metadata from GitHub…</span>
    </div>
  );
}

function AnalysisError({ message, onRetry }) {
  return (
    <Card className="analysis-page-error" role="alert">
      <CircleAlert size={20} aria-hidden="true" />
      <p>{message}</p>
      <Button onClick={onRetry} size="small" variant="secondary">Retry analysis</Button>
    </Card>
  );
}

export default function RepositoryOverview() {
  const { owner, repo } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addNotification } = useDashboardNotifications();
  const cachedAnalysis = getCachedRepositoryAnalysis(owner, repo);
  const fetchedAtFromNavigation = location.state?.analysisFetchedAt || null;
  const analysisFromNavigation = location.state?.analysis &&
    isRepositoryDataFresh(fetchedAtFromNavigation)
    ? location.state.analysis
    : null;
  const [analysis, setAnalysis] = useState(analysisFromNavigation || cachedAnalysis?.analysis || null);
  const [analysisFetchedAt, setAnalysisFetchedAt] = useState(fetchedAtFromNavigation || cachedAnalysis?.fetchedAt || null);
  const [loading, setLoading] = useState(!analysisFromNavigation && !cachedAnalysis);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const [savedStatus, setSavedStatus] = useState(null);
  const [savedStatusLoading, setSavedStatusLoading] = useState(true);
  const [savedStatusError, setSavedStatusError] = useState('');
  const [savingRepository, setSavingRepository] = useState(false);
  const [retry, setRetry] = useState(0);
  const requestId = useRef(0);
  const analysisRequestId = useRef({ key: '', value: '' });

  function getAnalysisRequestId() {
    const key = `${owner}/${repo}`;
    if (analysisRequestId.current.key !== key) {
      analysisRequestId.current = {
        key,
        value: createAnalysisRequestId(),
      };
    }
    return analysisRequestId.current.value;
  }

  function closeRepository() {
    clearLastRepository(user?.id);
    navigate('/dashboard/repositories', {
      replace: true,
      state: { repositoryClosed: true },
    });
  }

  useEffect(() => {
    const controller = new AbortController();
    setSavedStatus(null);
    setSavedStatusLoading(true);
    setSavedStatusError('');

    getSavedRepositoryStatus(owner, repo, { signal: controller.signal })
      .then(setSavedStatus)
      .catch((statusError) => {
        if (!controller.signal.aborted) {
          setSavedStatusError(
            statusError.response?.data?.message || 'Could not check your saved-repository status.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSavedStatusLoading(false);
        }
      });

    return () => controller.abort();
  }, [owner, repo]);

  useEffect(() => {
    let active = true;
    const currentRequestId = ++requestId.current;
    setRefreshing(false);
    setRefreshError('');
    if (analysisFromNavigation && retry === 0) {
      setAnalysis(analysisFromNavigation);
      setAnalysisFetchedAt(fetchedAtFromNavigation);
      setError('');
      setLoading(false);
      return () => {
        active = false;
        requestId.current += 1;
      };
    }

    const cached = getCachedRepositoryAnalysis(owner, repo);
    if (cached && retry === 0) {
      setAnalysis(cached.analysis);
      setAnalysisFetchedAt(cached.fetchedAt);
      setError('');
      setLoading(false);
      return () => {
        active = false;
        requestId.current += 1;
      };
    }

    setLoading(true);
    setError('');
    setAnalysis(null);
    setAnalysisFetchedAt(null);

    getRepositoryAnalysis(owner, repo, {
      requestId: getAnalysisRequestId(),
      forceRefresh: retry > 0,
    })
      .then((result) => {
        if (active && currentRequestId === requestId.current) {
          setAnalysis(result);
          setAnalysisFetchedAt(
            getCachedRepositoryAnalysis(owner, repo)?.fetchedAt ||
            new Date().toISOString(),
          );
        }
      })
      .catch((requestError) => {
        if (active && currentRequestId === requestId.current) {
          setError(getErrorMessage(requestError));
        }
      })
      .finally(() => {
        if (active && currentRequestId === requestId.current) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      requestId.current += 1;
    };
  }, [owner, repo, retry, analysisFromNavigation, fetchedAtFromNavigation]);

  async function toggleSavedRepository() {
    if (savingRepository) {
      return;
    }

    setSavingRepository(true);
    setSavedStatusError('');
    try {
      if (savedStatus?.saved) {
        await removeSavedRepository(owner, repo);
        setSavedStatus({ saved: false, savedAt: null });
        addNotification({
          kind: 'saved',
          title: 'Repository removed',
          message: `${owner}/${repo} was removed from your saved repositories.`,
          href: '/dashboard/saved',
        });
      } else {
        const saved = await saveRepository(owner, repo);
        setSavedStatus({ saved: true, savedAt: saved.savedAt });
        addNotification({
          kind: 'saved',
          title: 'Repository saved',
          message: `${owner}/${repo} was added to your saved repositories.`,
          href: '/dashboard/saved',
        });
      }
    } catch (saveError) {
      setSavedStatusError(
        saveError.response?.data?.message || 'Could not update your saved repositories. Try again.',
      );
    } finally {
      setSavingRepository(false);
    }
  }

  async function refreshAnalysis() {
    if (refreshing) {
      return;
    }

    const currentRequestId = ++requestId.current;
    setRefreshing(true);
    setRefreshError('');
    try {
      const result = await getRepositoryAnalysis(owner, repo, {
        requestId: createAnalysisRequestId(),
        forceRefresh: true,
      });
      if (currentRequestId === requestId.current) {
        const fetchedAt = getCachedRepositoryAnalysis(owner, repo)?.fetchedAt ||
          new Date().toISOString();
        setAnalysis(result);
        setAnalysisFetchedAt(fetchedAt);
        navigate(`${location.pathname}${location.search}${location.hash}`, {
          replace: true,
          state: {
            ...(location.state || {}),
            analysis: result,
            analysisFetchedAt: fetchedAt,
          },
        });
      }
    } catch (requestError) {
      if (currentRequestId === requestId.current) {
        setRefreshError(getErrorMessage(requestError));
      }
    } finally {
      if (currentRequestId === requestId.current) {
        setRefreshing(false);
      }
    }
  }

  const repository = analysis?.repository;
  const architecturePath = owner && repo
    ? `/dashboard/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/architecture`
    : '/dashboard';
  const dependenciesPath = owner && repo
    ? `/dashboard/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/dependencies`
    : '/dashboard';
  const assistantPath = owner && repo
    ? `/dashboard/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/ai-assistant`
    : '/dashboard';
  const technologyPath = owner && repo
    ? `/dashboard/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/technology`
    : '/dashboard';

  return (
    <div className="analysis-dashboard">
      <div className="analysis-dashboard__toolbar">
        <Link className="repository-back-link" to="/dashboard">
          <ArrowLeft size={15} aria-hidden="true" /> Back to dashboard
        </Link>
        <button
          aria-label="Close repository and return to repositories"
          className="repository-close-button"
          onClick={closeRepository}
          title="Close repository"
          type="button"
        >
          <X size={16} aria-hidden="true" />
          <span>Close repository</span>
        </button>
        {repository && (
          <div className="repository-page__actions">
            <AnalysisReportExport
              analysis={analysis}
              analyzedAt={analysisFetchedAt}
              repositoryName={repository.fullName}
              repositoryUrl={repository.htmlUrl}
              status={analysis.unavailableSections?.length ? 'partial' : 'completed'}
            />
            <Button
              disabled={savedStatusLoading || savingRepository}
              icon={savedStatus?.saved ? BookmarkCheck : Bookmark}
              onClick={toggleSavedRepository}
              size="small"
              variant="secondary"
            >
              {savingRepository
                ? 'Saving…'
                : savedStatus?.saved
                  ? 'Remove saved'
                  : 'Save repository'}
            </Button>
            <Link
              className="button button--secondary button--small"
              state={{ analysis, analysisFetchedAt }}
              to={technologyPath}
            >
              <Boxes size={15} aria-hidden="true" /> Technology stack
            </Link>
            <Link
              className="button button--secondary button--small"
              state={{ analysis, analysisFetchedAt }}
              to={architecturePath}
            >
              <Network size={15} aria-hidden="true" /> Architecture map
            </Link>
            <Link
              className="button button--secondary button--small"
              to={dependenciesPath}
            >
              <PackageSearch size={15} aria-hidden="true" /> Dependencies
            </Link>
            <Link
              className="button button--primary button--small"
              state={{ analysis, analysisFetchedAt }}
              to={assistantPath}
            >
              <Sparkles size={15} aria-hidden="true" /> Ask AI
            </Link>
            {repository.htmlUrl && (
              <a
                className="repository-external-link"
                href={repository.htmlUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                View on GitHub <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </div>

      {location.state?.validatedUrl && (
        <p className="repository-success" role="status">
          Repository URL validated. Analysis uses live public GitHub data.
        </p>
      )}

      {savedStatusError && <p className="saved-repository-action-error" role="alert">{savedStatusError}</p>}

      {loading && <AnalysisLoading />}
      {!loading && error && (
        <AnalysisError message={error} onRetry={() => setRetry((value) => value + 1)} />
      )}

      {!loading && !error && analysis && (
        <RepositoryAnalysisSnapshot
          analysis={analysis}
          analyzedAt={analysisFetchedAt}
          onRefresh={refreshAnalysis}
          owner={owner}
          refreshing={refreshing}
          refreshError={refreshError}
          repo={repo}
        />
      )}
    </div>
  );
}
