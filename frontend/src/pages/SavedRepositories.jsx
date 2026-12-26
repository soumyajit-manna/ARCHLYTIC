import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownUp,
  ArrowUpRight,
  Bookmark,
  CircleAlert,
  ExternalLink,
  GitFork,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import Loader from '../components/common/Loader.jsx';
import { useDashboardNotifications } from '../context/DashboardNotificationContext.jsx';
import { getRepositoryOverview } from '../services/github.js';
import {
  listSavedRepositories,
  removeSavedRepository,
} from '../services/savedRepositories.js';

const PAGE_SIZE = 12;

function repositoryKey({ owner, repository }) {
  return `${owner.toLowerCase()}/${repository.toLowerCase()}`;
}

function getErrorMessage(error, fallback) {
  return error.response?.data?.message || fallback;
}

function formatNumber(value) {
  return Number.isFinite(value) ? new Intl.NumberFormat().format(value) : null;
}

function formatSavedDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Saved date unavailable'
    : `Saved ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)}`;
}

function RepositoryCard({ savedRepository, repositoryData, onRemove, removing, removeError }) {
  const { owner, repository, savedAt } = savedRepository;
  const fullName = `${owner}/${repository}`;
  const overview = repositoryData?.overview;
  const avatarUrl = overview?.owner?.avatarUrl;
  const overviewError = repositoryData?.error;

  return (
    <Card className="saved-repository-card">
      <div className="saved-repository-card__top">
        <div className="saved-repository-card__identity">
          {avatarUrl
            ? <img alt="" className="saved-repository-card__avatar" src={avatarUrl} />
            : <span className="saved-repository-card__avatar saved-repository-card__avatar--fallback"><Bookmark size={18} /></span>}
          <div className="saved-repository-card__name">
            <span className="eyebrow">{owner}</span>
            <h2><Link to={`/dashboard/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`}>{repository}</Link></h2>
          </div>
        </div>
        <Button
          aria-label={`Remove ${fullName} from saved repositories`}
          disabled={removing}
          icon={Trash2}
          onClick={() => onRemove(savedRepository)}
          size="small"
          variant="ghost"
        >
          {removing ? 'Removing…' : 'Remove'}
        </Button>
      </div>

      <p className="saved-repository-card__description">
        {overview?.description || (overviewError ? 'Live repository details could not be loaded.' : 'Loading live repository details…')}
      </p>

      {overviewError && (
        <p className="saved-repository-card__notice" role="status">
          {overviewError}
        </p>
      )}
      {removeError && <p className="saved-repository-card__notice" role="alert">{removeError}</p>}

      <div className="saved-repository-card__meta">
        <span>{formatSavedDate(savedAt)}</span>
        {overview?.primaryLanguage && <span className="saved-repository-card__language">{overview.primaryLanguage}</span>}
      </div>
      <div className="saved-repository-card__stats">
        <span><Star size={14} aria-hidden="true" /> {formatNumber(overview?.stars) ?? '—'} stars</span>
        <span><GitFork size={14} aria-hidden="true" /> {formatNumber(overview?.forks) ?? '—'} forks</span>
        {overview?.htmlUrl && (
          <a href={overview.htmlUrl} rel="noopener noreferrer" target="_blank">
            GitHub <ExternalLink size={13} aria-hidden="true" />
          </a>
        )}
      </div>
    </Card>
  );
}

export default function SavedRepositories() {
  const { addNotification } = useDashboardNotifications();
  const [repositories, setRepositories] = useState([]);
  const [metadata, setMetadata] = useState({});
  const metadataRef = useRef(new Map());
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('recent');
  const [nextOffset, setNextOffset] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [removingKey, setRemovingKey] = useState('');
  const [removeErrors, setRemoveErrors] = useState({});
  const requestId = useRef(0);
  const loadMoreController = useRef(null);

  const loadPage = useCallback(async ({ offset, append, signal }) => {
    const page = await listSavedRepositories({ search, sort, offset, limit: PAGE_SIZE, signal });
    setRepositories((current) => append ? [...current, ...page.repositories] : page.repositories);
    setNextOffset(page.nextOffset);
  }, [search, sort]);

  useEffect(() => {
    const controller = new AbortController();
    const currentRequestId = ++requestId.current;
    setLoading(true);
    loadMoreController.current?.abort();
    loadMoreController.current = null;
    setLoadingMore(false);
    setError('');
    setRepositories([]);
    setNextOffset(null);

    loadPage({ offset: 0, append: false, signal: controller.signal })
      .catch((requestError) => {
        if (!controller.signal.aborted && currentRequestId === requestId.current) {
          setError(getErrorMessage(requestError, 'Could not load your saved repositories.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && currentRequestId === requestId.current) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
      loadMoreController.current?.abort();
    };
  }, [loadPage]);

  useEffect(() => {
    if (!repositories.length) {
      return undefined;
    }

    const controller = new AbortController();
    const pending = repositories.filter((item) => !metadataRef.current.has(repositoryKey(item)));
    let cursor = 0;

    async function loadNextMetadata() {
      while (cursor < pending.length && !controller.signal.aborted) {
        const savedRepository = pending[cursor];
        cursor += 1;
        const key = repositoryKey(savedRepository);
        try {
          const overview = await getRepositoryOverview(
            savedRepository.owner,
            savedRepository.repository,
            { signal: controller.signal },
          );
          metadataRef.current.set(key, { overview });
          setMetadata((current) => ({ ...current, [key]: { overview } }));
        } catch (requestError) {
          if (!controller.signal.aborted) {
            const item = { error: getErrorMessage(requestError, 'Live repository details are unavailable.') };
            metadataRef.current.set(key, item);
            setMetadata((current) => ({ ...current, [key]: item }));
          }
        }
      }
    }

    void Promise.all(Array.from({ length: Math.min(3, pending.length) }, () => loadNextMetadata()));
    return () => controller.abort();
  }, [repositories]);

  async function handleSearch(event) {
    event.preventDefault();
    setSearch(searchInput.trim());
  }

  async function handleLoadMore() {
    if (nextOffset === null || loadingMore) {
      return;
    }

    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoadingMore(true);
    setError('');
    try {
      await loadPage({ offset: nextOffset, append: true, signal: controller.signal });
    } catch (requestError) {
      if (!controller.signal.aborted) {
        setError(getErrorMessage(requestError, 'Could not load more saved repositories.'));
      }
    } finally {
      if (loadMoreController.current === controller) {
        loadMoreController.current = null;
        setLoadingMore(false);
      }
    }
  }

  async function handleRemove(savedRepository) {
    const key = repositoryKey(savedRepository);
    setRemovingKey(key);
    setRemoveErrors((current) => ({ ...current, [key]: '' }));
    try {
      await removeSavedRepository(savedRepository.owner, savedRepository.repository);
      setRepositories((current) => current.filter((item) => repositoryKey(item) !== key));
      setNextOffset((current) => current === null ? null : Math.max(0, current - 1));
      addNotification({
        kind: 'saved',
        title: 'Repository removed',
        message: `${savedRepository.owner}/${savedRepository.repository} was removed from your saved repositories.`,
        href: '/dashboard/saved',
      });
    } catch (requestError) {
      setRemoveErrors((current) => ({
        ...current,
        [key]: getErrorMessage(requestError, 'Could not remove this saved repository.'),
      }));
    } finally {
      setRemovingKey('');
    }
  }

  const emptyMessage = search
    ? 'No saved repositories match your search.'
    : 'Save a public repository from its overview page and it will appear here.';

  return (
    <div className="saved-repositories-page">
      <header className="saved-repositories-heading">
        <div className="saved-repositories-heading__icon"><Bookmark size={20} aria-hidden="true" /></div>
        <span className="eyebrow">Your library</span>
        <h1>Saved repositories</h1>
        <p>Keep the public repositories you want to revisit in one place.</p>
      </header>

      <form className="saved-repositories-toolbar" onSubmit={handleSearch}>
        <label className="saved-repositories-search">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Search saved repositories</span>
          <input
            maxLength={100}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by owner or repository"
            value={searchInput}
          />
          <Button disabled={loading} size="small" type="submit">Search</Button>
        </label>
        <label className="saved-repositories-sort">
          <ArrowDownUp size={15} aria-hidden="true" />
          <span className="sr-only">Sort saved repositories</span>
          <select onChange={(event) => setSort(event.target.value)} value={sort}>
            <option value="recent">Recently saved</option>
            <option value="oldest">Oldest saved</option>
            <option value="name">Name</option>
          </select>
        </label>
      </form>

      {error && (
        <Card className="saved-repositories-error" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p>{error}</p>
        </Card>
      )}

      {loading && (
        <div className="saved-repositories-state" role="status">
          <Loader label="Loading saved repositories" />
          <span>Loading your library…</span>
        </div>
      )}

      {!loading && !error && repositories.length === 0 && (
        <Card className="saved-repositories-empty">
          <span className="saved-repositories-empty__icon"><Bookmark size={21} aria-hidden="true" /></span>
          <h2>{search ? 'No matches found' : 'Your library is ready'}</h2>
          <p>{emptyMessage}</p>
          {!search && (
            <Button href="/" icon={ArrowUpRight} size="small">Explore repositories</Button>
          )}
        </Card>
      )}

      {!loading && repositories.length > 0 && (
        <>
          <div className="saved-repositories-results">
            <span>{search ? `Results for “${search}”` : 'Your saved list'}</span>
            <span>{repositories.length}{nextOffset !== null ? '+' : ''} repositories</span>
          </div>
          <div className="saved-repositories-grid">
            {repositories.map((savedRepository) => {
              const key = repositoryKey(savedRepository);
              return (
                <RepositoryCard
                  key={key}
                  onRemove={handleRemove}
                  repositoryData={metadata[key]}
                  removeError={removeErrors[key]}
                  removing={removingKey === key}
                  savedRepository={savedRepository}
                />
              );
            })}
          </div>
          {nextOffset !== null && (
            <div className="saved-repositories-load-more">
              <Button disabled={loadingMore} onClick={handleLoadMore} variant="secondary">
                {loadingMore ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
