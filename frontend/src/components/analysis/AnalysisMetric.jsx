import Card from '../common/Card.jsx';

export default function AnalysisMetric({ detail, icon: Icon, label, value }) {
  return (
    <Card className="analysis-metric">
      <span className="analysis-metric__icon">
        <Icon size={16} aria-hidden="true" />
      </span>
      <span className="analysis-metric__label">{label}</span>
      <strong>{value}</strong>
      {detail && <span className="analysis-metric__detail">{detail}</span>}
    </Card>
  );
}
