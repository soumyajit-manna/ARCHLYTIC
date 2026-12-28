import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CircleAlert, Maximize2, Minimize2, Network } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import ArchitectureMap from '../components/dashboard/visualizations/ArchitectureMap.jsx';
import {
  getCachedRepositoryAnalysis,
  getCachedRepositoryArchitecture,
  getRepositoryAnalysis,
  getRepositoryArchitecture,
} from '../services/analysis.js';
import { isRepositoryDataFresh } from '../services/repositoryDataCache.js';

function getErrorMessage(error) {
  const message = error.response?.data?.message ||
    'Could not load repository architecture. Check your connection and try again.';
  const retryAfter = error.response?.data?.retryAfterSeconds;
  return error.response?.status === 429 && Number.isInteger(retryAfter)
    ? `${message} Retry in about ${retryAfter} seconds.`
    : message;
}

export default function RepositoryArchitecture() {
  const { owner, repo } = useParams();
  const location = useLocation();
  const cachedAnalysis = getCachedRepositoryAnalysis(owner, repo);
  const cachedArchitecture = getCachedRepositoryArchitecture(owner, repo);
  const fetchedAtFromNavigation = location.state?.analysisFetchedAt || null;
  const analysisFromNavigation = location.state?.analysis &&
    (location.state?.historical || isRepositoryDataFresh(fetchedAtFromNavigation))
    ? location.state.analysis
    : null;
  const [analysis, setAnalysis] = useState(analysisFromNavigation || cachedAnalysis?.analysis || null);
  const [analysisFetchedAt, setAnalysisFetchedAt] = useState(fetchedAtFromNavigation || cachedAnalysis?.fetchedAt || null);
  const [analysisError, setAnalysisError] = useState('');
  const [analysisLoading, setAnalysisLoading] = useState(!analysisFromNavigation && !cachedAnalysis);
  const [tree, setTree] = useState(cachedArchitecture?.tree || null);
  const [treeError, setTreeError] = useState('');
  const [treeLoading, setTreeLoading] = useState(!cachedArchitecture);
  const [retry, setRetry] = useState(0);
  const pageRef = useRef(null);
  const [browserFullscreen, setBrowserFullscreen] = useState(false);
  const [immersiveFallback, setImmersiveFallback] = useState(false);

  const isFullscreen = browserFullscreen || immersiveFallback;

  useEffect(() => {
    function syncFullscreen() {
      setBrowserFullscreen(
        document.fullscreenElement === pageRef.current ||
        document.webkitFullscreenElement === pageRef.current,
      );
    }
    function handleEscape(event) {
      if (event.key === 'Escape') setImmersiveFallback(false);
    }
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    document.addEventListener('keydown', handleEscape);
    syncFullscreen();
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  async function toggleFullscreen() {
    if (browserFullscreen) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      return;
    }
    if (immersiveFallback) {
      setImmersiveFallback(false);
      return;
    }

    const element = pageRef.current;
    try {
      if (element?.requestFullscreen) {
        await element.requestFullscreen();
      } else if (element?.webkitRequestFullscreen) {
        element.webkitRequestFullscreen();
      } else {
        setImmersiveFallback(true);
      }
    } catch {
      setImmersiveFallback(true);
    }
  }

  useEffect(() => {
    let active = true;
    if (analysisFromNavigation && retry === 0) {
      setAnalysis(analysisFromNavigation);
      setAnalysisFetchedAt(fetchedAtFromNavigation);
      setAnalysisError('');
      setAnalysisLoading(false);
    } else if (cachedAnalysis && retry === 0) {
      setAnalysis(cachedAnalysis.analysis);
      setAnalysisFetchedAt(cachedAnalysis.fetchedAt);
      setAnalysisError('');
      setAnalysisLoading(false);
    } else {
      setAnalysis(null);
      setAnalysisFetchedAt(null);
      setAnalysisError('');
      setAnalysisLoading(true);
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
        .catch((error) => {
          if (active) setAnalysisError(getErrorMessage(error));
        })
        .finally(() => {
          if (active) setAnalysisLoading(false);
        });
    }

    const currentTree = getCachedRepositoryArchitecture(owner, repo);
    if (currentTree && retry === 0) {
      setTree(currentTree.tree);
      setTreeError('');
      setTreeLoading(false);
    } else {
      setTree(null);
      setTreeError('');
      setTreeLoading(true);
      getRepositoryArchitecture(owner, repo, { forceRefresh: retry > 0 })
        .then((result) => {
          if (active) setTree(result);
        })
        .catch((error) => {
          if (active) setTreeError(getErrorMessage(error));
        })
        .finally(() => {
          if (active) setTreeLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [owner, repo, analysisFromNavigation, fetchedAtFromNavigation, retry]);

  const repository = analysis?.repository || tree?.repository;
  const analysisHref = `/dashboard/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const technologies = analysis?.technologyStack || [];

  return (
    <div
      className={`repository-architecture-page${isFullscreen ? ' repository-architecture-page--fullscreen' : ''}`}
      ref={pageRef}
    >
      <div className="repository-architecture-page__toolbar">
        <Link
          className="repository-back-link"
          state={analysis ? { analysis, analysisFetchedAt } : undefined}
          to={analysisHref}
        >
          <ArrowLeft size={15} aria-hidden="true" /> Back to repository analysis
        </Link>
        <button
          className="repository-architecture-page__fullscreen"
          onClick={toggleFullscreen}
          type="button"
        >
          {isFullscreen
            ? <Minimize2 size={15} aria-hidden="true" />
            : <Maximize2 size={15} aria-hidden="true" />}
          {isFullscreen ? 'Exit full screen' : 'Full screen'}
        </button>
      </div>
      <header className="repository-architecture-page__heading">
        <span className="repository-architecture-page__icon"><Network size={20} aria-hidden="true" /></span>
        <div>
          <span className="eyebrow">Default branch map</span>
          <h1>{repository?.fullName || `${owner}/${repo}`}</h1>
          <p>Explore repository files and evidence-backed technologies. Edges represent containment or detection evidence, not imports or dependencies.</p>
        </div>
      </header>

      {analysisError && (
        <div className="repository-architecture-page__notice" role="status">
          <CircleAlert size={16} aria-hidden="true" />
          <span>Technology analysis is unavailable: {analysisError}</span>
        </div>
      )}
      {!analysisError && analysisLoading && (
        <p className="repository-architecture-page__loading" role="status">
          <span className="loader__spinner" /> Loading technology evidence…
        </p>
      )}

      <ArchitectureMap
        error={treeError}
        loading={treeLoading}
        onRetry={() => setRetry((value) => value + 1)}
        owner={owner}
        repositoryName={repo}
        repository={repository}
        technologies={technologies}
        tree={tree}
      />
    </div>
  );
}
