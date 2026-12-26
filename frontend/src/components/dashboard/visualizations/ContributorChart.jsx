import { useMemo } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CircleUserRound, UsersRound } from 'lucide-react';
import ChartTooltip from './ChartTooltip.jsx';
import VisualizationCard from './VisualizationCard.jsx';
import { getContributorChartData } from '../../../utils/visualizationData.js';

function ContributorTooltip(props) {
  return (
    <ChartTooltip
      {...props}
      details={(item) => [
        {
          label: 'Contribution share in sample',
          value: Number.isFinite(item.contributionSharePercentage)
            ? `${item.contributionSharePercentage.toFixed(1)}%`
            : 'Unavailable',
        },
      ]}
      title={(item) => item.username || 'GitHub contributor'}
      valueFormatter={(value) => Number.isFinite(value) ? value : 'Unavailable'}
      valueLabel="Contributions"
    />
  );
}

export default function ContributorChart({ analysis }) {
  const contributors = useMemo(() => getContributorChartData(analysis), [analysis]);
  const prefersReducedMotion = useReducedMotion();
  const animateChart = prefersReducedMotion === false;
  const chartData = contributors.filter((item) => Number.isFinite(item.contributions));
  const emptyMessage = !analysis
    ? 'Contributor statistics are unavailable.'
    : contributors.length === 0
      ? 'GitHub returned no contributor entries for this repository.'
      : null;

  return (
    <VisualizationCard
      description="Top contributors and shares describe only the entries returned by GitHub."
      emptyMessage={emptyMessage}
      id="analysis-contributor-insights"
      title="Contributor insights"
    >
      <div className="contributor-visualization">
        {!analysis.isComplete && (
          <p className="contributor-visualization__notice" role="status">
            <UsersRound size={14} aria-hidden="true" />
            Incomplete sample: {analysis.sampleScope}
          </p>
        )}
        {chartData.length > 0 && (
          <div className="contributor-visualization__chart" role="img" aria-label="Top contributors by returned contribution count">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="contributor-activity-gradient" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0%" stopColor="#3eb8c8" />
                    <stop offset="100%" stopColor="#9b7af4" />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#292930" strokeDasharray="3 5" horizontal={false} />
                <XAxis axisLine={false} tick={{ fill: '#8b8b95', fontSize: 10 }} tickLine={false} type="number" />
                <YAxis
                  axisLine={false}
                  dataKey="username"
                  tick={{ fill: '#b8b8c0', fontSize: 10 }}
                  tickFormatter={(value) => !value
                    ? 'GitHub contributor'
                    : value.length > 12
                      ? `${value.slice(0, 11)}…`
                      : value}
                  tickLine={false}
                  type="category"
                  width={86}
                />
                <Tooltip content={<ContributorTooltip />} cursor={{ fill: '#ffffff08' }} />
                <Bar
                  animationBegin={animateChart ? 120 : 0}
                  animationDuration={animateChart ? 850 : 0}
                  animationEasing="ease-out"
                  dataKey="contributions"
                  fill="url(#contributor-activity-gradient)"
                  isAnimationActive={animateChart}
                  maxBarSize={17}
                  radius={[0, 5, 5, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <ol className="contributor-visualization__list">
          {contributors.map((contributor, index) => {
            const contributionShare = Number.isFinite(contributor.contributionSharePercentage)
              ? Math.max(0, Math.min(100, contributor.contributionSharePercentage))
              : null;
            return (
              <li
                key={contributor.username || `contributor-${index}`}
                style={{ animationDelay: `${index * 55}ms` }}
              >
                <span className={`contributor-visualization__rank${index < 3 ? ` contributor-visualization__rank--top-${index + 1}` : ''}`}>
                  {index + 1}
                </span>
                {contributor.avatarUrl
                  ? <img alt="" src={contributor.avatarUrl} />
                  : <span className="contributor-visualization__avatar-fallback"><CircleUserRound size={17} aria-hidden="true" /></span>}
                <div className="contributor-visualization__identity">
                  {contributor.profileUrl
                    ? <a href={contributor.profileUrl} rel="noopener noreferrer" target="_blank">{contributor.username || 'GitHub contributor'}</a>
                    : <strong>{contributor.username || 'GitHub contributor'}</strong>}
                  <div className="contributor-visualization__meta">
                    <span>{Number.isFinite(contributor.contributions)
                      ? `${new Intl.NumberFormat().format(contributor.contributions)} contributions`
                      : 'Contribution count unavailable'}</span>
                    {contributionShare !== null && (
                      <span aria-hidden="true" className="contributor-visualization__share-track">
                        <span style={{
                          animationDelay: `${index * 55 + 120}ms`,
                          width: `${contributionShare}%`,
                        }} />
                      </span>
                    )}
                  </div>
                </div>
                <strong>{Number.isFinite(contributor.contributionSharePercentage)
                  ? `${contributor.contributionSharePercentage.toFixed(1)}%`
                  : '—'}</strong>
              </li>
            );
          })}
        </ol>
        <p className="visualization-footnote">Share percentages use the known contribution counts in this returned sample.</p>
      </div>
    </VisualizationCard>
  );
}
