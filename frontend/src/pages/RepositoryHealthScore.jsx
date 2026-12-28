import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ChevronDown,
  CircleAlert,
  Code2,
  Filter,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link, useParams } from 'react-router-dom';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import Loader from '../components/common/Loader.jsx';
import {
  getCachedRepositoryHealthScore,
  getRepositoryHealthScore,
} from '../services/analysis.js';

const CATEGORY_PRESENTATION = {
  documentation: {
    icon: BookOpen,
    summary: 'Guides, setup clarity, and project documentation.',
  },
  dependencies: {
    icon: PackageCheck,
    summary: 'Manifest and lockfile evidence for supported ecosystems.',
  },
  security: {
    icon: ShieldCheck,
    summary: 'Repository security signals and workflow permissions.',
  },
  maintenance: {
    icon: Activity,
    summary: 'Repository activity and automated maintenance signals.',
  },
  codeQuality: {
    icon: Code2,
    summary: 'Test, lint, formatting, type-check, and CI configuration.',
  },
};

const STATUS_LABELS = {
  excellent: 'Excellent',
  good: 'Good',
  moderate: 'Moderate',
  'needs-improvement': 'Needs improvement',
  poor: 'Poor',
  'insufficient-evidence': 'Insufficient evidence',
  unavailable: 'Unavailable',
  'not-applicable': 'Not applicable',
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  informational: 'Informational',
};

function statusLabel(status) {
  return STATUS_LABELS[status] || 'Unavailable';
}

function AnimatedScore({ score }) {
  const prefersReducedMotion = useReducedMotion();
  const [displayScore, setDisplayScore] = useState(
    prefersReducedMotion ? score || 0 : 0,
  );

  useEffect(() => {
    if (score === null || prefersReducedMotion) {
      setDisplayScore(score || 0);
      return undefined;
    }

    let frameId;
    const startedAt = performance.now();
    const duration = 900;
    const animate = (now) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      setDisplayScore(Math.round(score * (1 - (1 - progress) ** 3)));
      if (progress < 1) frameId = requestAnimationFrame(animate);
    };
    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [prefersReducedMotion, score]);

  return score === null ? '—' : displayScore;
}

function ScoreGauge({ score, status }) {
  const prefersReducedMotion = useReducedMotion();
  const radius = 68;
  const circumference = 2 * Math.PI * radius;
  const safeScore = Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0;
  const strokeOffset = circumference * (1 - safeScore / 100);
  const transition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 1.25, ease: 'easeOut' };

  return (
    <div className={`health-score-gauge health-score-gauge--${status || 'unavailable'}`}>
      <svg
        aria-label={`Health score ${score === null ? 'unavailable' : `${score} out of 100`}`}
        className="health-score-gauge__svg"
        role="img"
        viewBox="0 0 160 160"
      >
        <circle
          className="health-score-gauge__track"
          cx="80"
          cy="80"
          r={radius}
          strokeDasharray={circumference}
        />
        <motion.circle
          animate={{ strokeDashoffset: strokeOffset }}
          className="health-score-gauge__progress"
          cx="80"
          cy="80"
          initial={prefersReducedMotion ? false : { strokeDashoffset: circumference }}
          r={radius}
          strokeDasharray={circumference}
          transition={transition}
        />
      </svg>
      <div className="health-score-gauge__value">
        <span><AnimatedScore score={score} /></span>
        <small>out of 100</small>
      </div>
    </div>
  );
}

function Metric({ label, value, detail }) {
  return (
    <div className="health-score-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function CategoryCard({ category, findingCount, index, prefersReducedMotion }) {
  const presentation = CATEGORY_PRESENTATION[category.id] || {
    icon: CircleAlert,
    summary: 'Repository evidence for this assessment category.',
  };
  const Icon = presentation.icon;
  const checkCounts = category.checks.reduce((counts, check) => {
    counts[check.status] = (counts[check.status] || 0) + 1;
    return counts;
  }, {});
  const totalChecks = category.checks.length;
  const progress = Number.isFinite(category.score) ? category.score : 0;

  return (
    <motion.article
      animate={{ opacity: 1, y: 0 }}
      className={`health-category-card health-category-card--${category.status}`}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
      transition={{ delay: prefersReducedMotion ? 0 : index * 0.07, duration: 0.32 }}
    >
      <div className="health-category-card__top">
        <span className="health-category-card__icon"><Icon size={17} aria-hidden="true" /></span>
        <span className={`health-status health-status--${category.status}`}>
          {statusLabel(category.status)}
        </span>
      </div>
      <div className="health-category-card__score">
        <h3>{category.label}</h3>
        <strong>{category.score === null ? '—' : category.score}</strong>
      </div>
      <div
        aria-label={`${category.label} score`}
        aria-valuemax="100"
        aria-valuemin="0"
        aria-valuenow={category.score === null ? undefined : category.score}
        className="health-progress"
        role="progressbar"
      >
        <motion.span
          animate={{ width: `${progress}%` }}
          className="health-progress__fill"
          initial={prefersReducedMotion ? false : { width: '0%' }}
          transition={{ delay: prefersReducedMotion ? 0 : index * 0.07 + 0.15, duration: 0.7, ease: 'easeOut' }}
        />
      </div>
      <p>{presentation.summary}</p>
      <div className="health-category-card__meta">
        <span>{category.coverage ?? 0}% evidence coverage</span>
        <span>{checkCounts.observed || 0}/{totalChecks} checks assessed</span>
        <span>{findingCount} {findingCount === 1 ? 'finding' : 'findings'}</span>
      </div>
    </motion.article>
  );
}

export default function RepositoryHealthScore() {
  const { owner, repo } = useParams();
  const [assessment, setAssessment] = useState(() =>
    getCachedRepositoryHealthScore(owner, repo));
  const [loading, setLoading] = useState(!assessment);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [severityFilter, setSeverityFilter] = useState('all');
  const prefersReducedMotion = useReducedMotion();
  const repositoryPath = `/dashboard/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  useEffect(() => {
    let active = true;
    const cached = retry === 0
      ? getCachedRepositoryHealthScore(owner, repo)
      : null;
    if (cached) {
      setAssessment(cached);
      setLoading(false);
      setError('');
      return () => {
        active = false;
      };
    }

    if (retry === 0) setAssessment(null);
    setLoading(!assessment || retry === 0);
    setRefreshing(retry > 0 && Boolean(assessment));
    setError('');
    getRepositoryHealthScore(owner, repo, { forceRefresh: retry > 0 })
      .then((result) => {
        if (active) setAssessment(result);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              'Could not load the repository health assessment.',
          );
        }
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
  }, [owner, repo, retry]);

  const score = assessment?.score ?? null;
  const categories = Array.isArray(assessment?.categories)
    ? assessment.categories
    : [];
  const findings = Array.isArray(assessment?.findings)
    ? assessment.findings
    : [];
  const recommendations = Array.isArray(assessment?.recommendations)
    ? assessment.recommendations
    : [];
  const unavailableChecks = Array.isArray(assessment?.unavailableChecks)
    ? assessment.unavailableChecks
    : [];
  const severities = ['all', 'critical', 'high', 'medium', 'low', 'informational'];
  const visibleFindings = severityFilter === 'all'
    ? findings
    : findings.filter((finding) => finding.severity === severityFilter);
  const totalChecks = assessment?.checkCounts
    ? assessment.checkCounts.completed +
      assessment.checkCounts.unavailable +
      assessment.checkCounts.notApplicable
    : 0;

  return (
    <main className="repository-health-page">
      <div className="repository-health-page__toolbar">
        <Link className="repository-back-link" to={repositoryPath}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to repository analysis
        </Link>
        <Button
          disabled={refreshing || loading}
          icon={RefreshCw}
          onClick={() => setRetry((value) => value + 1)}
          size="small"
          variant="secondary"
        >
          {refreshing ? 'Refreshing…' : 'Refresh assessment'}
        </Button>
      </div>

      <header className="repository-health-heading">
        <span className="repository-health-heading__icon"><ShieldCheck size={20} aria-hidden="true" /></span>
        <div>
          <span className="eyebrow">Repository health assessment</span>
          <h1>{owner}/{repo}</h1>
          <p>A transparent, evidence-based snapshot of repository health signals.</p>
        </div>
      </header>

      {loading && (
        <div className="analysis-page-state" role="status">
          <Loader label="Assessing repository health" />
          <span>Reviewing repository evidence from GitHub…</span>
        </div>
      )}
      {!loading && error && !assessment && (
        <Card className="analysis-page-error" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p>{error}</p>
          <Button onClick={() => setRetry((value) => value + 1)} size="small" variant="secondary">
            Retry assessment
          </Button>
        </Card>
      )}
      {!loading && error && assessment && (
        <div className="repository-health-notice" role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>Refresh failed: {error} The displayed assessment is unchanged.</span>
        </div>
      )}
      {!loading && assessment && (
        <>
          <motion.section
            animate={{ opacity: 1, y: 0 }}
            className="repository-health-overview"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            transition={{ duration: 0.35 }}
          >
            <div className="repository-health-overview__score">
              <ScoreGauge score={score} status={assessment.status} />
              <div className="repository-health-overview__summary">
                <span className="eyebrow">Overall health</span>
                <h2>{statusLabel(assessment.status)}</h2>
                <p>
                  {score === null
                    ? 'There is not enough verified evidence to calculate a reliable score.'
                    : assessment.status === 'insufficient-evidence'
                      ? 'This score is based on limited evidence and should not be treated as a complete assessment.'
                      : 'The score is normalized across checks with available repository evidence.'}
                </p>
              </div>
            </div>
            <div className="repository-health-overview__metrics">
              <Metric
                detail="of applicable checks assessed"
                label="Assessment coverage"
                value={`${assessment.coverage ?? 0}%`}
              />
              <Metric
                detail="based on evidence coverage"
                label="Confidence"
                value={assessment.confidence || 'insufficient'}
              />
              <Metric
                detail={`${assessment.checkCounts?.unavailable || 0} unavailable · ${assessment.checkCounts?.notApplicable || 0} not applicable`}
                label="Checks completed"
                value={`${assessment.checkCounts?.completed || 0}/${totalChecks}`}
              />
            </div>
          </motion.section>

          {assessment.status === 'insufficient-evidence' && (
            <div className="repository-health-notice" role="status">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>The available evidence is below the 50% threshold; no health status should be inferred from this score.</span>
            </div>
          )}

          <section className="repository-health-section" aria-labelledby="health-categories-title">
            <div className="repository-health-section__heading">
              <div>
                <span className="eyebrow">Score breakdown</span>
                <h2 id="health-categories-title">Health by category</h2>
              </div>
              <span>{categories.length} weighted categories</span>
            </div>
            <div className="health-category-grid">
              {categories.map((category, index) => (
                <CategoryCard
                  category={category}
                  findingCount={findings.filter((finding) =>
                    finding.category === category.label).length}
                  index={index}
                  key={category.id}
                  prefersReducedMotion={prefersReducedMotion}
                />
              ))}
            </div>
          </section>

          <section className="repository-health-section" aria-labelledby="health-findings-title">
            <div className="repository-health-section__heading">
              <div>
                <span className="eyebrow">Evidence-backed issues</span>
                <h2 id="health-findings-title">Findings</h2>
              </div>
              <span>{findings.length} observed findings</span>
            </div>
            <div className="health-finding-filters" role="group" aria-label="Filter findings by severity">
              <span><Filter size={13} aria-hidden="true" /> Severity</span>
              {severities.map((severity) => {
                const count = severity === 'all'
                  ? findings.length
                  : findings.filter((finding) => finding.severity === severity).length;
                return (
                  <button
                    aria-pressed={severityFilter === severity}
                    className={severityFilter === severity ? 'health-finding-filter is-active' : 'health-finding-filter'}
                    key={severity}
                    onClick={() => setSeverityFilter(severity)}
                    type="button"
                  >
                    {severity === 'all' ? 'All' : statusLabel(severity)}
                    <small>{count}</small>
                  </button>
                );
              })}
            </div>
            {visibleFindings.length > 0 ? (
              <div className="health-findings-list">
                {visibleFindings.map((finding, index) => (
                  <motion.article
                    animate={{ opacity: 1, y: 0 }}
                    className={`health-finding health-finding--${finding.severity}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    key={finding.id}
                    transition={{ delay: prefersReducedMotion ? 0 : index * 0.035, duration: 0.25 }}
                  >
                    <details>
                      <summary>
                        <span className={`health-finding__severity health-finding__severity--${finding.severity}`}>
                          {statusLabel(finding.severity)}
                        </span>
                        {finding.certainty === 'potential' && (
                          <span className="health-finding__certainty">Potential concern</span>
                        )}
                        <span className="health-finding__title">{finding.title}</span>
                        <span className="health-finding__category">{finding.category}</span>
                        <ChevronDown className="health-finding__chevron" size={16} aria-hidden="true" />
                      </summary>
                      <div className="health-finding__details">
                        <p>{finding.description}</p>
                        <div className="health-finding__evidence">
                          <strong>Evidence</strong>
                          <ul>
                            {(finding.evidence || []).map((item, evidenceIndex) => (
                              <li key={`${finding.id}:${item.source}:${item.path || evidenceIndex}`}>
                                <span>{item.source}</span>
                                {item.path
                                  ? <code>{item.path}</code>
                                  : <small>Repository metadata or file absence observed</small>}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="health-finding__recommendation">
                          <strong>Suggested improvement</strong>
                          <p>{finding.recommendation}</p>
                        </div>
                      </div>
                    </details>
                  </motion.article>
                ))}
              </div>
            ) : (
              <p className="health-empty-state">
                {findings.length
                  ? `No ${statusLabel(severityFilter).toLowerCase()} findings match this filter.`
                  : 'No observed findings were generated from the available repository evidence.'}
              </p>
            )}
          </section>

          {unavailableChecks.length > 0 && (
            <section className="repository-health-section" aria-labelledby="health-unavailable-title">
              <div className="repository-health-section__heading">
                <div>
                  <span className="eyebrow">Not counted as clean</span>
                  <h2 id="health-unavailable-title">Checks unavailable</h2>
                </div>
                <span>{unavailableChecks.length} checks</span>
              </div>
              <div className="health-unavailable-list">
                {unavailableChecks.map((check) => (
                  <div className="health-unavailable-item" key={check.id}>
                    <CircleAlert size={15} aria-hidden="true" />
                    <div>
                      <strong>{check.category}: {check.label}</strong>
                      <p>{check.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="repository-health-section" aria-labelledby="health-recommendations-title">
            <div className="repository-health-section__heading">
              <div>
                <span className="eyebrow">Prioritized next steps</span>
                <h2 id="health-recommendations-title">How to Improve Repository Health</h2>
              </div>
              <span>{recommendations.length} recommendations</span>
            </div>
            {recommendations.length > 0 ? (
              <div className="health-recommendations">
                {recommendations.map((recommendation, index) => (
                  <motion.article
                    animate={{ opacity: 1, y: 0 }}
                    className="health-recommendation"
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    key={recommendation.id}
                    transition={{ delay: prefersReducedMotion ? 0 : index * 0.035, duration: 0.25 }}
                  >
                    <span className={`health-recommendation__priority health-recommendation__priority--${recommendation.severity}`}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <div className="health-recommendation__heading">
                        <strong>{recommendation.title}</strong>
                        <span>{recommendation.category}</span>
                      </div>
                      <p>{recommendation.description}</p>
                    </div>
                  </motion.article>
                ))}
              </div>
            ) : (
              <p className="health-empty-state">Recommendations will appear when observed findings need action.</p>
            )}
          </section>

          <section className="repository-health-section" aria-labelledby="health-distribution-title">
            <div className="repository-health-section__heading">
              <div>
                <span className="eyebrow">Weighted categories</span>
                <h2 id="health-distribution-title">Category score distribution</h2>
              </div>
              <span>Category weights total 100%</span>
            </div>
            <div className="health-distribution">
              {categories.map((category, index) => (
                <div className="health-distribution__row" key={category.id}>
                  <div className="health-distribution__label">
                    <span>{category.label}</span>
                    <small>{assessment.methodology?.weights?.[category.id] ?? category.weight}% weight</small>
                  </div>
                  <div
                    aria-label={`${category.label} category score`}
                    aria-valuemax="100"
                    aria-valuemin="0"
                    aria-valuenow={category.score === null ? undefined : category.score}
                    className="health-progress"
                    role="progressbar"
                  >
                    <motion.span
                      animate={{ width: `${Number.isFinite(category.score) ? category.score : 0}%` }}
                      className="health-progress__fill"
                      initial={prefersReducedMotion ? false : { width: '0%' }}
                      transition={{ delay: prefersReducedMotion ? 0 : index * 0.06, duration: 0.75, ease: 'easeOut' }}
                    />
                  </div>
                  <strong>{category.score === null ? '—' : category.score}</strong>
                </div>
              ))}
            </div>
          </section>

          {Array.isArray(assessment.limitations) && assessment.limitations.length > 0 && (
            <Card className="repository-health-limitations">
              <div className="repository-health-limitations__heading">
                <AlertTriangle size={16} aria-hidden="true" />
                <h2>Assessment limitations</h2>
              </div>
              <ul>
                {assessment.limitations.map((limitation) => (
                  <li key={limitation}>{limitation}</li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </main>
  );
}
