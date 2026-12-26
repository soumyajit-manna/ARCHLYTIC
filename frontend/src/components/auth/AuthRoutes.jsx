import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Loader from '../common/Loader.jsx';
import Button from '../common/Button.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getPostLoginDestination } from '../../utils/authNavigation.js';

function AuthLoadingPage() {
  return (
    <main className="auth-state-page" role="status">
      <Loader label="Checking your session" />
      <span>Checking your session…</span>
    </main>
  );
}

function AuthCheckError({ error, onRetry }) {
  return (
    <main className="auth-state-page">
      <div className="auth-state-card" role="alert">
        <h1>We couldn’t verify your session.</h1>
        <p>{error || 'Check your connection and try again.'}</p>
        <Button onClick={onRetry}>Try again</Button>
      </div>
    </main>
  );
}

export function ProtectedRoutes() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') {
    return <AuthLoadingPage />;
  }
  if (auth.status === 'error') {
    return <AuthCheckError error={auth.error} onRetry={auth.refreshUser} />;
  }
  if (!auth.isAuthenticated) {
    const state = auth.logoutCompleted
      ? { logoutCompleted: true }
      : { from: location };
    return <Navigate to="/signin" replace state={state} />;
  }

  return <Outlet />;
}

export function PublicOnlyRoutes() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') {
    return <AuthLoadingPage />;
  }
  if (auth.isAuthenticated) {
    const destination = getPostLoginDestination(location.state);

    return (
      <Navigate
        to={destination}
        replace
        state={auth.message ? { authNotice: auth.message } : null}
      />
    );
  }

  return <Outlet />;
}
