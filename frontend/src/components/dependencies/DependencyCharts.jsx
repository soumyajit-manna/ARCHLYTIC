import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Card from '../common/Card.jsx';

const COLORS = ['#9b7af4', '#72c4d2', '#e5c27b', '#8e90a0'];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="dependency-chart__tooltip">
      <strong>{label || payload[0]?.name}</strong>
      {payload.map((item) => (
        <span key={item.dataKey || item.name}>
          {item.name}: {item.value}
        </span>
      ))}
    </div>
  );
}

export default function DependencyCharts({ packages }) {
  const distribution = [
    {
      name: 'Production',
      value: packages.filter((item) =>
        item.dependencyType === 'production' ||
        item.dependencyType === 'mixed').length,
    },
    {
      name: 'Development',
      value: packages.filter((item) =>
        item.dependencyType === 'development' ||
        item.dependencyType === 'mixed').length,
    },
  ];
  const versionStatus = [
    {
      name: 'Up to date',
      value: packages.filter((item) => item.versionStatus === 'up-to-date').length,
    },
    {
      name: 'Update',
      value: packages.filter((item) => item.versionStatus === 'update-available').length,
    },
    {
      name: 'Major',
      value: packages.filter((item) => item.versionStatus === 'major-update').length,
    },
    {
      name: 'Unknown',
      value: packages.filter((item) => item.versionStatus === 'unknown').length,
    },
  ];
  const categories = [
    { name: 'Production', value: distribution[0].value },
    { name: 'Development', value: distribution[1].value },
    {
      name: 'Mixed',
      value: packages.filter((item) => item.dependencyType === 'mixed').length,
    },
    {
      name: 'Peer',
      value: packages.filter((item) => item.dependencyType === 'peer').length,
    },
  ];

  return (
    <div className="dependency-charts">
      <Card className="dependency-chart-card">
        <div className="dependency-chart-card__heading">
          <h2>Dependency distribution</h2>
          <p>Production and development package counts.</p>
        </div>
        <div className="dependency-chart-card__plot">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={distribution}
                dataKey="value"
                innerRadius={44}
                nameKey="name"
                outerRadius={72}
                paddingAngle={3}
              >
                {distribution.map((item, index) => (
                  <Cell fill={COLORS[index]} key={item.name} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="dependency-chart-card__legend">
          {distribution.map((item, index) => (
            <span key={item.name}><i style={{ background: COLORS[index] }} />{item.name}: {item.value}</span>
          ))}
        </div>
      </Card>

      <Card className="dependency-chart-card">
        <div className="dependency-chart-card__heading">
          <h2>Version status</h2>
          <p>Latest-version verification is shown only when available.</p>
        </div>
        <div className="dependency-chart-card__plot">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={versionStatus} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#34323c" strokeDasharray="3 5" vertical={false} />
              <XAxis dataKey="name" axisLine={false} tick={{ fill: '#85818e', fontSize: 10 }} tickLine={false} />
              <YAxis allowDecimals={false} axisLine={false} tick={{ fill: '#85818e', fontSize: 10 }} tickLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="value" fill="#9b7af4" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="dependency-chart-card dependency-chart-card--wide">
        <div className="dependency-chart-card__heading">
          <h2>Dependency categories</h2>
          <p>Counts from the extracted dependency type classification.</p>
        </div>
        <div className="dependency-chart-card__plot">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categories} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#34323c" strokeDasharray="3 5" vertical={false} />
              <XAxis dataKey="name" axisLine={false} tick={{ fill: '#85818e', fontSize: 10 }} tickLine={false} />
              <YAxis allowDecimals={false} axisLine={false} tick={{ fill: '#85818e', fontSize: 10 }} tickLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="value" fill="#72c4d2" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
