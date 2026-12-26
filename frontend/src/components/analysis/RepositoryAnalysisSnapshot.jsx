import {
  CircleAlert,
  CircleUserRound,
  Code2,
  Eye,
  GitFork,
  RefreshCw,
  Star,
  UsersRound,
} from 'lucide-react';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';
import AnalysisMetric from './AnalysisMetric.jsx';
import RepositoryInsights from './RepositoryInsights.jsx';
import RepositoryStructure from './RepositoryStructure.jsx';
import TechnologyStack from './TechnologyStack.jsx';
import ArchitectureMap from '../dashboard/visualizations/ArchitectureMap.jsx';
import CommitActivityChart from '../dashboard/visualizations/CommitActivityChart.jsx';
import ContributorChart from '../dashboard/visualizations/ContributorChart.jsx';
import LanguageChart from '../dashboard/visualizations/LanguageChart.jsx';
import RepositoryHealthChart from '../dashboard/visualizations/RepositoryHealthChart.jsx';
import RepositorySizeChart from '../dashboard/visualizations/RepositorySizeChart.jsx';

const analysisSections = [
  { id: 'analysis-language-analytics', label: 'Languages' },
  { id: 'analysis-commit-activity', label: 'Commit activity' },
  { id: 'analysis-contributor-insights', label: 'Contributors' },
  { id: 'analysis-repository-health', label: 'Health' },
  { id: 'analysis-repository-size', label: 'Size' },
  { id: 'analysis-repository-structure', label: 'Structure' },
  { id: 'analysis-technology-stack', label: 'Technology stack' },
  { id: 'analysis-repository-insights', label: 'Insights' },
];

function formatNumber(value) {
  return value === null || value === undefined
    ? 'Unavailable'
    : new Intl.NumberFormat().format(value);
}

function formatAnalyzedAt(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
}

function PartialDataNotice({ sections }) {
  if (!sections?.length) return null;
  return (
    <Card className="analysis-partial-notice" role="status">
      <CircleAlert size={18} aria-hidden="true" />
      <div>
        <strong>Some sections could not be loaded</strong>
        <ul>
          {sections.map(({ section, message, retryAfterSeconds }) => (
            <li key={section}>
              <span>{section}: {message}</span>
              {Number.isInteger(retryAfterSeconds) && (
                <small> Retry in about {retryAfterSeconds} seconds.</small>
              )}
            </li>
          ))}
        </ul>
        <p>Other available analysis is still shown below.</p>
      </div>
    </Card>
  );
}

export default function RepositoryAnalysisSnapshot({
  analysis,
  analyzedAt,
  historical = false,
  onRefresh,
  refreshing = false,
  refreshError = '',
  owner,
  repo,
}) {
  const repository = analysis.repository;
  const healthMetrics = analysis.health?.metrics;
  const analyzedAtLabel = formatAnalyzedAt(analyzedAt);

  return (
    <>
      <header className="analysis-repository-header">
        <div className="analysis-repository-header__identity">
          {repository.owner?.avatarUrl
            ? <img alt="" src={repository.owner.avatarUrl} />
            : <span className="analysis-repository-header__avatar-fallback"><CircleUserRound size={23} /></span>}
          <div>
            <span className="eyebrow">
              {historical ? 'Historical repository snapshot' : 'Live public repository analysis'}
            </span>
            <h1>{repository.fullName}</h1>
            <p>{repository.description || 'No description provided by this repository.'}</p>
          </div>
        </div>
        <span className="analysis-repository-owner">
          {repository.owner?.username || owner} · {repository.defaultBranch || 'Default branch unavailable'}
        </span>
      </header>

      <div className="analysis-freshness">
        <span aria-live="polite">
          {analyzedAtLabel
            ? <>
                {historical ? 'Historical snapshot analyzed' : 'Analysis fetched'}{' '}
                <time dateTime={analyzedAt}>{analyzedAtLabel}</time>
              </>
            : 'Analysis date unavailable.'}
        </span>
        {!historical && onRefresh && (
          <Button
            disabled={refreshing}
            icon={RefreshCw}
            onClick={onRefresh}
            size="small"
            variant="secondary"
          >
            {refreshing ? 'Refreshing…' : 'Refresh analysis'}
          </Button>
        )}
      </div>
      {refreshError && (
        <Card className="analysis-refresh-error" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          <p>Refresh failed: {refreshError} The currently displayed analysis is unchanged.</p>
        </Card>
      )}

      <PartialDataNotice sections={analysis.unavailableSections} />

      <div className="analysis-metrics-grid">
        <AnalysisMetric icon={Star} label="Stars" value={formatNumber(healthMetrics?.stars)} />
        <AnalysisMetric icon={GitFork} label="Forks" value={formatNumber(healthMetrics?.forks)} />
        <AnalysisMetric icon={Eye} label="Watchers" value={formatNumber(healthMetrics?.watchers)} />
        <AnalysisMetric icon={CircleAlert} label="Open issues" value={formatNumber(healthMetrics?.openIssues)} />
        <AnalysisMetric
          icon={Code2}
          label="Languages"
          value={formatNumber(analysis.languages?.languageCount)}
        />
        <AnalysisMetric
          icon={UsersRound}
          label="Contributors returned"
          value={formatNumber(analysis.contributors?.totalContributorsReturned)}
          detail={analysis.contributors?.isComplete === false ? 'API sample is incomplete' : undefined}
        />
      </div>

      <nav aria-label="Jump to analysis section" className="analysis-section-nav">
        <span>Jump to</span>
        {analysisSections.map(({ id, label }) => (
          <a href={`#${id}`} key={id}>{label}</a>
        ))}
      </nav>

      <div className="analysis-content-grid">
        <LanguageChart analysis={analysis.languages} />
        <CommitActivityChart analysis={analysis.commits} />
        <ContributorChart analysis={analysis.contributors} />
        <RepositoryHealthChart
          className="visualization-section--wide"
          health={analysis.health}
          structure={analysis.structure}
          technologies={analysis.technologyStack}
        />
        <RepositorySizeChart sizeInKilobytes={healthMetrics?.size} />
        <RepositoryStructure analysis={analysis.structure} />
        <TechnologyStack
          availability={analysis.availability?.technologyStack}
          structure={analysis.structure}
          technologies={analysis.technologyStack}
        />
        <RepositoryInsights insights={analysis.insights} structure={analysis.structure} />
      </div>

      {analysis.architecture && (
        <section className="analysis-architecture-snapshot" aria-label="Historical architecture information">
          <div className="analysis-section__heading">
            <div>
              <span className="eyebrow">Stored architecture</span>
              <h2>Architecture snapshot</h2>
            </div>
            <p>This architecture map is from the saved historical analysis.</p>
          </div>
          <ArchitectureMap
            error=""
            loading={false}
            onRetry={() => {}}
            owner={owner || repository.owner?.username}
            repositoryName={repo || repository.name}
            repository={repository}
            technologies={analysis.technologyStack || []}
            tree={analysis.architecture}
          />
        </section>
      )}
    </>
  );
}
