import {
  Boxes,
  HeartPulse,
  Network,
  PackageSearch,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
} from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import {
  dashboardNavigation,
  dashboardSecondaryNavigation,
} from '../../constants/navigation.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { getRepositoryOverviewPath } from '../../utils/repositoryNavigation.js';
import UserAvatar from '../common/UserAvatar.jsx';

function NavigationItems({ items, collapsed }) {
  return items.map(({ label, to, icon: Icon, end }) => (
    <NavLink
      aria-label={label}
      className={({ isActive }) => `sidebar-link${isActive ? ' sidebar-link--active' : ''}`}
      end={end}
      key={to}
      title={collapsed ? label : undefined}
      to={to}
    >
      <Icon size={18} aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  ));
}

export default function DashboardSidebar({ collapsed, currentRepository, onToggle }) {
  const { user } = useAuth();
  const owner = currentRepository?.owner;
  const repo = currentRepository?.repo;
  const repositoryPath = owner && repo
    ? getRepositoryOverviewPath(currentRepository)
    : null;
  const architecturePath = repositoryPath ? `${repositoryPath}/architecture` : null;
  const dependenciesPath = repositoryPath ? `${repositoryPath}/dependencies` : null;
  const assistantPath = repositoryPath ? `${repositoryPath}/ai-assistant` : null;
  const technologyPath = repositoryPath ? `${repositoryPath}/technology` : null;
  const healthScorePath = repositoryPath ? `${repositoryPath}/health-score` : null;
  const repositoryLabel = owner && repo ? `${owner}/${repo}` : '';
  const navigationItems = dashboardNavigation.map((item) => (
    item.label === 'Repositories' && repositoryPath
      ? { ...item, to: repositoryPath, end: true }
      : item
  ));

  return (
    <aside className={`dashboard-sidebar${collapsed ? ' dashboard-sidebar--collapsed' : ''}`}>
      <div className="dashboard-sidebar__brand-row">
        <Link className="brand" to="/" aria-label="ARCHLYTIC home">
          <span className="brand__mark" aria-hidden="true"><span /><span /><span /></span>
          {!collapsed && <span>ARCH<span className="brand__accent">LYTIC</span></span>}
        </Link>
        <button
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="sidebar-toggle"
          onClick={onToggle}
          type="button"
        >
          {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
      </div>

      <div className="sidebar-workspace">
        <span className="workspace-avatar">A</span>
        {!collapsed && (
          <span className="workspace-copy">
            <strong>ARCHLYTIC workspace</strong>
            <small>Personal</small>
          </span>
        )}
      </div>

      <div className="sidebar-scroll">
        <div className="sidebar-group">
          {!collapsed && <p className="sidebar-group__label">Workspace</p>}
          <NavigationItems items={navigationItems} collapsed={collapsed} />
          {technologyPath && (
            <NavLink
              aria-label={`Technology stack: ${repositoryLabel}`}
              className={({ isActive }) => `sidebar-link${isActive ? ' sidebar-link--active' : ''}`}
              end
              title={collapsed ? `Technology stack: ${repositoryLabel}` : undefined}
              to={technologyPath}
            >
              <Boxes size={18} aria-hidden="true" />
              <span>Technology stack</span>
            </NavLink>
          )}
          {healthScorePath && (
            <NavLink
              aria-label={`Repository health: ${repositoryLabel}`}
              className={({ isActive }) => `sidebar-link${isActive ? ' sidebar-link--active' : ''}`}
              end
              title={collapsed ? `Repository health: ${repositoryLabel}` : undefined}
              to={healthScorePath}
            >
              <HeartPulse size={18} aria-hidden="true" />
              <span>Repository health</span>
            </NavLink>
          )}
          {architecturePath && (
            <NavLink
              aria-label={`Architecture map: ${repositoryLabel}`}
              className={({ isActive }) => `sidebar-link${isActive ? ' sidebar-link--active' : ''}`}
              end
              title={collapsed ? `Architecture map: ${repositoryLabel}` : undefined}
              to={architecturePath}
            >
              <Network size={18} aria-hidden="true" />
              <span>Architecture map</span>
            </NavLink>
          )}
          {dependenciesPath && (
            <NavLink
              aria-label={`Dependency analysis: ${repositoryLabel}`}
              className={({ isActive }) => `sidebar-link${isActive ? ' sidebar-link--active' : ''}`}
              end
              title={collapsed ? `Dependency analysis: ${repositoryLabel}` : undefined}
              to={dependenciesPath}
            >
              <PackageSearch size={18} aria-hidden="true" />
              <span>Dependencies</span>
            </NavLink>
          )}
          {assistantPath && (
            <NavLink
              aria-label={`AI assistant: ${repositoryLabel}`}
              className={({ isActive }) => `sidebar-link${isActive ? ' sidebar-link--active' : ''}`}
              end
              title={collapsed ? `AI assistant: ${repositoryLabel}` : undefined}
              to={assistantPath}
            >
              <Sparkles size={18} aria-hidden="true" />
              <span>AI assistant</span>
            </NavLink>
          )}
        </div>
        <div className="sidebar-group sidebar-group--bottom">
          {!collapsed && <p className="sidebar-group__label">Preferences</p>}
          <NavigationItems items={dashboardSecondaryNavigation} collapsed={collapsed} />
        </div>

        {!collapsed && (
          <div className="sidebar-note">
            <span className="sidebar-note__spark">✳</span>
            <strong>Explore the repository.</strong>
            <p>Open the architecture map to browse files and evidence.</p>
          </div>
        )}
      </div>
      <div className="sidebar-footer">
        <UserAvatar className="sidebar-avatar" user={user} />
        {!collapsed && (
          <span className="profile-copy">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </span>
        )}
      </div>
    </aside>
  );
}
