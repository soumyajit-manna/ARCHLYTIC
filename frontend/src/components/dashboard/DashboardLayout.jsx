import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  getRepositoryContextFromPathname,
  readLastRepository,
  rememberRepository,
} from '../../utils/repositoryNavigation.js';
import DashboardSidebar from './DashboardSidebar.jsx';
import DashboardTopbar from './DashboardTopbar.jsx';

const authNoticeDurationMs = 5000;

const pageTitles = {
  '/dashboard': 'Overview',
  '/dashboard/repositories': 'Repositories',
  '/dashboard/saved': 'Saved repositories',
  '/dashboard/history': 'Analysis history',
  '/dashboard/settings': 'Settings',
  '/dashboard/compare': 'Compare repositories',
};

export default function DashboardLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [lastRepository, setLastRepository] = useState(null);
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const userId = user?.id || '';
  const currentRepository = getRepositoryContextFromPathname(location.pathname);
  const currentOwner = currentRepository?.owner;
  const currentRepo = currentRepository?.repo;
  const authNotice = location.state?.authNotice;
  const repositoryClosed = Boolean(location.state?.repositoryClosed);
  const dismissAuthNotice = useCallback(() => {
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: true,
      state: null,
    });
  }, [location.hash, location.pathname, location.search, navigate]);
  const { pathname } = location;
  let title = pageTitles[pathname] || 'Dashboard';
  if (pathname.startsWith('/dashboard/repositories/')) {
    title = pathname.endsWith('/architecture')
      ? 'Architecture map'
      : pathname.endsWith('/ai-assistant')
        ? 'AI assistant'
        : pathname.endsWith('/dependencies')
          ? 'Dependency analysis'
          : pathname.endsWith('/health-score')
            ? 'Repository health'
            : pathname.endsWith('/technology')
              ? 'Technology stack'
              : 'Repository overview';
  }
  if (pathname.startsWith('/dashboard/history/')) {
    title = 'Historical analysis';
  }

  useEffect(() => {
    setLastRepository(repositoryClosed ? null : readLastRepository(userId));
  }, [pathname, repositoryClosed, userId]);

  useEffect(() => {
    if (!currentOwner || !currentRepo) {
      return;
    }

    const repository = { owner: currentOwner, repo: currentRepo };
    setLastRepository(repository);
    rememberRepository(userId, repository);
  }, [currentOwner, currentRepo, userId]);

  useEffect(() => {
    if (!authNotice) return undefined;

    const timeoutId = window.setTimeout(dismissAuthNotice, authNoticeDurationMs);
    return () => window.clearTimeout(timeoutId);
  }, [authNotice, dismissAuthNotice]);

  return (
    <div className="dashboard-shell">
      <DashboardSidebar
        collapsed={collapsed}
        currentRepository={repositoryClosed ? null : (currentRepository || lastRepository)}
        onToggle={() => setCollapsed((value) => !value)}
      />
      <div className={`dashboard-main${collapsed ? ' dashboard-main--expanded' : ''}`}>
        <DashboardTopbar repository={repositoryClosed ? null : (currentRepository || lastRepository)} title={title} />
        <div className="dashboard-content">
          <div className="dashboard-mobile-title">{title}</div>
          {authNotice && (
            <div className="dashboard-auth-notice" role="status">
              <span>{authNotice}</span>
              <button
                aria-label="Dismiss success message"
                className="dashboard-auth-notice__dismiss"
                onClick={dismissAuthNotice}
                type="button"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          )}
          <Outlet />
        </div>
      </div>
    </div>
  );
}
