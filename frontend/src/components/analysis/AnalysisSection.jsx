export default function AnalysisSection({
  children,
  className = '',
  description,
  title,
}) {
  const headingId = `analysis-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <section
      aria-labelledby={headingId}
      className={`analysis-section ${className}`.trim()}
    >
      <div className="analysis-section__heading">
        <h2 id={headingId} tabIndex={-1}>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </section>
  );
}
