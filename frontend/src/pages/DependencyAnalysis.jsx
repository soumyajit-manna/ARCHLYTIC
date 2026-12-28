import { useEffect, useMemo, useState } from 'react';
import {
  CircleAlert,
  GitFork,
  PackageSearch,
} from 'lucide-react';
import { useParams } from 'react-router-dom';
import Card from '../components/common/Card.jsx';
import Loader from '../components/common/Loader.jsx';
import DependencyCharts from '../components/dependencies/DependencyCharts.jsx';
import DependencyDetails from '../components/dependencies/DependencyDetails.jsx';
import DependencyGraph from '../components/dependencies/DependencyGraph.jsx';
import DependencySummary from '../components/dependencies/DependencySummary.jsx';
import DependencyTable from '../components/dependencies/DependencyTable.jsx';
import {
  getCachedRepositoryDependencies,
  getRepositoryDependencies,
} from '../services/dependencies.js';

function getErrorMessage(error) {
  return error.response?.data?.message ||
    error.message ||
    'Could not load dependency analysis. Check your connection and try again.';
}

function DependencySkeleton() {
  return (
    <div className="dependency-loading" aria-hidden="true">
      <div className="dependency-loading__cards">
        {Array.from({ length: 5 }, (_, index) => <span key={index} />)}
      </div>
      <div className="dependency-loading__graph" />
      <div className="dependency-loading__table" />
    </div>
  );
}

export default function DependencyAnalysis() {
  const { owner, repo } = useParams();
  const cachedDependencies = getCachedRepositoryDependencies(owner, repo);
  const [data, setData] = useState(cachedDependencies);
  const [loading, setLoading] = useState(!cachedDependencies);
  const [error, setError] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState(null);
  const [selectedApplication, setSelectedApplication] = useState('all');

  useEffect(() => {
    const cached = getCachedRepositoryDependencies(owner, repo);
    if (cached) {
      setData(cached);
      setLoading(false);
      setError('');
      setSelectedPackageId(null);
      setSelectedApplication('all');
      return undefined;
    }

    let active = true;
    setLoading(true);
    setError('');
    setData(null);
    setSelectedPackageId(null);
    setSelectedApplication('all');
    getRepositoryDependencies(owner, repo)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((requestError) => {
        if (active) {
          setError(getErrorMessage(requestError));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [owner, repo]);

  const applications = data?.applications || [];
  const activeApplication = selectedApplication === 'all'
    ? null
    : applications.find((item) =>
        (item.applicationPath || 'root') === selectedApplication);
  const packages = activeApplication?.packages || data?.packages || [];
  const activeSummary = activeApplication?.summary || data?.summary;
  const activeGraphData = activeApplication
    ? {
        ...activeApplication,
        repository: data?.repository,
      }
    : data;
  const selectedPackage = useMemo(
    () => packages.find((item) => item.id === selectedPackageId) || null,
    [packages, selectedPackageId],
  );

  return (
    <div className="dependency-analysis-page">
      <header className="dependency-analysis-heading">
        <div className="dependency-analysis-heading__icon">
          <PackageSearch size={21} aria-hidden="true" />
        </div>
        <div>
          <span className="eyebrow">Repository intelligence</span>
          <h1>Dependency analysis</h1>
          <p>
            Explore actual manifest and lockfile relationships for{' '}
            <strong>{data?.repository?.fullName || `${owner}/${repo}`}</strong>.
          </p>
        </div>
      </header>

      {loading && (
        <div className="dependency-analysis-loading" role="status">
          <Loader label="Loading dependency analysis" />
          <span>Reading repository manifests and lockfiles…</span>
          <DependencySkeleton />
        </div>
      )}

      {!loading && error && (
        <Card className="dependency-analysis-error" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p>{error}</p>
        </Card>
      )}

      {!loading && !error && data && (
        <>
          {data.status === 'partial' && (
            <Card className="dependency-analysis-notice" role="status">
              <CircleAlert size={16} aria-hidden="true" />
              <div>
                <strong>Dependency information is partial</strong>
                <p>
                  Some versions or relationships could not be verified from the
                  available repository files.
                </p>
              </div>
            </Card>
          )}

          {data.warnings?.length > 0 && (
            <details className="dependency-analysis-warnings">
              <summary>Verification notes ({data.warnings.length})</summary>
              <ul>
                {data.warnings.map((warning, index) => (
                  <li key={`${warning.code}-${index}`}>
                    {warning.message}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {applications.length > 0 && (
            <div className="dependency-application-tabs" aria-label="Dependency application selector">
              <button
                className={selectedApplication === 'all' ? 'is-active' : ''}
                onClick={() => {
                  setSelectedApplication('all');
                  setSelectedPackageId(null);
                }}
                type="button"
              >
                All applications
              </button>
              {applications.map((application) => {
                const applicationKey = application.applicationPath || 'root';
                return (
                  <button
                    className={selectedApplication === applicationKey ? 'is-active' : ''}
                    key={applicationKey}
                    onClick={() => {
                      setSelectedApplication(applicationKey);
                      setSelectedPackageId(null);
                    }}
                    type="button"
                  >
                    {application.label}
                  </button>
                );
              })}
            </div>
          )}

          {packages.length === 0
            ? (
                <Card className="dependency-analysis-empty">
                  <PackageSearch size={23} aria-hidden="true" />
                  <h2>No dependency information available</h2>
                  <p>
                    This repository did not return a supported manifest or
                    lockfile with verifiable dependency data.
                  </p>
                </Card>
              )
            : (
                <>
                  <DependencySummary summary={activeSummary} />

                  <section className="dependency-analysis-section" aria-labelledby="dependency-graph-title">
                    <div className="dependency-analysis-section__heading">
                      <div>
                        <span className="eyebrow">Relationship explorer</span>
                        <h2 id="dependency-graph-title">Dependency graph</h2>
                      </div>
                      <p>
                        Actual package relationships from repository manifest and
                        lockfile data.
                      </p>
                    </div>
                    <Card className="dependency-analysis-section__card">
                      <DependencyGraph
                        data={activeGraphData}
                        onSelect={setSelectedPackageId}
                        selectedPackageId={selectedPackageId}
                      />
                    </Card>
                  </section>

                  <DependencyCharts packages={packages} />

                  <section className="dependency-analysis-section" aria-labelledby="dependency-table-title">
                    <div className="dependency-analysis-section__heading">
                      <div>
                        <span className="eyebrow">Package explorer</span>
                        <h2 id="dependency-table-title">Dependency table</h2>
                      </div>
                      <p>
                        Search, filter, sort, and inspect resolved package data.
                      </p>
                    </div>
                    <Card className="dependency-analysis-section__card">
                      <DependencyTable
                        onSelect={setSelectedPackageId}
                        packages={packages}
                      />
                    </Card>
                  </section>

                  {data.registryVerification && (
                    <p className="dependency-analysis-registry-note">
                      <GitFork size={13} aria-hidden="true" />
                      Latest-version verification checked{' '}
                      {data.registryVerification.checkedPackages} of{' '}
                      {data.registryVerification.totalUniquePackages} unique packages.
                    </p>
                  )}
                </>
              )}

          {selectedPackage && (
            <DependencyDetails
              item={selectedPackage}
              onClose={() => setSelectedPackageId(null)}
              packages={packages}
              relationships={data.relationships || []}
            />
          )}
        </>
      )}
    </div>
  );
}
