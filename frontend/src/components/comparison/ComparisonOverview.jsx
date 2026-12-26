import { ArrowUpRight, CircleAlert } from 'lucide-react';
import Card from '../common/Card.jsx';
import { formatRepositorySize } from '../../utils/visualizationData.js';
import { getComparisonRepositoryName } from '../../utils/comparisonData.js';

function formatNumber(value) {
  return Number.isFinite(value) ? new Intl.NumberFormat().format(value) : 'Unavailable';
}

function formatDate(value) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(timestamp))
    : 'Unavailable';
}

function getLicenseName(license) {
  return typeof license?.name === 'string' ? license.name : 'Unavailable';
}

const METADATA_ROWS = [
  { label: 'Primary language', value: (repository) => repository.primaryLanguage || 'Unavailable' },
  { label: 'Stars', value: (repository) => formatNumber(repository.stars) },
  { label: 'Forks', value: (repository) => formatNumber(repository.forks) },
  { label: 'Watchers', value: (repository) => formatNumber(repository.watchers) },
  { label: 'Open issues', value: (repository) => formatNumber(repository.openIssues) },
  {
    label: 'Repository size',
    value: (repository) => formatRepositorySize(repository.size) || 'Unavailable',
  },
  { label: 'License metadata', value: (repository) => getLicenseName(repository.license) },
  { label: 'Default branch', value: (repository) => repository.defaultBranch || 'Unavailable' },
  { label: 'Created', value: (repository) => formatDate(repository.createdAt) },
  { label: 'Last pushed', value: (repository) => formatDate(repository.pushedAt) },
];

export default function ComparisonOverview({ repositories }) {
  return (
    <section className="comparison-section" aria-label="Repository metadata comparison">
      <div className="comparison-section__heading">
        <div>
          <span className="eyebrow">Public GitHub metadata</span>
          <h2>Repository overview</h2>
        </div>
        <p>Values are reported by GitHub; unavailable values are not estimated.</p>
      </div>
      <Card className="comparison-table-card">
        <div className="comparison-table-scroll" role="region" aria-label="Repository metadata comparison table" tabIndex="0">
          <table className="comparison-table">
            <thead>
              <tr>
                <th scope="col">Metric</th>
                {repositories.map((repository, index) => (
                  <th scope="col" key={`${repository.owner}/${repository.repo}-${index}`}>
                    {repository.success
                      ? (
                          <a
                            className="comparison-repository-link"
                            href={repository.analysis.repository.htmlUrl}
                            rel="noreferrer"
                            target="_blank"
                          >
                            {getComparisonRepositoryName(repository)}
                            <ArrowUpRight size={13} aria-hidden="true" />
                          </a>
                        )
                      : `${repository.owner}/${repository.repo}`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {METADATA_ROWS.map(({ label, value }) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {repositories.map((repository, index) => (
                    <td key={`${repository.owner}/${repository.repo}-${index}`}>
                      {repository.success
                        ? value(repository.analysis.repository || {})
                        : <span className="comparison-unavailable">Unavailable</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {repositories.some((repository) => !repository.success) && (
          <p className="comparison-inline-notice" role="status">
            <CircleAlert size={15} aria-hidden="true" />
            Failed repositories remain visible so the successful results are not hidden.
          </p>
        )}
      </Card>
    </section>
  );
}
