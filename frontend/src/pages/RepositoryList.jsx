import { useEffect, useState } from 'react';
import { ArrowRight, Bookmark, GitBranch, Github, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { validateRepository } from '../services/github.js';
import { listSavedRepositories } from '../services/savedRepositories.js';
import { getRepositoryOverviewPath, readLastRepository } from '../utils/repositoryNavigation.js';

const examples = [
  { owner: 'facebook', repo: 'react', label: 'React' },
  { owner: 'microsoft', repo: 'vscode', label: 'VS Code' },
];

export default function RepositoryList() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [status, setStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastRepository, setLastRepository] = useState(null);
  const [savedCount, setSavedCount] = useState(0);

  useEffect(() => {
    setLastRepository(readLastRepository(user?.id || ''));
    const controller = new AbortController();
    listSavedRepositories({ limit: 50, signal: controller.signal })
      .then((page) => setSavedCount(page.nextOffset !== null ? '50+' : page.repositories.length))
      .catch(() => {});
    return () => controller.abort();
  }, [user?.id]);

  async function openRepository(url) {
    if (!url.trim() || submitting) return;
    setSubmitting(true);
    setStatus('');
    try {
      const result = await validateRepository(url.trim());
      if (!result.valid || !result.owner || !result.repository) {
        setStatus(result.message || 'Enter a valid public GitHub repository.');
        return;
      }
      navigate(getRepositoryOverviewPath({ owner: result.owner, repo: result.repository }), {
        state: { validatedUrl: result.normalizedUrl },
      });
    } catch (error) {
      setStatus(error.response?.data?.message || 'Could not validate this repository. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="repository-list-page">
      <header className="repository-list-heading">
        <span className="repository-list-heading__icon"><GitBranch size={20} aria-hidden="true" /></span>
        <div>
          <span className="eyebrow">Workspace</span>
          <h1>Repositories</h1>
          <p>Open repositories, return to recent work, or jump to your saved library.</p>
        </div>
      </header>

      {lastRepository ? (
        <Card className="repository-workspace-card">
          <div className="repository-workspace-card__status"><i /> Recently opened</div>
          <div className="repository-workspace-card__main">
            <span className="repository-workspace-card__icon"><Github size={20} aria-hidden="true" /></span>
            <div>
              <h2>{lastRepository.owner}/{lastRepository.repo}</h2>
              <p>Continue from the overview or explore the repository architecture.</p>
            </div>
          </div>
          <div className="repository-workspace-card__actions">
            <Button href={getRepositoryOverviewPath(lastRepository)} size="small" icon={ArrowRight}>Open repository</Button>
            <Link className="text-link" to={`${getRepositoryOverviewPath(lastRepository)}/architecture`}>Explore architecture</Link>
          </div>
        </Card>
      ) : (
        <Card className="repository-list-empty repository-discovery">
          <div className="repository-discovery__copy">
            <span className="repository-list-empty__icon"><GitBranch size={21} aria-hidden="true" /></span>
            <h2>Start with a repository</h2>
            <p>Paste a public GitHub URL to open a focused repository overview.</p>
          </div>
          <form
            className="repository-discovery__form"
            onSubmit={(event) => {
              event.preventDefault();
              void openRepository(repositoryUrl);
            }}
          >
            <Github size={16} aria-hidden="true" />
            <input
              aria-label="GitHub repository URL"
              onChange={(event) => setRepositoryUrl(event.target.value)}
              placeholder="https://github.com/owner/repository"
              value={repositoryUrl}
            />
            <button disabled={submitting || !repositoryUrl.trim()} type="submit">
              {submitting ? 'Checking…' : 'Analyze'}
            </button>
          </form>
          {status && <p className="repository-discovery__status" role="alert">{status}</p>}
          <div className="repository-discovery__examples">
            <span>Try an example</span>
            {examples.map((example) => (
              <button
                disabled={submitting}
                key={`${example.owner}/${example.repo}`}
                onClick={() => openRepository(`https://github.com/${example.owner}/${example.repo}`)}
                type="button"
              >
                {example.label}<ArrowRight size={12} aria-hidden="true" />
              </button>
            ))}
          </div>
        </Card>
      )}

      <div className="repository-discovery__lower">
        <Card className="repository-discovery__card">
          <Bookmark size={18} aria-hidden="true" />
          <div><h3>Saved repositories</h3><p>{savedCount ? `${savedCount} saved in your library.` : 'Build a quick-access repository library.'}</p></div>
          <Link aria-label="Open saved repositories" to="/dashboard/saved"><ArrowRight size={16} aria-hidden="true" /></Link>
        </Card>
        <Card className="repository-discovery__card">
          <Sparkles size={18} aria-hidden="true" />
          <div><h3>Repository assistant</h3><p>Open a repository to ask evidence-grounded questions.</p></div>
          <Link
            aria-label="Open repository assistant"
            to={lastRepository
              ? `${getRepositoryOverviewPath(lastRepository)}/ai-assistant`
              : '/dashboard/repositories'}
          >
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Card>
      </div>
    </div>
  );
}
