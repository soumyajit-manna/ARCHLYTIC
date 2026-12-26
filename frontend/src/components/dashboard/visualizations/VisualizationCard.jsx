import { AlertCircle, RefreshCw } from 'lucide-react';
import Card from '../../common/Card.jsx';

export default function VisualizationCard({
  children,
  className = '',
  description,
  emptyMessage,
  error,
  id,
  loading = false,
  onRetry,
  title,
}) {
  return (
    <section
      aria-label={title}
      className={`visualization-section ${className}`.trim()}
      id={id}
      tabIndex={id ? -1 : undefined}
    >
      <div className="visualization-section__heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
      </div>
      <Card className="visualization-card">
        {loading
          ? (
              <div className="visualization-skeleton" aria-label={`Loading ${title}`} role="status">
                <span />
                <span />
                <span />
              </div>
            )
          : error
            ? (
                <div className="visualization-state visualization-state--error" role="alert">
                  <AlertCircle size={18} aria-hidden="true" />
                  <p>{error}</p>
                  {onRetry && (
                    <button className="visualization-retry" onClick={onRetry} type="button">
                      <RefreshCw size={13} aria-hidden="true" /> Try again
                    </button>
                  )}
                </div>
              )
            : emptyMessage
              ? <p className="visualization-empty">{emptyMessage}</p>
              : children}
      </Card>
    </section>
  );
}
