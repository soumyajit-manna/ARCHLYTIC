import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import AnalysisSection from './AnalysisSection.jsx';
import RepositoryEvidence from './RepositoryEvidence.jsx';

const insightIcons = {
  positive: CheckCircle2,
  informational: Info,
  warning: AlertTriangle,
};

export default function RepositoryInsights({ insights, structure }) {
  return (
    <AnalysisSection
      className="analysis-section--wide"
      description="Rule-based observations grounded in the data available from GitHub; these are not quality or security certifications."
      title="Repository insights"
    >
      {insights.length === 0
        ? <p className="analysis-empty">No additional observations can be made from the available data.</p>
        : (
            <ul className="repository-insights">
              {insights.map((insight) => {
                const Icon = insightIcons[insight.category] || Info;
                return (
                  <li className={`repository-insight repository-insight--${insight.category}`} key={insight.id}>
                    <Icon size={18} aria-hidden="true" />
                    <div>
                      <strong>{insight.title}</strong>
                      <p>{insight.message}</p>
                      {insight.evidence.length > 0 && (
                        <small>
                          <RepositoryEvidence
                            prefix="Evidence"
                            structure={structure}
                            values={insight.evidence}
                          />
                        </small>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
    </AnalysisSection>
  );
}
