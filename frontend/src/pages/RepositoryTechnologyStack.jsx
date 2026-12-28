import { useEffect, useState } from 'react';
import { ArrowLeft, CircleAlert, RefreshCw } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import Loader from '../components/common/Loader.jsx';
import TechnologyStack from '../components/analysis/TechnologyStack.jsx';
import {
  getCachedRepositoryAnalysis,
  getRepositoryAnalysis,
} from '../services/analysis.js';
import { isRepositoryDataFresh } from '../services/repositoryDataCache.js';

function getErrorMessage(error) {
  return error.response?.data?.message ||
    'Could not load repository technology evidence.';
}

export default function RepositoryTechnologyStack() {
  const { owner, repo } = useParams();
  const location = useLocation();
  const cachedAnalysis = getCachedRepositoryAnalysis(owner, repo);
  const historical = Boolean(location.state?.historical);
  const fetchedAtFromNavigation = location.state?.analysisFetchedAt || null;
  const analysisFromNavigation = location.state?.analysis &&
    (historical || isRepositoryDataFresh(fetchedAtFromNavigation))
    ? location.state.analysis
    : null;
  const [analysis, setAnalysis] = useState(analysisFromNavigation || cachedAnalysis?.analysis || null);
  const [analysisFetchedAt, setAnalysisFetchedAt] = useState(fetchedAtFromNavigation || cachedAnalysis?.fetchedAt || null);
  const [loading, setLoading] = useState(!analysisFromNavigation && !cachedAnalysis);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    if (analysisFromNavigation && retry === 0) {
      setAnalysis(analysisFromNavigation);
      setAnalysisFetchedAt(fetchedAtFromNavigation);
      setLoading(false);
      setError('');
      return () => {
        active = false;
      };
    }

    const cached = getCachedRepositoryAnalysis(owner, repo);
    if (cached && retry === 0) {
      setAnalysis(cached.analysis);
      setAnalysisFetchedAt(cached.fetchedAt);
      setLoading(false);
      setError('');
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setError('');
    getRepositoryAnalysis(owner, repo, {
      skipHistory: true,
      forceRefresh: retry > 0,
    })
      .then((result) => {
        if (active) {
          setAnalysis(result);
          setAnalysisFetchedAt(
            getCachedRepositoryAnalysis(owner, repo)?.fetchedAt ||
            new Date().toISOString(),
          );
        }
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      active = false;
    };
  }, [owner, repo, analysisFromNavigation, retry]);

  const repositoryPath = `/dashboard/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const backPath = historical && typeof location.state?.returnPath === 'string'
    ? location.state.returnPath
    : repositoryPath;

  return (
    <div className="repository-technology-page">
      <div className="repository-technology-page__toolbar">
        <Link
          className="repository-back-link"
          state={analysis ? { analysis, analysisFetchedAt } : undefined}
          to={backPath}
        >
          <ArrowLeft size={15} aria-hidden="true" /> Back to repository analysis
        </Link>
        {!historical && (
          <Button
            disabled={refreshing}
            icon={RefreshCw}
            onClick={() => {
              setRefreshing(true);
              setRetry((value) => value + 1);
            }}
            size="small"
            variant="secondary"
          >
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        )}
      </div>

      {loading && (
        <div className="analysis-page-state" role="status">
          <Loader label="Loading technology stack" />
          <span>Loading evidence detected for this repository…</span>
        </div>
      )}
      {!loading && error && !analysis && (
        <Card className="analysis-page-error" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p>{error}</p>
        </Card>
      )}
      {!loading && error && analysis && (
        <Card className="analysis-page-error" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p>Refresh failed: {error} The currently cached technology stack is unchanged.</p>
        </Card>
      )}
      {!loading && analysis && (
        <TechnologyStack
          applications={analysis.technologyApplications}
          availability={analysis.availability?.technologyStack}
          repositoryLabel={`${owner}/${repo}`}
          structure={analysis.structure}
          technologies={analysis.technologyStack}
        />
      )}
    </div>
  );
}
