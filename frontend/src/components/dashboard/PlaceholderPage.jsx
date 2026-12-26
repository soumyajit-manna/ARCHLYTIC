import { ArrowLeft, Construction } from 'lucide-react';
import { Link } from 'react-router-dom';
import Badge from '../common/Badge.jsx';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';

export default function PlaceholderPage({ description, title }) {
  return (
    <div className="placeholder-page">
      <div className="placeholder-page__heading">
        <Badge tone="purple">Not available yet</Badge>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <Card className="placeholder-card">
        <span className="placeholder-card__icon"><Construction size={21} aria-hidden="true" /></span>
        <h2>This dashboard area is not implemented yet.</h2>
        <p>This placeholder does not fetch or save data. Repository analysis and comparison are available from the dashboard or home page.</p>
        <Button href="/dashboard" variant="secondary" size="small" icon={ArrowLeft}>Back to overview</Button>
      </Card>
    </div>
  );
}
