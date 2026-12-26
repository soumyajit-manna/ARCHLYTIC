import { ArrowRight, ArrowUpRight, BookOpenText, GitBranch, GitCompareArrows, Network, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import Badge from '../components/common/Badge.jsx';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';

const nextSteps = [
  { number: '01', title: 'Analyze a public repository', detail: 'Open a public GitHub repository to review its metadata and available technical analysis.' },
  { number: '02', title: 'Compare repositories', detail: 'Compare language data, technology evidence, activity samples, contributors, and root structure.' },
  { number: '03', title: 'Explore architecture and AI', detail: 'Open an analyzed repository to explore its tree map or ask the evidence-grounded assistant.' },
];

export default function DashboardOverview() {
  return (
    <div className="overview-page">
      <div className="dashboard-welcome">
        <div>
          <span className="eyebrow">Your workspace</span>
          <h1>A clearer view starts here.</h1>
          <p>Your workspace is ready. Analyze a public repository or compare projects to start exploring.</p>
        </div>
        <Badge tone="cyan"><span className="status-dot status-dot--cyan" /> Analysis available</Badge>
      </div>

      <Card className="overview-hero-card">
        <div className="overview-hero-card__copy">
          <span className="overview-hero-card__icon"><Sparkles size={18} aria-hidden="true" /></span>
          <Badge tone="purple">Get started</Badge>
          <h2>Explore repositories<br />with the bigger picture.</h2>
          <p>Review live public GitHub metadata, evidence-based technical analysis, an architecture map, and repository-grounded answers.</p>
          <div className="overview-hero-card__actions">
            <Button href="/" size="small" icon={ArrowRight}>Analyze a repository</Button>
            <Link className="text-link" to="/dashboard/compare">
              <GitCompareArrows size={15} aria-hidden="true" /> Compare repositories
            </Link>
          </div>
        </div>
        <div className="overview-hero-card__visual" aria-hidden="true">
          <div className="overview-repository-map">
            <svg className="overview-repository-map__links" viewBox="0 0 226 195">
              <path d="M113 98 L113 42" />
              <path d="M113 98 L48 148" />
              <path d="M113 98 L178 148" />
              <path d="M48 148 L178 148" />
            </svg>
            <div className="overview-repository-map__pulse" />
            <div className="overview-repository-map__core">
              <span className="brand__mark"><i /><i /><i /></span>
            </div>
            <div className="overview-repository-map__node overview-repository-map__node--branch">
              <GitBranch size={15} />
              <span>main</span>
            </div>
            <div className="overview-repository-map__node overview-repository-map__node--docs">
              <BookOpenText size={15} />
              <span>docs</span>
            </div>
            <div className="overview-repository-map__node overview-repository-map__node--architecture">
              <Network size={15} />
              <span>map</span>
            </div>
            <div className="overview-repository-map__status">
              <i />
              Repository mapped
            </div>
          </div>
        </div>
      </Card>

      <div className="dashboard-section-heading">
        <div>
          <h2>Getting started</h2>
          <p>A quick look at what your workspace will make possible.</p>
        </div>
        <span className="dashboard-section-heading__meta">3 steps</span>
      </div>
      <div className="getting-started-grid">
        {nextSteps.map(({ number, title, detail }, index) => (
          <Card className={`getting-started-card${index === 0 ? ' getting-started-card--highlight' : ''}`} key={number}>
            <span className="getting-started-card__number">{number}</span>
            {index === 0 && <span className="getting-started-card__arrow"><ArrowUpRight size={16} /></span>}
            <h3>{title}</h3>
            <p>{detail}</p>
          </Card>
        ))}
      </div>

      <div className="overview-footnote">
        <span className="status-dot" />
        <span>Saved public repositories are kept in your account so you can return to them anytime.</span>
        <Button href="/dashboard/saved" variant="ghost" size="small">View saved repositories</Button>
      </div>
    </div>
  );
}
