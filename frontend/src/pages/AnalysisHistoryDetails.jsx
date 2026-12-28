import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Boxes, CircleAlert, History as HistoryIcon } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import Loader from '../components/common/Loader.jsx';
import RepositoryAnalysisSnapshot from '../components/analysis/RepositoryAnalysisSnapshot.jsx';
import AnalysisReportExport from '../components/analysis/AnalysisReportExport.jsx';
import { getAnalysisHistory } from '../services/analysisHistory.js';
import {
  formatAnalysisHistoryDate,
  getAnalysisHistoryError,
} from '../utils/analysisHistory.js';
import { getRepositoryOverviewPath } from '../utils/repositoryNavigation.js';

export default function AnalysisHistoryDetails() {
  const { id } = useParams();
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getAnalysisHistory(id, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setHistory(result);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setError(getAnalysisHistoryError(
            requestError,
            'Could not load this historical analysis.',
          ));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id]);

  if (loading) {
    return (
      <div className="analysis-history-details-state" role="status">
        <Loader label="Loading historical analysis" />
        <span>Loading the stored analysis snapshot…</span>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="analysis-history-details-error" role="alert">
        <CircleAlert size={18} aria-hidden="true" />
        <p>{error}</p>
        <Button href="/dashboard/history" size="small" variant="secondary">
          Back to history
        </Button>
      </Card>
    );
  }

  const repositoryPath = getRepositoryOverviewPath({
    owner: history.owner,
    repo: history.repository,
  });

  return (
    <div className="analysis-history-details">
      <div className="analysis-history-details__toolbar">
        <Link className="repository-back-link" to="/dashboard/history">
          <ArrowLeft size={15} aria-hidden="true" /> Back to analysis history
        </Link>
        <div className="analysis-history-details__actions">
          {history.status === 'completed' && history.analysis && (
            <Link
              className="button button--secondary button--small"
              state={{
                analysis: history.analysis,
                analysisFetchedAt: history.analyzedAt,
                historical: true,
                returnPath: `/dashboard/history/${encodeURIComponent(id)}`,
              }}
              to={`${repositoryPath}/technology`}
            >
              <Boxes size={15} aria-hidden="true" /> Technology stack
            </Link>
          )}
          <AnalysisReportExport
            analysis={history.analysis}
            analyzedAt={history.analyzedAt}
            failure={history.failure}
            historical
            repositoryName={history.fullName}
            repositoryUrl={history.repositoryUrl}
            status={history.status}
          />
          <Button href={repositoryPath} icon={ArrowUpRight} size="small">
            Analyze again
          </Button>
        </div>
      </div>

      <Card className="analysis-history-snapshot-banner">
        <span><HistoryIcon size={18} aria-hidden="true" /></span>
        <div>
          <strong>Historical snapshot</strong>
          <p>
            This result was saved on {formatAnalysisHistoryDate(history.analyzedAt)}.
            It is displayed exactly as stored and does not run a new GitHub or Gemini analysis.
          </p>
        </div>
      </Card>

      {history.status === 'completed' && history.analysis ? (
        <RepositoryAnalysisSnapshot
          analysis={history.analysis}
          analyzedAt={history.analyzedAt}
          historical
          owner={history.owner}
          repo={history.repository}
        />
      ) : (
        <Card className="analysis-history-details-failed" role="status">
          <CircleAlert size={20} aria-hidden="true" />
          <div>
            <h2>This analysis was not completed</h2>
            <p>{history.failure?.message || 'The stored analysis failed.'}</p>
            {history.failure?.unavailableSections?.length > 0 && (
              <ul>
                {history.failure.unavailableSections.map((section) => (
                  <li key={section.section}>{section.section}: {section.message}</li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}

      {history.repositoryUrl && (
        <a
          className="analysis-history-details__github"
          href={history.repositoryUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          View repository on GitHub <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
