import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  GitCompareArrows,
  LoaderCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import Badge from '../components/common/Badge.jsx';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import ComparisonCharts from '../components/comparison/ComparisonCharts.jsx';
import ComparisonDetails from '../components/comparison/ComparisonDetails.jsx';
import ComparisonInsights from '../components/comparison/ComparisonInsights.jsx';
import ComparisonOverview from '../components/comparison/ComparisonOverview.jsx';
import { compareRepositories } from '../services/comparison.js';
import { validateRepository } from '../services/github.js';

const INITIAL_REPOSITORIES = [
  { id: 1, url: '', error: '', status: 'idle' },
  { id: 2, url: '', error: '', status: 'idle' },
];

const EXAMPLE_REPOSITORIES = [
  'https://github.com/facebook/react',
  'https://github.com/microsoft/vscode',
];

function getErrorMessage(error) {
  return error.response?.data?.message ||
    'Could not compare these repositories. Check your connection and try again.';
}

function RepositoryField({ index, onChange, onClear, onRemove, onValidate, repository, canRemove }) {
  const fieldId = `comparison-repository-${repository.id}`;
  return (
    <div className="comparison-url-field">
      <label className="field__label" htmlFor={fieldId}>
        Repository {index + 1}
        {repository.status === 'valid' && (
          <span className="comparison-url-field__state comparison-url-field__state--valid">
            <CheckCircle2 size={12} aria-hidden="true" /> Ready
          </span>
        )}
        {repository.status === 'validating' && (
          <span className="comparison-url-field__state">
            <LoaderCircle size={12} className="comparison-button-spinner" aria-hidden="true" /> Checking
          </span>
        )}
      </label>
      <div className="comparison-url-field__row">
        <input
          aria-describedby={repository.error ? `${fieldId}-error` : undefined}
          aria-invalid={Boolean(repository.error)}
          autoComplete="url"
          className="field__input"
          id={fieldId}
          onBlur={() => onValidate(repository.id)}
          onChange={(event) => onChange(repository.id, event.target.value)}
          placeholder="https://github.com/owner/repository"
          type="url"
          value={repository.url}
        />
        {repository.url && (
          <button
            aria-label={`Clear repository ${index + 1}`}
            className="comparison-clear-button"
            onClick={() => onClear(repository.id)}
            type="button"
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
        {canRemove && (
          <button
            aria-label={`Remove repository ${index + 1}`}
            className="comparison-remove-button"
            onClick={() => onRemove(repository.id)}
            type="button"
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {repository.error && (
        <p className="comparison-field-error" id={`${fieldId}-error`}>
          <AlertCircle size={12} aria-hidden="true" />
          {repository.error}
        </p>
      )}
    </div>
  );
}

function UnavailableSectionNotice({ repositories }) {
  const unavailable = repositories
    .filter((repository) => repository.success)
    .flatMap((repository) => (repository.analysis.unavailableSections || [])
      .map((section) => ({
        fullName: repository.analysis.repository?.fullName ||
          `${repository.owner}/${repository.repo}`,
        section,
      })));
  if (!unavailable.length) return null;

  return (
    <Card className="comparison-warning" role="status">
      <AlertCircle size={17} aria-hidden="true" />
      <div>
        <strong>Some analysis sections were unavailable</strong>
        <ul>
          {unavailable.map(({ fullName, section }, index) => (
            <li key={`${fullName}-${section.section}-${index}`}>
              {fullName}: {section.section} — {section.message}
            </li>
          ))}
        </ul>
        <p>Other successfully returned sections remain available below.</p>
      </div>
    </Card>
  );
}

export default function RepositoryComparison() {
  const [repositories, setRepositories] = useState(INITIAL_REPOSITORIES);
  const [nextId, setNextId] = useState(3);
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState('');
  const [formError, setFormError] = useState('');
  const [requestError, setRequestError] = useState('');
  const [result, setResult] = useState(null);

  function updateRepository(id, url) {
    setRepositories((current) => current.map((repository) =>
      repository.id === id ? { ...repository, url, error: '', status: 'idle' } : repository));
    setResult(null);
    setFormError('');
    setRequestError('');
  }

  async function validateRepositoryField(id) {
    const repository = repositories.find((item) => item.id === id);
    if (!repository?.url.trim()) return;
    setRepositories((current) => current.map((item) =>
      item.id === id ? { ...item, status: 'validating', error: '' } : item));
    try {
      const parsed = await validateRepository(repository.url.trim());
      if (!parsed.valid) {
        setRepositories((current) => current.map((item) =>
          item.id === id
            ? { ...item, status: 'invalid', error: parsed.message || 'Enter a valid public GitHub repository URL.' }
            : item));
        return;
      }
      setRepositories((current) => current.map((item) =>
        item.id === id
          ? {
            ...item,
            status: 'valid',
            error: '',
            owner: parsed.owner,
            repo: parsed.repository,
            normalizedUrl: parsed.normalizedUrl,
          }
          : item));
    } catch (error) {
      setRepositories((current) => current.map((item) =>
        item.id === id
          ? { ...item, status: 'invalid', error: getErrorMessage(error) }
          : item));
    }
  }

  function clearRepository(id) {
    setRepositories((current) => current.map((repository) =>
      repository.id === id
        ? { id: repository.id, url: '', error: '', status: 'idle' }
        : repository));
    setResult(null);
    setFormError('');
  }

  function loadExamples() {
    setRepositories((current) => current.map((repository, index) => (
      index < EXAMPLE_REPOSITORIES.length
        ? { ...repository, url: EXAMPLE_REPOSITORIES[index], error: '', status: 'idle' }
        : repository
    )));
    setResult(null);
    setFormError('');
  }

  function addRepository() {
    if (repositories.length >= 3) return;
    setRepositories((current) => [...current, { id: nextId, url: '', error: '', status: 'idle' }]);
    setNextId((current) => current + 1);
    setResult(null);
    setFormError('');
  }

  function removeRepository(id) {
    if (repositories.length <= 2) return;
    setRepositories((current) => current.filter((repository) => repository.id !== id));
    setResult(null);
    setFormError('');
  }

  async function handleCompare(event) {
    event.preventDefault();
    if (loading) return;
    setFormError('');
    setRequestError('');
    setResult(null);

    const requiredEmptyIndexes = repositories
      .slice(0, 2)
      .map((repository, index) => repository.url.trim() ? -1 : index)
      .filter((index) => index >= 0);
    if (requiredEmptyIndexes.length) {
      setRepositories((current) => current.map((repository, index) => (
        index < 2 && requiredEmptyIndexes.includes(index)
          ? { ...repository, error: 'Enter a GitHub repository URL.', status: 'invalid' }
          : repository
      )));
      setFormError('Add a public GitHub repository URL to both required fields.');
      return;
    }

    const repositoriesToValidate = repositories.filter((repository, index) =>
      index < 2 || Boolean(repository.url.trim()));

    setLoading(true);
    setPhase('Validating repository URLs');
    let validated;
    try {
      validated = await Promise.all(repositoriesToValidate.map(async (repository) => {
        try {
          const parsed = await validateRepository(repository.url.trim());
          if (!parsed.valid) {
            return { ...repository, error: parsed.message || 'Enter a valid public GitHub repository URL.', status: 'invalid' };
          }
          return {
            ...repository,
            owner: parsed.owner,
            repo: parsed.repository,
            normalizedUrl: parsed.normalizedUrl,
            error: '',
            status: 'valid',
          };
        } catch (error) {
          return {
            ...repository,
            error: getErrorMessage(error),
            status: 'invalid',
          };
        }
      }));
      const seen = new Set();
      let hasErrors = false;
      validated = validated.map((repository) => {
        if (repository.error) {
          hasErrors = true;
          return repository;
        }
        const key = `${repository.owner.toLowerCase()}/${repository.repo.toLowerCase()}`;
        if (seen.has(key)) {
          hasErrors = true;
          return { ...repository, error: 'This repository is already in the comparison.' };
        }
        seen.add(key);
        return repository;
      });
      setRepositories((current) => current.map((repository) =>
        validated.find((item) => item.id === repository.id) ||
        repository));
      if (hasErrors) {
        setFormError('Correct the highlighted repository URLs before continuing.');
        return;
      }

      setPhase('Comparing public GitHub repositories');
      const comparison = await compareRepositories(validated.map(({ owner, repo }) => ({ owner, repo })));
      setResult(comparison);
    } catch (error) {
      setRequestError(getErrorMessage(error));
    } finally {
      setLoading(false);
      setPhase('');
    }
  }

  const successfulCount = result?.repositories.filter((repository) => repository.success).length || 0;
  const failedRepositories = result?.repositories.filter((repository) => !repository.success) || [];
  const readyCount = repositories.filter((repository) => repository.status === 'valid').length;
  const requiredReady = repositories.slice(0, 2).every((repository) => repository.status === 'valid');

  return (
    <main className="comparison-page">
      <div className="dashboard-welcome comparison-welcome">
        <div>
          <span className="eyebrow">Repository intelligence</span>
          <h1>Compare repositories</h1>
          <p>Compare two or three public GitHub repositories using the same evidence-based analysis.</p>
        </div>
        <Badge tone="cyan"><GitCompareArrows size={13} aria-hidden="true" /> 2–3 public repositories</Badge>
      </div>

      <motion.div initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
        <Card className="comparison-selector">
          <div className="comparison-selector__heading">
            <div>
              <h2>Select repositories</h2>
              <p>Paste a public GitHub repository URL. URLs are validated before comparison.</p>
            </div>
            <span className="comparison-selector__count">
              {readyCount} ready · {repositories.length} of 3 fields
            </span>
          </div>
          <div className="comparison-example-row">
            <span>Need a quick start?</span>
            <button onClick={loadExamples} type="button">Try React + VS Code</button>
          </div>
          <form onSubmit={handleCompare}>
            <div className="comparison-url-grid">
              {repositories.map((repository, index) => (
                <RepositoryField
                  canRemove={index >= 2 && repositories.length > 2}
                  index={index}
                  key={repository.id}
                  onChange={updateRepository}
                  onClear={clearRepository}
                  onRemove={removeRepository}
                  onValidate={validateRepositoryField}
                  repository={repository}
                />
              ))}
            </div>
            <div className="comparison-selector__footer">
              <div>
                {repositories.length < 3 && (
                  <Button
                    disabled={loading}
                    onClick={addRepository}
                    size="small"
                    type="button"
                    variant="secondary"
                  >
                    <Plus size={15} aria-hidden="true" /> Add repository
                  </Button>
                )}
                <span>{requiredReady ? 'Required repositories ready.' : 'Enter and validate two repositories to continue.'}</span>
              </div>
              <Button disabled={loading || !repositories.slice(0, 2).every((repository) => repository.url.trim())} type="submit">
                {loading
                  ? <><LoaderCircle className="comparison-button-spinner" size={16} aria-hidden="true" />{phase || 'Working…'}</>
                  : <><GitCompareArrows size={16} aria-hidden="true" /> Compare repositories</>}
              </Button>
            </div>
          </form>
          {formError && <p className="comparison-form-error" role="alert">{formError}</p>}
          {requestError && <p className="comparison-form-error" role="alert">{requestError}</p>}
        </Card>
      </motion.div>

      <Card className="comparison-coverage">
        <div className="comparison-coverage__heading">
          <h2>What will be compared</h2>
          <p>Repositories are compared on the same bounded evidence, not by a fabricated quality ranking.</p>
        </div>
        <div className="comparison-coverage__items">
          <span>Languages</span>
          <span>Recent activity</span>
          <span>Contributor sample</span>
          <span>Technology evidence</span>
          <span>Repository structure</span>
        </div>
      </Card>

      {loading && (
        <div className="comparison-loading" role="status">
          <LoaderCircle className="comparison-button-spinner" size={18} aria-hidden="true" />
          <span>{phase}… Larger or rate-limited repositories may take longer.</span>
        </div>
      )}

      {result && (
        <motion.div
          className="comparison-results"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
        >
          <div className="comparison-results__summary">
            <div>
              <span className="eyebrow">Comparison results</span>
              <h2>{successfulCount} of {result.repositories.length} repositories analyzed</h2>
            </div>
            {failedRepositories.length > 0 && (
              <Badge tone="purple">{failedRepositories.length} unavailable</Badge>
            )}
          </div>
          {failedRepositories.length > 0 && (
            <Card className="comparison-warning" role="status">
              <AlertCircle size={17} aria-hidden="true" />
              <div>
                <strong>Some repositories could not be analyzed</strong>
                <ul>
                  {failedRepositories.map((repository) => (
                    <li key={`${repository.owner}/${repository.repo}`}>
                      {repository.owner}/{repository.repo}: {repository.error.message}
                      {Number.isInteger(repository.error.retryAfterSeconds) &&
                        ` Retry in about ${repository.error.retryAfterSeconds} seconds.`}
                    </li>
                  ))}
                </ul>
                <p>Successful repositories and their returned data remain available below.</p>
              </div>
            </Card>
          )}
          <UnavailableSectionNotice repositories={result.repositories} />
          {successfulCount > 0
            ? (
                <>
                  <ComparisonInsights insights={result.insights} />
                  <ComparisonOverview repositories={result.repositories} />
                  <ComparisonCharts repositories={result.repositories} />
                  <ComparisonDetails repositories={result.repositories} insights={result.insights} />
                </>
              )
            : (
                <Card className="comparison-no-data" role="status">
                  <AlertCircle size={20} aria-hidden="true" />
                  <div>
                    <h2>No repository analysis was returned</h2>
                    <p>Review the repository links and any GitHub rate-limit message above, then try again.</p>
                  </div>
                </Card>
              )}
        </motion.div>
      )}
    </main>
  );
}
