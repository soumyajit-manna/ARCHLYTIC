import { Boxes, CircleHelp } from 'lucide-react';
import Badge from '../common/Badge.jsx';
import Card from '../common/Card.jsx';
import AnalysisSection from './AnalysisSection.jsx';
import RepositoryEvidence from './RepositoryEvidence.jsx';

export default function TechnologyStack({ technologies, availability, structure }) {
  return (
    <AnalysisSection
      description="Detections are limited to GitHub language metadata and root-level filenames."
      title="Technology stack"
    >
      {technologies.length === 0
        ? (
            <p className="analysis-empty">
              {availability === 'unavailable'
                ? 'Technology evidence is unavailable because its source data could not be loaded.'
                : availability === 'partial'
                  ? 'Some evidence sources could not be loaded; no supported technologies were identified in the available data.'
                  : 'No supported technologies were identified from the available evidence.'}
            </p>
          )
        : (
            <>
              {availability === 'partial' && (
                <p className="technology-partial-notice">
                  Some evidence sources could not be loaded; detections below use only the available data.
                </p>
              )}
              <div className="technology-grid">
                {technologies.map((technology) => (
                  <Card className="technology-card" key={technology.name}>
                    <div className="technology-card__heading">
                      <span><Boxes size={16} aria-hidden="true" /></span>
                      <div>
                        <strong>{technology.name}</strong>
                        <Badge tone="cyan">{technology.category}</Badge>
                      </div>
                    </div>
                    <ul>
                      {technology.evidence.map((evidence, index) => (
                        <li key={`${evidence.source}-${index}`}>
                          <CircleHelp size={13} aria-hidden="true" />
                          <RepositoryEvidence
                            linkFiles={[
                              'Root-level filename',
                              'Root-level configuration or manifest',
                            ].includes(evidence.source)}
                            prefix={evidence.source}
                            structure={structure}
                            values={Array.isArray(evidence.value) ? evidence.value : [evidence.value]}
                          />
                        </li>
                      ))}
                    </ul>
                  </Card>
                ))}
              </div>
            </>
          )}
    </AnalysisSection>
  );
}
