import { useEffect, useState } from 'react';

const brandLetters = 'ARCHLYTIC'.split('');

export default function InitialLoading() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setVisible(false), 2200);
    return () => window.clearTimeout(timeoutId);
  }, []);

  if (!visible) return null;

  return (
    <div className="initial-loading" role="status" aria-live="polite">
      <div className="initial-loading__glow" aria-hidden="true" />
      <div className="initial-loading__brand">
        <div className="initial-loading__word" aria-label="ARCHLYTIC">
          {brandLetters.map((letter, index) => (
            <span
              aria-hidden="true"
              key={`${letter}-${index}`}
              style={{ '--letter-index': index }}
            >
              {letter}
            </span>
          ))}
        </div>
        <div className="initial-loading__tagline">
          <i />
          <span>Architecture meets analytics</span>
          <i />
        </div>
        <div className="initial-loading__progress" aria-hidden="true"><i /></div>
      </div>
    </div>
  );
}
