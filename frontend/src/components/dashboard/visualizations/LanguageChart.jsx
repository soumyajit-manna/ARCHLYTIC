import { useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  Cell,
  Label,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import ChartTooltip from './ChartTooltip.jsx';
import VisualizationCard from './VisualizationCard.jsx';
import { getLanguageChartData } from '../../../utils/visualizationData.js';

const formatNumber = (value) => new Intl.NumberFormat().format(value);

function LanguageTooltip({ mode, ...props }) {
  return (
    <ChartTooltip
      {...props}
      details={(language) => [
        { label: 'Bytes', value: `${formatNumber(language.bytes)} bytes` },
        { label: 'Share', value: `${language.percentage.toFixed(2)}%` },
      ]}
      title={(language) => language.name}
      valueFormatter={(value) => mode === 'bytes'
        ? `${formatNumber(value)} bytes`
        : `${value.toFixed(2)}%`}
      valueLabel={mode === 'bytes' ? 'Size' : 'Share'}
    />
  );
}

export default function LanguageChart({ analysis }) {
  const [mode, setMode] = useState('percentage');
  const [highlightedLanguage, setHighlightedLanguage] = useState(null);
  const prefersReducedMotion = useReducedMotion();
  const animateChart = prefersReducedMotion === false;
  const chartData = useMemo(() => getLanguageChartData(analysis, mode), [analysis, mode]);
  const activeLanguage = chartData.some((language) => language.name === highlightedLanguage)
    ? highlightedLanguage
    : null;
  const emptyMessage = !analysis
    ? 'Language statistics are unavailable.'
    : chartData.length === 0 || analysis.totalBytes <= 0
      ? 'GitHub returned no language byte data for this repository.'
      : null;

  return (
    <VisualizationCard
      description="Based on GitHub language byte totals; no percentages are inferred from file counts."
      emptyMessage={emptyMessage}
      id="analysis-language-analytics"
      title="Language analytics"
    >
      <div className="language-visualization">
        <div className="language-visualization__toolbar">
          <div>
            <strong>{analysis?.dominantLanguage || 'No dominant language'}</strong>
            <span>Dominant language · {formatNumber(analysis?.languageCount || 0)} detected</span>
          </div>
          <div className="visualization-segmented" aria-label="Language chart value">
            <button
              aria-pressed={mode === 'percentage'}
              className={mode === 'percentage' ? 'is-active' : ''}
              onClick={() => setMode('percentage')}
              type="button"
            >
              Percent
            </button>
            <button
              aria-pressed={mode === 'bytes'}
              className={mode === 'bytes' ? 'is-active' : ''}
              onClick={() => setMode('bytes')}
              type="button"
            >
              Bytes
            </button>
          </div>
        </div>
        <div className="language-visualization__body">
          <div className="language-visualization__chart" role="img" aria-label="Repository language distribution">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  innerRadius="57%"
                  nameKey="name"
                  outerRadius="82%"
                  paddingAngle={chartData.length > 1 ? 2 : 0}
                  stroke="none"
                  animationBegin={animateChart ? 100 : 0}
                  animationDuration={animateChart ? 900 : 0}
                  animationEasing="ease-out"
                  isAnimationActive={animateChart}
                  label={false}
                  labelLine={false}
                >
                  {chartData.map((item) => (
                    <Cell
                      fill={item.color}
                      fillOpacity={activeLanguage && activeLanguage !== item.name ? 0.24 : 1}
                      key={item.name}
                      stroke={activeLanguage === item.name ? '#f1eaff' : 'none'}
                      strokeWidth={activeLanguage === item.name ? 2 : 0}
                    />
                  ))}
                  <Label
                    content={({ viewBox }) => (
                      <g>
                        <text
                          dominantBaseline="central"
                          fill="#f1f0f5"
                          fontSize="22"
                          fontWeight="600"
                          textAnchor="middle"
                          x={viewBox.cx}
                          y={viewBox.cy - 6}
                        >
                          {formatNumber(analysis.languageCount)}
                        </text>
                        <text
                          dominantBaseline="central"
                          fill="#8f8f99"
                          fontSize="10"
                          textAnchor="middle"
                          x={viewBox.cx}
                          y={viewBox.cy + 14}
                        >
                          languages
                        </text>
                      </g>
                    )}
                    position="center"
                  />
                </Pie>
                <Tooltip content={<LanguageTooltip mode={mode} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="language-visualization__legend">
            {chartData.map((language, index) => (
              <li key={language.name} style={{ animationDelay: `${Math.min(index * 35, 280)}ms` }}>
                <button
                  aria-pressed={activeLanguage === language.name}
                  className={activeLanguage === language.name ? 'is-highlighted' : ''}
                  onClick={() => setHighlightedLanguage((current) =>
                    current === language.name ? null : language.name)}
                  type="button"
                >
                  <span className="language-visualization__swatch" style={{ background: language.color }} />
                  <strong title={language.name}>{language.name}</strong>
                  <span>
                    {mode === 'bytes'
                      ? `${formatNumber(language.bytes)} B`
                      : `${language.percentage.toFixed(1)}%`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <p className="visualization-footnote">
          {formatNumber(analysis.totalBytes)} reported bytes · Primary language: {analysis.primaryLanguage || 'Unavailable'}
        </p>
      </div>
    </VisualizationCard>
  );
}
