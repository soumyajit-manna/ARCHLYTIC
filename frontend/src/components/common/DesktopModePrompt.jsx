import { useEffect, useState } from 'react';
import { Monitor, RefreshCw } from 'lucide-react';

const PHONE_MEDIA_QUERY = '(max-width: 540px)';

export default function DesktopModePrompt() {
  const [isPhoneViewport, setIsPhoneViewport] = useState(() =>
    window.matchMedia(PHONE_MEDIA_QUERY).matches);

  useEffect(() => {
    const mediaQuery = window.matchMedia(PHONE_MEDIA_QUERY);
    function syncViewport(event) {
      setIsPhoneViewport(event.matches);
    }
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', syncViewport);
    } else {
      mediaQuery.addListener(syncViewport);
    }
    syncViewport(mediaQuery);
    return () => {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', syncViewport);
      } else {
        mediaQuery.removeListener(syncViewport);
      }
    };
  }, []);

  useEffect(() => {
    if (!isPhoneViewport) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isPhoneViewport]);

  if (!isPhoneViewport) return null;

  return (
    <div
      aria-labelledby="desktop-mode-title"
      aria-modal="true"
      className="desktop-mode-prompt"
      role="dialog"
    >
      <div className="desktop-mode-prompt__panel">
        <span className="desktop-mode-prompt__icon">
          <Monitor size={27} aria-hidden="true" />
        </span>
        <span className="eyebrow">Desktop experience required</span>
        <h1 id="desktop-mode-title">Turn on Desktop site</h1>
        <p>
          ARCHLYTIC uses detailed repository graphs and dashboards that need a
          desktop-width browser view.
        </p>
        <ol>
          <li>Open your browser menu.</li>
          <li>Enable <strong>Desktop site</strong> or <strong>Desktop mode</strong>.</li>
          <li>Reload this page.</li>
        </ol>
        <button
          onClick={() => window.location.reload()}
          type="button"
        >
          <RefreshCw size={15} aria-hidden="true" />
          I enabled Desktop mode
        </button>
        <small>Desktop mode is controlled by your browser, not the website.</small>
      </div>
    </div>
  );
}
