import { ArrowRightLeft, Lightbulb, Sparkles } from 'lucide-react';
import Card from '../common/Card.jsx';

function InsightGroup({ icon: Icon, items, title }) {
  return (
    <Card className="comparison-insight-card">
      <div className="comparison-insight-card__heading">
        <span><Icon size={16} aria-hidden="true" /></span>
        <h3>{title}</h3>
      </div>
      {items.length > 0
        ? (
            <ul>
              {items.map((item, index) => <li key={`${title}-${index}`}>{item}</li>)}
            </ul>
          )
        : <p>No evidence-based {title.toLowerCase()} are available for this comparison.</p>}
    </Card>
  );
}

export default function ComparisonInsights({ insights }) {
  return (
    <section className="comparison-section" aria-label="Comparison insights">
      <div className="comparison-section__heading">
        <div>
          <span className="eyebrow">Based on returned evidence</span>
          <h2>Similarities &amp; differences</h2>
        </div>
        <p>Rule-based summaries only; ARCHLYTIC does not rank repository quality.</p>
      </div>
      <div className="comparison-insights-grid">
        <InsightGroup icon={ArrowRightLeft} items={insights.similarities || []} title="Similarities" />
        <InsightGroup icon={ArrowRightLeft} items={insights.keyDifferences || []} title="Key differences" />
        <InsightGroup icon={Lightbulb} items={insights.technicalInsights || []} title="Technical insights" />
      </div>
      {(!insights.languages?.complete ||
        !insights.technologies?.complete ||
        !insights.contributors?.complete) && (
        <p className="comparison-inline-notice" role="status">
          One or more repositories have incomplete language, technology, or contributor evidence.
          Shared and unique results are scoped to data that was successfully returned.
        </p>
      )}
      {insights.mostRecentRetrievedActivity && (
        <Card className="comparison-recent-note">
          <Sparkles size={16} aria-hidden="true" />
          <p>
            The newest retrieved commit date is shown for context only. Each repository contributes
            at most 10 recent commits, so this is not a full activity ranking.
          </p>
        </Card>
      )}
    </section>
  );
}
