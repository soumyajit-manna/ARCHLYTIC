import {
  Boxes,
  GitFork,
  PackageCheck,
  PackagePlus,
  PackageX,
} from 'lucide-react';
import Card from '../common/Card.jsx';

function SummaryCard({ icon: Icon, label, value, detail }) {
  return (
    <Card className="dependency-summary-card">
      <span className="dependency-summary-card__icon"><Icon size={17} aria-hidden="true" /></span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </Card>
  );
}

export default function DependencySummary({ summary }) {
  const outdated = summary?.outdatedDependencies;
  return (
    <div className="dependency-summary">
      <SummaryCard
        icon={Boxes}
        label="Total dependencies"
        value={summary?.totalDependencies?.toLocaleString() ?? '0'}
      />
      <SummaryCard
        icon={PackageCheck}
        label="Production"
        value={summary?.productionDependencies?.toLocaleString() ?? '0'}
      />
      <SummaryCard
        icon={PackagePlus}
        label="Development"
        value={summary?.developmentDependencies?.toLocaleString() ?? '0'}
      />
      <SummaryCard
        icon={PackageX}
        label="Outdated"
        value={outdated === null || outdated === undefined
          ? 'Unavailable'
          : outdated.toLocaleString()}
        detail={outdated === null ? 'Latest versions not verified' : undefined}
      />
      <SummaryCard
        icon={GitFork}
        label="Unique packages"
        value={summary?.uniquePackages?.toLocaleString() ?? '0'}
      />
    </div>
  );
}
