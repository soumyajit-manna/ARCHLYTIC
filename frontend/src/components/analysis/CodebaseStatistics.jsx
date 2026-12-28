import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Braces,
  CircleAlert,
  CircleCheck,
  Code2,
  FileCode2,
  Layers3,
  MessageSquareText,
  Rows3,
} from 'lucide-react';
import {
  SiCplusplus,
  SiCss,
  SiGo,
  SiHtml5,
  SiJavascript,
  SiJson,
  SiKotlin,
  SiMarkdown,
  SiOpenjdk,
  SiPhp,
  SiPython,
  SiRuby,
  SiRust,
  SiSwift,
  SiTypescript,
} from '@icons-pack/react-simple-icons';
import {
  Cell,
  Label,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import AnalysisMetric from './AnalysisMetric.jsx';
import AnalysisSection from './AnalysisSection.jsx';
import Card from '../common/Card.jsx';
import ChartTooltip from '../dashboard/visualizations/ChartTooltip.jsx';

const languageColors = [
  '#9b7af4',
  '#3ec6d4',
  '#78c895',
  '#e5b85c',
  '#e17cb6',
  '#729dde',
  '#d89059',
  '#9c9ca8',
];

const languageIcons = {
  'C/C++': SiCplusplus,
  CSS: SiCss,
  Go: SiGo,
  HTML: SiHtml5,
  Java: SiOpenjdk,
  JavaScript: SiJavascript,
  JSON: SiJson,
  Kotlin: SiKotlin,
  Markdown: SiMarkdown,
  PHP: SiPhp,
  Python: SiPython,
  Ruby: SiRuby,
  Rust: SiRust,
  Swift: SiSwift,
  TypeScript: SiTypescript,
};

const summaryVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { delayChildren: 0.04, staggerChildren: 0.06 },
  },
};

const metricVariants = {
  hidden: { opacity: 0, y: 9 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.24, ease: 'easeOut' } },
};

function formatNumber(value) {
  return Number.isFinite(value) ? new Intl.NumberFormat().format(value) : 'Unavailable';
}

function formatPercentage(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)}%` : 'Unavailable';
}

function AnimatedNumber({ value }) {
  const [displayValue, setDisplayValue] = useState(0);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!Number.isFinite(value)) {
      setDisplayValue(null);
      return undefined;
    }
    if (prefersReducedMotion || value === 0) {
      setDisplayValue(value);
      return undefined;
    }

    let frame;
    const startedAt = performance.now();
    const duration = 560;
    const tick = (now) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      setDisplayValue(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [prefersReducedMotion, value]);

  return displayValue === null ? '—' : formatNumber(displayValue);
}

function CodebaseTooltip(props) {
  return (
    <ChartTooltip
      {...props}
      details={(language) => [
        { label: 'Share of analyzed LOC', value: formatPercentage(language.percentage) },
      ]}
      title={(language) => language.language}
      valueFormatter={formatNumber}
      valueLabel="Lines"
    />
  );
}

function getStatusMessage(status) {
  if (status === 'complete') {
    return 'Estimate complete for the eligible files discovered in the repository tree.';
  }
  if (status === 'partial') {
    return 'This LOC estimate is incomplete; undiscovered or unavailable files are not counted as zero.';
  }
  return 'LOC data could not be collected for this analysis.';
}

export default function CodebaseStatistics({ statistics }) {
  const prefersReducedMotion = useReducedMotion();
  const available = statistics?.status !== 'unavailable';
  const totals = statistics?.totals || {};
  const files = statistics?.files || {};
  const languages = Array.isArray(statistics?.languages) ? statistics.languages : [];
  const analyzedLoc = Number.isFinite(totals.totalLines) ? totals.totalLines : 0;
  const coverage = Number.isFinite(statistics?.coveragePercent)
    ? Math.max(0, Math.min(100, statistics.coveragePercent))
    : null;
  const chartData = useMemo(
    () => languages.map((language, index) => ({
      ...language,
      color: languageColors[index % languageColors.length],
    })),
    [languages],
  );
  const summary = [
    {
      icon: Rows3,
      label: 'Total Lines',
      value: available ? totals.totalLines : null,
      detail: 'Estimated from analyzed file contents',
    },
    {
      icon: Code2,
      label: 'Code Lines',
      value: available ? totals.codeLines : null,
      detail: 'Excludes comment-only and blank lines',
    },
    {
      icon: FileCode2,
      label: 'Source Files Analyzed',
      value: available ? files.analyzed : null,
      detail: `of ${formatNumber(files.eligibleDiscovered)} eligible files`,
    },
    {
      icon: Layers3,
      label: 'Languages Detected',
      value: available ? statistics?.languageCount : null,
      detail: 'In analyzed source files',
    },
  ];
  const statusTone = statistics?.status === 'complete'
    ? 'complete'
    : statistics?.status === 'partial'
      ? 'partial'
      : 'unavailable';
  const treeStatus = statistics?.status === 'unavailable'
    ? 'unavailable'
    : statistics?.treeComplete
      ? 'complete'
      : 'partial';
  const unavailableFiles = (files.failed || 0) + (files.skipped || 0);
  const lineComposition = [
    { label: 'Code', value: totals.codeLines || 0, icon: Code2 },
    { label: 'Comments', value: totals.commentLines || 0, icon: MessageSquareText },
    { label: 'Blank', value: totals.blankLines || 0, icon: Braces },
  ];
  const limitations = Array.isArray(statistics?.limitations)
    ? statistics.limitations
    : [];

  return (
    <AnalysisSection
      className="analysis-section--wide"
      description="Explore the size and language composition of this repository."
      title="Codebase Statistics"
    >
      {!statistics ? (
        <Card className="codebase-state">
          <CircleAlert size={18} aria-hidden="true" />
          <p>LOC statistics were not included in this saved analysis. Run a fresh repository analysis to collect them.</p>
        </Card>
      ) : (
        <div className="codebase-statistics">
          <div className={`codebase-status codebase-status--${statusTone}`} role="status" aria-live="polite">
            {statusTone === 'complete'
              ? <CircleCheck size={17} aria-hidden="true" />
              : <CircleAlert size={17} aria-hidden="true" />}
            <div>
              <strong>
                {statistics.status === 'complete'
                  ? 'Estimated LOC'
                  : statistics.status === 'partial'
                    ? 'Incomplete LOC estimate'
                    : 'LOC unavailable'}
              </strong>
              <span>{getStatusMessage(statistics.status)}</span>
            </div>
            <span className="codebase-status__coverage">
              {coverage === null ? 'Coverage unavailable' : `${formatPercentage(coverage)} coverage`}
            </span>
          </div>

          <motion.div
            animate="visible"
            className="codebase-summary"
            initial={prefersReducedMotion ? false : 'hidden'}
            variants={summaryVariants}
          >
            {summary.map(({ detail, icon, label, value }) => (
              <motion.div key={label} variants={metricVariants}>
                <AnalysisMetric
                  detail={detail}
                  icon={icon}
                  label={label}
                  value={<AnimatedNumber value={value} />}
                />
              </motion.div>
            ))}
          </motion.div>

          <div className="codebase-detail-grid">
            <Card className="codebase-coverage">
              <div className="codebase-panel-heading">
                <div>
                  <span className="eyebrow">Coverage & composition</span>
                  <h3>How much was analyzed?</h3>
                </div>
                <span className={`codebase-tree-status codebase-tree-status--${treeStatus}`}>
                  {treeStatus === 'complete'
                    ? 'Tree complete'
                    : treeStatus === 'partial'
                      ? 'Tree incomplete'
                      : 'Tree unavailable'}
                </span>
              </div>
              <div className="codebase-coverage__summary">
                <strong>{coverage === null ? '—' : formatPercentage(coverage)}</strong>
                <span>{available
                  ? `${formatNumber(files.analyzed)} analyzed of ${formatNumber(files.eligibleDiscovered)} eligible discovered`
                  : 'Coverage data is unavailable.'}</span>
              </div>
              <div
                aria-label={coverage === null ? 'Coverage unavailable' : `LOC analysis coverage ${formatPercentage(coverage)}`}
                aria-valuemax="100"
                aria-valuemin="0"
                aria-valuenow={coverage ?? 0}
                className="codebase-coverage__track"
                role="progressbar"
              >
                <motion.span
                  animate={{ scaleX: coverage === null ? 0 : coverage / 100 }}
                  initial={prefersReducedMotion ? false : { scaleX: 0 }}
                  style={{ transformOrigin: 'left' }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.7,
                    ease: 'easeOut',
                  }}
                />
              </div>
              <div className="codebase-coverage__counts">
                <span><strong>{available ? formatNumber(files.failed || 0) : '—'}</strong> failed</span>
                <span><strong>{available ? formatNumber(files.skipped || 0) : '—'}</strong> skipped</span>
                <span><strong>{available ? formatNumber(unavailableFiles) : '—'}</strong> unavailable</span>
              </div>
              <div className="codebase-composition">
                <strong>Analyzed line composition</strong>
                {available ? (
                  <>
                    <div
                      aria-label={`${formatNumber(totals.codeLines || 0)} code lines, ${formatNumber(totals.commentLines || 0)} comment lines, ${formatNumber(totals.blankLines || 0)} blank lines`}
                      className="codebase-composition__bar"
                      role="img"
                    >
                      {lineComposition.map(({ label, value }) => (
                        <span
                          className={`codebase-composition__segment codebase-composition__segment--${label.toLowerCase()}`}
                          key={label}
                          style={{
                            width: analyzedLoc > 0 ? `${(value / analyzedLoc) * 100}%` : '0%',
                          }}
                        />
                      ))}
                    </div>
                    <ul>
                      {lineComposition.map(({ icon: Icon, label, value }) => (
                        <li key={label}>
                          <Icon size={13} aria-hidden="true" />
                          <span>{label}</span>
                          <strong>{formatNumber(value)}</strong>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="codebase-empty">Line composition is unavailable.</p>
                )}
              </div>
              {statistics.status !== 'unavailable' && !statistics.treeComplete && (
                <p className="codebase-coverage__warning">
                  Repository tree discovery was incomplete, so discovered files and LOC may be lower bounds.
                </p>
              )}
            </Card>

            <Card className="codebase-languages">
              <div className="codebase-panel-heading">
                <div>
                  <span className="eyebrow">Language-wise LOC</span>
                  <h3>Where the code lives</h3>
                </div>
                <span>{formatNumber(languages.length)} languages</span>
              </div>
              {languages.length === 0 ? (
                <p className="codebase-empty">
                  {available
                    ? 'No language LOC is available from the analyzed files.'
                    : 'Language LOC is unavailable.'}
                </p>
              ) : (
                <ul className="codebase-language-list">
                  {languages.map((language, index) => {
                    const Icon = languageIcons[language.language] || Braces;
                    const percentage = Number.isFinite(language.percentage)
                      ? Math.max(0, Math.min(100, language.percentage))
                      : 0;
                    return (
                      <motion.li
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: prefersReducedMotion ? 0 : Math.min(index * 0.035, 0.24) }}
                        key={language.language}
                      >
                        <div className="codebase-language-list__identity">
                          <span style={{ color: languageColors[index % languageColors.length] }}>
                            <Icon size={16} aria-hidden="true" />
                          </span>
                          <strong>{language.language}</strong>
                          <span>{formatNumber(language.totalLines)} lines</span>
                          <b>{formatPercentage(language.percentage)}</b>
                        </div>
                        <div className="codebase-language-list__track">
                          <motion.span
                            animate={{ scaleX: percentage / 100 }}
                            initial={prefersReducedMotion ? false : { scaleX: 0 }}
                            style={{
                              backgroundColor: languageColors[index % languageColors.length],
                              transformOrigin: 'left',
                            }}
                            transition={{
                              duration: prefersReducedMotion ? 0 : 0.65,
                              delay: prefersReducedMotion ? 0 : Math.min(index * 0.035, 0.24),
                            }}
                          />
                        </div>
                      </motion.li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card className="codebase-chart">
              <div className="codebase-panel-heading">
                <div>
                  <span className="eyebrow">Distribution</span>
                  <h3>LOC by language</h3>
                </div>
                <span>Analyzed lines only</span>
              </div>
              {analyzedLoc > 0 && chartData.length > 0 ? (
                <div
                  aria-label="Estimated lines of code distribution by language"
                  className="codebase-chart__plot"
                  role="img"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={chartData}
                        dataKey="totalLines"
                        innerRadius="62%"
                        nameKey="language"
                        outerRadius="84%"
                        paddingAngle={chartData.length > 1 ? 2 : 0}
                        stroke="none"
                        isAnimationActive={prefersReducedMotion === false}
                        animationBegin={80}
                        animationDuration={850}
                      >
                        {chartData.map((language) => (
                          <Cell fill={language.color} key={language.language} />
                        ))}
                        <Label
                          content={({ viewBox }) => (
                            <g>
                              <text
                                dominantBaseline="central"
                                fill="#f1f0f5"
                                fontSize="21"
                                fontWeight="600"
                                textAnchor="middle"
                                x={viewBox.cx}
                                y={viewBox.cy - 6}
                              >
                                {formatNumber(analyzedLoc)}
                              </text>
                              <text
                                dominantBaseline="central"
                                fill="#8f8f99"
                                fontSize="10"
                                textAnchor="middle"
                                x={viewBox.cx}
                                y={viewBox.cy + 14}
                              >
                                total lines
                              </text>
                            </g>
                          )}
                          position="center"
                        />
                      </Pie>
                      <Tooltip content={<CodebaseTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="codebase-empty">
                  {available
                    ? 'A language distribution chart appears when analyzed files contain lines.'
                    : 'The language distribution chart is unavailable.'}
                </p>
              )}
            </Card>
          </div>

          {limitations.length > 0 && (
            <details className="codebase-limitations">
              <summary>Estimate method & limitations ({limitations.length})</summary>
              <ul>
                {limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
    </AnalysisSection>
  );
}
