export default function ChartTooltip({
  active,
  details,
  label,
  payload,
  title,
  valueFormatter = (value) => value,
  valueLabel = 'Value',
}) {
  if (!active || !payload?.length) {
    return null;
  }

  const item = payload[0].payload;
  const heading = typeof title === 'function'
    ? title(item, label)
    : title || label || item.name || item.date;
  const formattedValue = valueFormatter(payload[0].value, item);
  const detailRows = typeof details === 'function' ? details(item) : [];

  return (
    <div className="visualization-tooltip">
      {heading && <strong>{heading}</strong>}
      <span>{valueLabel}: {formattedValue}</span>
      {detailRows.map(({ label: detailLabel, value }, index) => (
        <small key={`${detailLabel}-${index}`}>{detailLabel}: {value}</small>
      ))}
    </div>
  );
}
