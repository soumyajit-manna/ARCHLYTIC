import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  BookmarkCheck,
  Bot,
  Github,
  LoaderCircle,
  LogOut,
  Search,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useDashboardNotifications } from '../../context/DashboardNotificationContext.jsx';
import { listSavedRepositories } from '../../services/savedRepositories.js';
import { validateRepository } from '../../services/github.js';
import {
  getDashboardSearchResults,
  getGitHubRepositoryCandidate,
} from '../../utils/dashboardSearch.js';
import { getRepositoryOverviewPath } from '../../utils/repositoryNavigation.js';
import UserAvatar from '../common/UserAvatar.jsx';

function getSearchErrorMessage(error, fallback) {
  return error.response?.data?.message || error.message || fallback;
}

function formatNotificationTime(value) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';

  const elapsed = Math.max(0, Date.now() - timestamp);
  if (elapsed < 60_000) return 'Just now';
  if (elapsed < 60 * 60_000) return `${Math.floor(elapsed / 60_000)}m ago`;
  if (elapsed < 24 * 60 * 60_000) return `${Math.floor(elapsed / (60 * 60_000))}h ago`;
  return new Date(value).toLocaleDateString();
}

export default function DashboardTopbar({ title, repository }) {
  const { logout, user } = useAuth();
  const {
    notifications,
    unreadCount,
    hasMoreNotifications,
    notificationsLoading,
    loadMoreNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
  } = useDashboardNotifications();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationFilter, setNotificationFilter] = useState('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [savedMatches, setSavedMatches] = useState([]);
  const [savedSearchLoading, setSavedSearchLoading] = useState(false);
  const [savedSearchError, setSavedSearchError] = useState('');
  const [repositorySearchError, setRepositorySearchError] = useState('');
  const [resolvingRepository, setResolvingRepository] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const searchContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const notificationsContainerRef = useRef(null);

  const destinationResults = useMemo(
    () => getDashboardSearchResults(searchQuery, repository),
    [repository, searchQuery],
  );
  const githubCandidate = getGitHubRepositoryCandidate(searchQuery);
  const groups = useMemo(() => {
    const savedResults = savedMatches.map((savedRepository) => {
      const repositoryPath = getRepositoryOverviewPath({
        owner: savedRepository.owner,
        repo: savedRepository.repository,
      });
      return {
        id: `saved:${savedRepository.owner}/${savedRepository.repository}`,
        category: 'Saved repositories',
        label: `${savedRepository.owner}/${savedRepository.repository}`,
        description: 'Open saved repository overview',
        to: repositoryPath,
        icon: Github,
      };
    });
    const results = [
      ...destinationResults,
      ...savedResults,
      ...(githubCandidate
        ? [{
          id: 'github-repository',
          category: 'GitHub',
          label: 'Open GitHub repository',
          description: githubCandidate,
          repositoryUrl: githubCandidate,
          icon: Github,
        }]
        : []),
    ];
    const categories = ['Workspace', 'Current repository', 'Saved repositories', 'GitHub'];

    return categories
      .map((category) => ({
        category,
        results: results.filter((result) => result.category === category),
      }))
      .filter((group) => group.results.length > 0);
  }, [destinationResults, githubCandidate, savedMatches]);
  const flatResults = groups.flatMap((group) => group.results);

  async function handleLogout() {
    setLogoutError('');
    try {
      await logout();
      navigate('/');
    } catch (error) {
      setLogoutError(error.message);
    }
  }

  function closeSearch() {
    setSearchOpen(false);
    setSearchQuery('');
    setActiveIndex(0);
    setRepositorySearchError('');
  }

  useEffect(() => {
    function handleGlobalKeyDown(event) {
      if (event.key === 'Escape') {
        setNotificationsOpen(false);
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setNotificationsOpen(false);
        setSearchQuery('');
        setSearchOpen(true);
        window.requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    }

    function handleOutsidePointerDown(event) {
      if (!searchContainerRef.current?.contains(event.target)) {
        closeSearch();
      }
      if (!notificationsContainerRef.current?.contains(event.target)) {
        setNotificationsOpen(false);
      }
    }

    window.addEventListener('keydown', handleGlobalKeyDown);
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, []);

  useEffect(() => {
    const query = searchQuery.trim();
    if (!searchOpen || query.length < 2) {
      setSavedMatches([]);
      setSavedSearchLoading(false);
      setSavedSearchError('');
      return undefined;
    }

    const savedQuery = query.slice(0, 100);
    const controller = new AbortController();
    setSavedMatches([]);
    setSavedSearchLoading(true);
    setSavedSearchError('');
    const timeoutId = window.setTimeout(() => {
      listSavedRepositories({ search: savedQuery, limit: 5, signal: controller.signal })
        .then((page) => {
          if (!controller.signal.aborted) {
            setSavedMatches(page.repositories);
          }
        })
        .catch((error) => {
          if (!controller.signal.aborted) {
            setSavedSearchError(getSearchErrorMessage(error, 'Could not search saved repositories.'));
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSavedSearchLoading(false);
          }
        });
    }, 220);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [searchOpen, searchQuery]);

  useEffect(() => {
    setActiveIndex(0);
  }, [searchQuery, savedMatches]);

  async function handleOpenRepository(repositoryUrl) {
    if (resolvingRepository) {
      return;
    }

    setRepositorySearchError('');
    setResolvingRepository(true);
    try {
      const result = await validateRepository(repositoryUrl);
      if (!result.valid || !result.owner || !result.repository) {
        setRepositorySearchError(result.message || 'Enter a valid public GitHub repository URL.');
        return;
      }

      closeSearch();
      navigate(
        `/dashboard/repositories/${encodeURIComponent(result.owner)}/${encodeURIComponent(result.repository)}`,
        { state: { validatedUrl: result.normalizedUrl } },
      );
    } catch (error) {
      setRepositorySearchError(
        getSearchErrorMessage(error, 'Could not validate this repository. Check your connection and try again.'),
      );
    } finally {
      setResolvingRepository(false);
    }
  }

  function handleSearchKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSearch();
      return;
    }

    if (event.key === 'ArrowDown' && flatResults.length) {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % flatResults.length);
      return;
    }

    if (event.key === 'ArrowUp' && flatResults.length) {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + flatResults.length) % flatResults.length);
      return;
    }

    if (event.key === 'Enter' && flatResults[activeIndex]) {
      event.preventDefault();
      const result = flatResults[activeIndex];
      if (result.repositoryUrl) {
        void handleOpenRepository(result.repositoryUrl);
      } else {
        closeSearch();
        navigate(result.to);
      }
    }
  }

  return (
    <header className="dashboard-topbar">
      <div className="dashboard-breadcrumb">
        <span>Workspace</span><span className="dashboard-breadcrumb__slash">/</span><strong>{title}</strong>
      </div>
      <div className="dashboard-topbar__actions">
        <div className="dashboard-search-container" ref={searchContainerRef}>
          <label className="dashboard-search">
            <Search size={16} aria-hidden="true" />
            <input
              aria-activedescendant={searchOpen && flatResults[activeIndex] ? `dashboard-search-option-${activeIndex}` : undefined}
              aria-autocomplete="list"
              aria-controls="dashboard-search-results"
              aria-expanded={searchOpen}
              aria-label="Search pages, saved repositories, or GitHub"
              autoComplete="off"
              maxLength={2048}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setActiveIndex(0);
                setRepositorySearchError('');
              }}
              onFocus={() => {
                setNotificationsOpen(false);
                setSearchOpen(true);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search pages or repositories..."
              ref={searchInputRef}
              role="combobox"
              type="search"
              value={searchQuery}
            />
            <span className="dashboard-search__shortcut">Ctrl K</span>
          </label>
          {searchOpen && (
            <div aria-busy={savedSearchLoading || resolvingRepository} className="dashboard-search__panel">
              {groups.length > 0 && (
                <div
                  aria-label="Search suggestions"
                  className="dashboard-search__results"
                  id="dashboard-search-results"
                  role="listbox"
                >
                  {groups.map((group) => (
                    <div aria-label={group.category} key={group.category} role="group">
                      <p className="dashboard-search__group">{group.category}</p>
                      {group.results.map((result) => {
                        const resultIndex = flatResults.indexOf(result);
                        const Icon = result.icon;
                        return (
                          <button
                            aria-selected={activeIndex === resultIndex}
                            className={`dashboard-search__result${activeIndex === resultIndex ? ' dashboard-search__result--active' : ''}`}
                            disabled={Boolean(result.repositoryUrl && resolvingRepository)}
                            id={`dashboard-search-option-${resultIndex}`}
                            key={result.id}
                            onClick={() => {
                              if (result.repositoryUrl) {
                                void handleOpenRepository(result.repositoryUrl);
                              } else {
                                closeSearch();
                                navigate(result.to);
                              }
                            }}
                            onMouseEnter={() => setActiveIndex(resultIndex)}
                            role="option"
                            type="button"
                          >
                            <span className="dashboard-search__result-icon"><Icon size={15} aria-hidden="true" /></span>
                            <span className="dashboard-search__result-copy">
                              <strong>{result.label}</strong>
                              <small>{result.description}</small>
                            </span>
                            {result.repositoryUrl && resolvingRepository
                              ? <LoaderCircle className="dashboard-search__spinner" size={14} aria-label="Validating repository" />
                              : <ArrowUpRight className="dashboard-search__open-icon" size={14} aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
              {savedSearchLoading && <p className="dashboard-search__status" role="status">Searching saved repositories…</p>}
              {savedSearchError && <p className="dashboard-search__status dashboard-search__status--error" role="alert">{savedSearchError}</p>}
              {repositorySearchError && <p className="dashboard-search__status dashboard-search__status--error" role="alert">{repositorySearchError}</p>}
              {!groups.length && !savedSearchLoading && !savedSearchError && !repositorySearchError && (
                <p className="dashboard-search__status" role="status">
                  {searchQuery.trim().length < 2
                    ? 'Type at least 2 characters to search saved repositories.'
                    : 'No matches. Try a page name, saved repository, or GitHub URL.'}
                </p>
              )}
              <p className="dashboard-search__hint">↑↓ Navigate <span>·</span> Enter Open <span>·</span> Esc Close</p>
            </div>
          )}
        </div>
        <div className="dashboard-notifications" ref={notificationsContainerRef}>
          <button
            aria-controls="dashboard-notifications-panel"
            aria-expanded={notificationsOpen}
            aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            className={`icon-button${notificationsOpen ? ' icon-button--active' : ''}`}
            onClick={() => {
              closeSearch();
              setNotificationsOpen((open) => !open);
            }}
            type="button"
          >
            <Bell size={17} aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="dashboard-notification-count">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          {notificationsOpen && (
            <section
              aria-labelledby="dashboard-notifications-title"
              className="dashboard-notifications__panel"
              id="dashboard-notifications-panel"
            >
              <header className="dashboard-notifications__header">
                <div>
                  <h2 id="dashboard-notifications-title">Notifications</h2>
                  <p>{unreadCount ? `${unreadCount} unread` : 'You’re all caught up'}</p>
                </div>
                <div className="dashboard-notifications__actions">
                  <button
                    disabled={!unreadCount}
                    onClick={markAllNotificationsRead}
                    type="button"
                  >
                    Mark all read
                  </button>
                  {notifications.length > 0 && (
                    <button
                      aria-label="Clear all notifications"
                      onClick={clearNotifications}
                      title="Clear all notifications"
                      type="button"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </header>
              {notifications.length > 0 ? (
                <ul className="dashboard-notifications__list">
                  {notifications
                    .filter((notification) => notificationFilter === 'all' || !notification.read)
                    .map((notification) => {
                    const NotificationIcon = notification.kind === 'assistant'
                      ? Bot
                      : notification.kind === 'session'
                        ? LogOut
                        : BookmarkCheck;
                    const content = (
                      <>
                        <span className="dashboard-notifications__icon">
                          <NotificationIcon size={15} aria-hidden="true" />
                        </span>
                        <span className="dashboard-notifications__copy">
                          <strong>{notification.title}</strong>
                          <span>{notification.message}</span>
                          <time dateTime={notification.createdAt}>{formatNotificationTime(notification.createdAt)}</time>
                        </span>
                        {!notification.read && <span className="dashboard-notifications__unread" />}
                      </>
                    );

                    return (
                      <li
                        className={`dashboard-notifications__item${notification.read ? '' : ' dashboard-notifications__item--unread'}`}
                        key={notification.id}
                      >
                        {notification.href ? (
                          <Link
                            onClick={() => {
                              markNotificationRead(notification.id);
                              setNotificationsOpen(false);
                            }}
                            to={notification.href}
                          >
                            {content}
                          </Link>
                        ) : (
                          <div>{content}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="dashboard-notifications__empty">
                  <Bell size={19} aria-hidden="true" />
                  <strong>No notifications yet</strong>
                  <p>Repository saves and completed AI answers will appear here for 30 days.</p>
                </div>
              )}
              {notifications.length > 0 && (
                <div className="dashboard-notifications__footer">
                  <div className="dashboard-notifications__filters" aria-label="Notification filters">
                    <button
                      className={notificationFilter === 'all' ? 'active' : ''}
                      onClick={() => setNotificationFilter('all')}
                      type="button"
                    >
                      All
                    </button>
                    <button
                      className={notificationFilter === 'unread' ? 'active' : ''}
                      onClick={() => setNotificationFilter('unread')}
                      type="button"
                    >
                      Unread
                    </button>
                  </div>
                  {hasMoreNotifications && (
                    <button
                      className="dashboard-notifications__load-more"
                      disabled={notificationsLoading}
                      onClick={loadMoreNotifications}
                      type="button"
                    >
                      {notificationsLoading ? 'Loading…' : 'Load more'}
                    </button>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
        <UserAvatar className="profile-avatar--small" user={user} />
        <button className="dashboard-logout" aria-label="Log out" onClick={handleLogout} type="button">
          <LogOut size={15} aria-hidden="true" />
          <span>Log out</span>
        </button>
      </div>
      {logoutError && <p className="dashboard-logout-error" role="alert">{logoutError}</p>}
    </header>
  );
}
