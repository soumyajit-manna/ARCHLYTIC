import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  FileText,
  FlaskConical,
  Info,
  Scale,
  Wrench,
} from 'lucide-react';
import VisualizationCard from './VisualizationCard.jsx';

const statusIcons = {
  positive: CheckCircle2,
  informational: Info,
  warning: AlertTriangle,
};

function getActivityIndicator(health) {
  const observation = health?.observations?.find((item) =>
    ['Recently updated', 'Recent push not detected', 'No recent pushes', 'Push activity unavailable']
      .includes(item.title));
  return observation
    ? { label: 'Repository activity', ...observation }
    : {
        label: 'Repository activity',
        category: 'informational',
        title: 'Activity unavailable',
        message: 'GitHub did not provide a usable push date.',
        evidence: [],
      };
}

export default function RepositoryHealthChart({
  className = '',
  health,
  structure,
  technologies = [],
}) {
  const testTechnology = technologies.find((technology) => technology.category === 'testing');
  const dockerTechnology = technologies.find((technology) => technology.name === 'Docker');
  const indicators = [
    getActivityIndicator(health),
    {
      label: 'Documentation',
      title: structure?.hasReadme ? 'README detected' : 'README not detected',
      message: structure
        ? structure.hasReadme
          ? 'A README is present in the repository root.'
          : 'No recognized README file was returned at the repository root.'
        : 'Root-level documentation data is unavailable.',
      evidence: structure?.importantFiles?.filter((name) => /^readme/i.test(name)) || [],
      category: !structure ? 'informational' : structure.hasReadme ? 'positive' : 'warning',
    },
    {
      label: 'License',
      title: health?.metrics?.license?.name || 'No license metadata',
      message: health?.metrics?.license
        ? 'GitHub reports license metadata for this repository.'
        : 'GitHub does not report a repository license.',
      evidence: health?.metrics?.license?.spdxId
        ? [health.metrics.license.spdxId]
        : [],
      category: !health ? 'informational' : health.metrics.license ? 'positive' : 'warning',
    },
    {
      label: 'Testing signals',
      title: testTechnology?.name || (!structure ? 'Testing data unavailable' : structure.hasTestDirectory ? 'Test directory detected' : 'No test marker detected'),
      message: !structure
        ? 'Root-level contents could not be loaded, so no testing conclusion is available.'
        : testTechnology
        ? 'A root-level testing configuration file provided this evidence.'
        : structure.hasTestDirectory
          ? 'A root-level directory commonly used for tests is present.'
          : 'No root-level test configuration or conventional test directory was detected.',
      evidence: testTechnology?.evidence?.flatMap((item) => item.value) ||
        structure?.commonDirectories?.filter((name) => /^(?:test|tests|__tests__)$/i.test(name)) ||
        [],
      category: testTechnology || structure?.hasTestDirectory
        ? 'positive'
        : 'informational',
    },
    {
      label: 'Container configuration',
      title: dockerTechnology ? 'Docker detected' : structure ? 'No Docker marker detected' : 'Container data unavailable',
      message: dockerTechnology
        ? 'A root-level Docker configuration file provided this evidence.'
        : structure
          ? 'No supported root-level Docker configuration file was detected.'
          : 'Root-level contents could not be loaded, so no container conclusion is available.',
      evidence: dockerTechnology?.evidence?.flatMap((item) => item.value) || [],
      category: dockerTechnology ? 'positive' : 'informational',
    },
  ];

  const iconForIndicator = (label) => {
    if (label === 'Repository activity') return Wrench;
    if (label === 'Documentation') return FileText;
    if (label === 'License') return Scale;
    if (label === 'Testing signals') return FlaskConical;
    return CircleHelp;
  };

  return (
    <VisualizationCard
      className={className}
      description="Evidence-based observations, not a security or code-quality certification. No numeric score is assigned."
      id="analysis-repository-health"
      title="Repository health"
    >
      <div className="repository-health-visualization">
        {indicators.map((indicator) => {
          const Icon = iconForIndicator(indicator.label);
          const StatusIcon = statusIcons[indicator.category] || CircleHelp;
          return (
            <article
              className={`repository-health-indicator repository-health-indicator--${indicator.category}`}
              key={indicator.label}
            >
              <div className="repository-health-indicator__icon"><Icon size={17} aria-hidden="true" /></div>
              <div className="repository-health-indicator__copy">
                <span>{indicator.label}</span>
                <strong>{indicator.title}</strong>
                <p>{indicator.message}</p>
                {indicator.evidence.length > 0 && (
                  <small>{indicator.evidence.join(' · ')}</small>
                )}
              </div>
              <StatusIcon className="repository-health-indicator__status" size={16} aria-hidden="true" />
            </article>
          );
        })}
      </div>
    </VisualizationCard>
  );
}
