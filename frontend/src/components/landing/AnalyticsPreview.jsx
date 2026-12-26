import { ArrowUpRight, GitBranch, Layers3, Star, UsersRound } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import { Background, Controls, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import Badge from '../common/Badge.jsx';

const activity = [
  { day: 'Mon', commits: 8 },
  { day: 'Tue', commits: 13 },
  { day: 'Wed', commits: 10 },
  { day: 'Thu', commits: 19 },
  { day: 'Fri', commits: 15 },
  { day: 'Sat', commits: 24 },
  { day: 'Sun', commits: 20 },
];

const initialNodes = [
  {
    id: 'app',
    position: { x: 104, y: 12 },
    data: { label: 'app' },
    className: 'flow-node flow-node--primary',
  },
  {
    id: 'api',
    position: { x: 25, y: 98 },
    data: { label: 'api' },
    className: 'flow-node',
  },
  {
    id: 'data',
    position: { x: 176, y: 98 },
    data: { label: 'data' },
    className: 'flow-node',
  },
  {
    id: 'ui',
    position: { x: 25, y: 182 },
    data: { label: 'ui' },
    className: 'flow-node flow-node--cyan',
  },
  {
    id: 'shared',
    position: { x: 176, y: 182 },
    data: { label: 'shared' },
    className: 'flow-node flow-node--cyan',
  },
];

const initialEdges = [
  { id: 'e-app-api', source: 'app', target: 'api', animated: true },
  { id: 'e-app-data', source: 'app', target: 'data', animated: true },
  { id: 'e-api-ui', source: 'api', target: 'ui' },
  { id: 'e-data-shared', source: 'data', target: 'shared' },
  { id: 'e-ui-shared', source: 'ui', target: 'shared' },
];

function Metric({ icon: Icon, label, value, tone = 'purple' }) {
  return (
    <div className="preview-metric">
      <span className={`preview-metric__icon preview-metric__icon--${tone}`}>
        <Icon size={15} aria-hidden="true" />
      </span>
      <span className="preview-metric__copy">
        <span>{label}</span>
        <strong>{value}</strong>
      </span>
      <ArrowUpRight className="preview-metric__trend" size={15} aria-hidden="true" />
    </div>
  );
}

export default function AnalyticsPreview() {
  return (
    <div className="analytics-preview" aria-label="Illustrative repository analytics preview">
      <div className="analytics-preview__window">
        <div className="preview-topbar">
          <div className="preview-topbar__dots" aria-hidden="true">
            <i /><i /><i />
          </div>
          <div className="preview-topbar__path">
            <span className="preview-topbar__owner">acme</span>
            <span>/</span>
            <strong>nova-ui</strong>
          </div>
          <Badge tone="cyan">Illustrative</Badge>
        </div>

        <div className="preview-body">
          <div className="preview-heading">
            <div>
              <p className="eyebrow">Repository overview</p>
              <h2>nova-ui</h2>
            </div>
            <span className="preview-branch"><GitBranch size={13} /> main</span>
          </div>

          <div className="preview-metrics">
            <Metric icon={GitBranch} label="Commits" value="1,284" />
            <Metric icon={Star} label="Stars" value="2.4k" tone="amber" />
            <Metric icon={UsersRound} label="Contributors" value="36" tone="cyan" />
          </div>

          <div className="preview-grid">
            <div className="preview-panel preview-panel--chart">
              <div className="preview-panel__header">
                <div>
                  <p className="preview-panel__title">Activity</p>
                  <span className="preview-panel__sub">Commits this week</span>
                </div>
                <span className="chart-legend"><i /> Commits</span>
              </div>
              <div className="preview-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={activity} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                    <defs>
                      <linearGradient id="activityFill" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#27272f" strokeDasharray="3 5" vertical={false} />
                    <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#71717a', fontSize: 10 }} dy={8} />
                    <Tooltip
                      contentStyle={{ background: '#18181f', border: '1px solid #30303a', borderRadius: 8, color: '#f4f4f5', fontSize: 12 }}
                      labelStyle={{ color: '#a1a1aa' }}
                    />
                    <Area dataKey="commits" type="monotone" stroke="#9b7afa" strokeWidth={2} fill="url(#activityFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="preview-panel preview-panel--architecture">
              <div className="preview-panel__header">
                <div>
                  <p className="preview-panel__title">Architecture</p>
                  <span className="preview-panel__sub">Module map</span>
                </div>
                <Layers3 size={15} className="preview-panel__icon" aria-hidden="true" />
              </div>
              <div className="preview-flow">
                <ReactFlow
                  nodes={initialNodes}
                  edges={initialEdges}
                  fitView
                  fitViewOptions={{ padding: 0.2 }}
                  nodesDraggable={false}
                  nodesConnectable={false}
                  elementsSelectable={false}
                  zoomOnScroll={false}
                  zoomOnDoubleClick={false}
                  panOnDrag={false}
                >
                  <Background color="#292934" gap={18} size={1} />
                  <Controls showInteractive={false} />
                </ReactFlow>
              </div>
            </div>
          </div>

          <p className="preview-disclaimer">
            <span aria-hidden="true">ⓘ</span> Illustrative preview · Sample data, not live GitHub results
          </p>
        </div>
      </div>
      <div className="preview-decoration preview-decoration--one" aria-hidden="true" />
      <div className="preview-decoration preview-decoration--two" aria-hidden="true" />
    </div>
  );
}
