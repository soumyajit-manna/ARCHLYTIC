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
import ChartTooltip from './ChartTooltip.jsx';
import VisualizationCard from './VisualizationCard.jsx';
import { getCommitActivityChartData } from '../../../utils/visualizationData.js';

function formatAxisDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
    .format(new Date(`${value}T00:00:00Z`));
}

function formatTooltipDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(`${value}T00:00:00Z`));
}

function CommitTooltip(props) {
  return (
    <ChartTooltip
      {...props}
      details={(item) => [
        { label: 'Authors', value: item.authors.length ? item.authors.join(', ') : 'Unavailable' },
      ]}
      title={(item) => formatTooltipDate(item.date)}
      valueFormatter={(value) => value}
      valueLabel="Retrieved commits"
    />
  );
}

export default function CommitActivityChart({ analysis }) {
  const chartData = useMemo(() => getCommitActivityChartData(analysis), [analysis]);
  const prefersReducedMotion = useReducedMotion();
  const animateChart = prefersReducedMotion === false;
  const peakDay = chartData.reduce((peak, item) =>
    !peak || item.count > peak.count ? item : peak, null);
  const emptyMessage = !analysis
    ? 'Recent commit data is unavailable.'
    : chartData.length === 0
      ? 'No dated commits were returned, so there is no activity series to display.'
      : null;

  return (
    <VisualizationCard
      description="Counts are grouped only from the recent commits returned by GitHub; dates without commits are omitted."
      emptyMessage={emptyMessage}
      id="analysis-commit-activity"
      title="Commit activity"
    >
      <div className="commit-visualization">
        <div className="commit-visualization__summary">
          <strong>{analysis.retrievedCommitCount}</strong>
          <span>commits returned · latest {analysis.latestCommitDate
            ? new Intl.DateTimeFormat(undefined, {
              dateStyle: 'medium',
              timeZone: 'UTC',
            }).format(new Date(analysis.latestCommitDate))
            : 'date unavailable'}</span>
        </div>
        <div className="commit-visualization__highlights">
          <span><strong>{chartData.length}</strong> active dates in sample</span>
          {peakDay && (
            <span>
              <strong>{peakDay.count}</strong> peak on {formatAxisDate(peakDay.date)}
            </span>
          )}
        </div>
        <div className="commit-visualization__chart" role="img" aria-label="Commits grouped by date in the returned sample">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
              <defs>
                <linearGradient id="commit-activity-gradient" x1="0" x2="0" y1="1" y2="0">
                  <stop offset="0%" stopColor="#6d55a8" />
                  <stop offset="100%" stopColor="#55c8d7" />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#292930" strokeDasharray="3 5" vertical={false} />
              <XAxis
                axisLine={false}
                dataKey="date"
                tick={{ fill: '#8b8b95', fontSize: 10 }}
                tickFormatter={formatAxisDate}
                tickLine={false}
              />
              <YAxis allowDecimals={false} axisLine={false} tick={{ fill: '#8b8b95', fontSize: 10 }} tickLine={false} />
              <Tooltip content={<CommitTooltip />} cursor={{ fill: '#ffffff08' }} />
              <Bar
                animationBegin={animateChart ? 100 : 0}
                animationDuration={animateChart ? 850 : 0}
                animationEasing="ease-out"
                dataKey="count"
                fill="url(#commit-activity-gradient)"
                isAnimationActive={animateChart}
                maxBarSize={38}
                radius={[5, 5, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="visualization-footnote">
          Up to 10 recent commits are available from this endpoint. This chart is not lifetime activity.
        </p>
      </div>
    </VisualizationCard>
  );
}
