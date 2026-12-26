import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import VisualizationCard from '../dashboard/visualizations/VisualizationCard.jsx';
import {
  getComparisonActivityChartData,
  getComparisonContributorChartData,
  getComparisonLanguageChartData,
} from '../../utils/comparisonData.js';

const ACTIVITY_SERIES = [
  { key: 'last7Days', name: 'Last 7 days', color: '#9b7af4' },
  { key: 'last30Days', name: 'Last 30 days', color: '#3ec6d4' },
  { key: 'last90Days', name: 'Last 90 days', color: '#78c895' },
];

function shortName(value) {
  return value.length > 18 ? `${value.slice(0, 17)}…` : value;
}

function ComparisonTooltip({ active, label, payload, valueFormatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="visualization-tooltip">
      <strong>{label}</strong>
      {payload.map((item) => (
        <span key={item.dataKey}>
          <i style={{ background: item.color }} />
          {item.name}: {valueFormatter(item.value)}
        </span>
      ))}
    </div>
  );
}

function RepositoryAxisTick({ x, y, payload }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <text fill="#9b9ba5" fontSize="10" textAnchor="end" transform="rotate(-20)" x={-5} y={5}>
        {shortName(payload.value)}
      </text>
    </g>
  );
}

export default function ComparisonCharts({ repositories }) {
  const languageData = useMemo(
    () => getComparisonLanguageChartData(repositories),
    [repositories],
  );
  const activityData = useMemo(
    () => getComparisonActivityChartData(repositories),
    [repositories],
  );
  const contributorData = useMemo(
    () => getComparisonContributorChartData(repositories),
    [repositories],
  );

  return (
    <section className="comparison-section" aria-label="Repository metric charts">
      <div className="comparison-section__heading">
        <div>
          <span className="eyebrow">Measured from returned data</span>
          <h2>At a glance</h2>
        </div>
        <p>Language byte shares and bounded GitHub samples; no missing data is inferred.</p>
      </div>
      <div className="comparison-chart-grid">
        <VisualizationCard
          description="GitHub language byte percentages. Only the 12 most represented language names are charted."
          emptyMessage={languageData.data.length === 0
            ? 'Language data was unavailable for the selected repositories.'
            : null}
          title="Language distribution"
        >
          <div className="comparison-chart">
            <div className="comparison-chart__legend">
              {languageData.repositories.map((repository) => (
                <span key={repository.dataKey}>
                  <i style={{ background: repository.color }} />
                  {repository.name}
                </span>
              ))}
            </div>
            <div className="comparison-chart__plot comparison-chart__plot--language" role="img" aria-label="Language byte percentage comparison">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={languageData.data} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
                  <CartesianGrid stroke="#292930" strokeDasharray="3 5" vertical={false} />
                  <XAxis axisLine={false} dataKey="name" tick={{ fill: '#9b9ba5', fontSize: 10 }} tickLine={false} />
                  <YAxis
                    allowDecimals
                    axisLine={false}
                    domain={[0, 100]}
                    tick={{ fill: '#8b8b95', fontSize: 10 }}
                    tickFormatter={(value) => `${value}%`}
                    tickLine={false}
                  />
                  <Tooltip
                    content={<ComparisonTooltip valueFormatter={(value) => `${Number(value).toFixed(1)}%`} />}
                    cursor={{ fill: '#ffffff08' }}
                  />
                  {languageData.repositories.map((repository) => (
                    <Bar
                      dataKey={repository.dataKey}
                      fill={repository.color}
                      key={repository.dataKey}
                      maxBarSize={24}
                      name={repository.name}
                      radius={[4, 4, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            {languageData.omittedLanguageCount > 0 && (
              <p className="visualization-footnote">
                {languageData.omittedLanguageCount} lower-share language name(s) omitted from this chart.
              </p>
            )}
          </div>
        </VisualizationCard>

        <VisualizationCard
          description="Counts from up to 10 recent commits; each time window is nested and is not lifetime activity."
          emptyMessage={activityData.length === 0 ? 'Recent commit activity is unavailable.' : null}
          title="Recent activity"
        >
          <div className="comparison-chart">
            <div className="comparison-chart__legend">
              {ACTIVITY_SERIES.map((series) => (
                <span key={series.key}>
                  <i style={{ background: series.color }} />
                  {series.name}
                </span>
              ))}
            </div>
            <div className="comparison-chart__plot" role="img" aria-label="Recent commit window comparison">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activityData} margin={{ top: 12, right: 12, left: -18, bottom: 28 }}>
                  <CartesianGrid stroke="#292930" strokeDasharray="3 5" vertical={false} />
                  <XAxis
                    axisLine={false}
                    dataKey="name"
                    interval={0}
                    tick={<RepositoryAxisTick />}
                    tickLine={false}
                  />
                  <YAxis allowDecimals={false} axisLine={false} tick={{ fill: '#8b8b95', fontSize: 10 }} tickLine={false} />
                  <Tooltip
                    content={<ComparisonTooltip valueFormatter={(value) => value} />}
                    cursor={{ fill: '#ffffff08' }}
                  />
                  {ACTIVITY_SERIES.map((series) => (
                    <Bar
                      dataKey={series.key}
                      fill={series.color}
                      key={series.key}
                      maxBarSize={20}
                      name={series.name}
                      radius={[4, 4, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </VisualizationCard>

        <VisualizationCard
          className="comparison-chart-card--wide"
          description="Contributor entries returned by GitHub, not an asserted lifetime total."
          emptyMessage={contributorData.length === 0 ? 'Contributor counts are unavailable.' : null}
          title="Contributor samples"
        >
          <div className="comparison-chart">
            <div className="comparison-chart__plot comparison-chart__plot--contributors" role="img" aria-label="Contributor entries returned per repository">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={contributorData}
                  layout="vertical"
                  margin={{ top: 8, right: 18, left: 10, bottom: 4 }}
                >
                  <CartesianGrid stroke="#292930" strokeDasharray="3 5" horizontal={false} />
                  <XAxis allowDecimals={false} axisLine={false} tick={{ fill: '#8b8b95', fontSize: 10 }} tickLine={false} type="number" />
                  <YAxis
                    axisLine={false}
                    dataKey="name"
                    tick={{ fill: '#b8b8c0', fontSize: 10 }}
                    tickFormatter={shortName}
                    tickLine={false}
                    type="category"
                    width={118}
                  />
                  <Tooltip content={<ComparisonTooltip valueFormatter={(value) => value} />} cursor={{ fill: '#ffffff08' }} />
                  <Bar
                    dataKey="returnedContributors"
                    fill="#3ec6d4"
                    maxBarSize={20}
                    name="Returned entries"
                    radius={[0, 5, 5, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="visualization-footnote">The contributor endpoint is capped at 300 entries per repository.</p>
          </div>
        </VisualizationCard>
      </div>
    </section>
  );
}
