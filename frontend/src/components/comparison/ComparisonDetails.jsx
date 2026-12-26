import { Boxes, FolderTree } from 'lucide-react';
import Card from '../common/Card.jsx';
import {
  getComparisonRepositoryName,
  getComparisonRepositoryStack,
} from '../../utils/comparisonData.js';

function repositorySectionStatus(repository, section) {
  return repository.analysis?.unavailableSections?.find((item) => item.section === section);
}

function entryName(item) {
  return typeof item === 'string' ? item : item?.name;
}

function getRootStructurePairings(repositories) {
  const available = repositories
    .filter((repository) => repository.success)
    .map((repository) => ({
      name: getComparisonRepositoryName(repository),
      directories: new Set(
        (repository.analysis?.structure?.rootDirectories || [])
          .map(entryName)
          .filter(Boolean),
      ),
      files: new Set(
        (repository.analysis?.structure?.rootFiles || [])
          .map(entryName)
          .filter(Boolean),
      ),
    }));

  const pairings = [];
  for (let firstIndex = 0; firstIndex < available.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < available.length; secondIndex += 1) {
      const first = available[firstIndex];
      const second = available[secondIndex];
      pairings.push({
        names: [first.name, second.name],
        sharedDirectories: [...first.directories]
          .filter((name) => second.directories.has(name))
          .sort((left, right) => left.localeCompare(right)),
        uniqueDirectories: [
          [...first.directories].filter((name) => !second.directories.has(name)),
          [...second.directories].filter((name) => !first.directories.has(name)),
        ],
        sharedFiles: [...first.files]
          .filter((name) => second.files.has(name))
          .sort((left, right) => left.localeCompare(right)),
        uniqueFiles: [
          [...first.files].filter((name) => !second.files.has(name)),
          [...second.files].filter((name) => !first.files.has(name)),
        ],
      });
    }
  }
  return pairings;
}

function DirectoryList({ items, label }) {
  if (!items?.length) {
    return <p className="comparison-detail-empty">No root-level {label} were returned.</p>;
  }
  const visible = items.slice(0, 20);
  return (
    <>
      <ul className="comparison-token-list">
        {visible.map((item) => {
          const name = typeof item === 'string' ? item : item.name;
          return <li key={name}>{name}{label === 'directories' ? '/' : ''}</li>;
        })}
      </ul>
      {items.length > visible.length && (
        <small className="comparison-detail-caption">
          {items.length - visible.length} more root-level {label} omitted from this view.
        </small>
      )}
    </>
  );
}

function TechnologyEvidence({ technology }) {
  return (
    <li className="comparison-technology-item" key={technology.name}>
      <span className="comparison-technology-item__name">
        <strong>{technology.name}</strong>
        <small>{technology.category}</small>
      </span>
      <ul>
        {technology.evidence.map((evidence, index) => (
          <li key={`${evidence.source}-${index}`}>
            {evidence.source}: {Array.isArray(evidence.value)
              ? evidence.value.join(', ')
              : evidence.value}
          </li>
        ))}
      </ul>
    </li>
  );
}

function LanguageComparison({ repositories, insights }) {
  const availableCount = repositories.filter((repository) =>
    repository.success && Array.isArray(repository.analysis.languages?.distribution)).length;
  const uniqueByRepository = insights.languages?.uniqueByRepository || [];

  return (
    <section className="comparison-section" aria-label="Language overlap and unique languages">
      <div className="comparison-section__heading">
        <div>
          <span className="eyebrow">GitHub language byte data</span>
          <h2>Shared and repository-specific languages</h2>
        </div>
        <p>Shared or unique labels only use repositories with returned language data.</p>
      </div>
      <p className="comparison-shared-line">
        Shared among available language data:{' '}
        {insights.languages?.commonAcrossAvailable?.length
          ? insights.languages.commonAcrossAvailable.join(', ')
          : availableCount < 2
            ? 'Not enough repositories returned language data.'
            : 'No shared language names identified.'}
      </p>
      <div className="comparison-detail-grid">
        {uniqueByRepository.map((item) => (
          <Card className="comparison-detail-card" key={`${item.owner}/${item.repo}-languages`}>
            <h3>{item.fullName}</h3>
            {item.values.length
              ? (
                  <>
                    <p className="comparison-detail-caption">Unique among available language results:</p>
                    <DirectoryList items={item.values} label="unique languages" />
                  </>
                )
              : <p className="comparison-detail-empty">No unique language names among the available results.</p>}
          </Card>
        ))}
      </div>
    </section>
  );
}

function ContributorComparison({ repositories, insights }) {
  const availableRepositories = repositories.filter((repository) =>
    repository.success && Array.isArray(repository.analysis.contributors?.contributionDistribution));
  const uniqueByRepository = insights.contributors?.uniqueByRepository || [];

  return (
    <section className="comparison-section" aria-label="Contributor sample overlap">
      <div className="comparison-section__heading">
        <div>
          <span className="eyebrow">Returned contributor entries</span>
          <h2>Contributor sample overlap</h2>
        </div>
        <p>Names and uniqueness reflect returned lists only; GitHub may cap each list at 300 entries.</p>
      </div>
      <p className="comparison-shared-line">
        Shared in multiple returned lists:{' '}
        {insights.contributors?.commonAcrossAvailable?.length
          ? insights.contributors.commonAcrossAvailable.join(', ')
          : availableRepositories.length < 2
            ? 'Not enough repositories returned contributor data.'
            : 'No overlapping usernames identified in the returned samples.'}
      </p>
      <div className="comparison-detail-grid">
        {availableRepositories.map((repository) => {
          const fullName = getComparisonRepositoryName(repository);
          const unique = uniqueByRepository.find((item) =>
            item.owner === repository.owner && item.repo === repository.repo);
          const usernames = unique?.values || [];
          const visible = usernames.slice(0, 20);
          return (
            <Card className="comparison-detail-card" key={`${repository.owner}/${repository.repo}-contributors`}>
              <h3>{fullName}</h3>
              <p className="comparison-detail-caption">
                {repository.analysis.contributors.totalContributorsReturned} contributor entries returned.
              </p>
              {visible.length
                ? (
                    <>
                      <p className="comparison-detail-caption">
                        Unique among the available returned samples:
                      </p>
                      <ul className="comparison-token-list">
                        {visible.map((username) => <li key={username}>{username}</li>)}
                      </ul>
                      {usernames.length > visible.length && (
                        <small className="comparison-detail-caption">
                          {usernames.length - visible.length} more sample-only username(s) not shown.
                        </small>
                      )}
                    </>
                  )
                : <p className="comparison-detail-empty">No repository-specific usernames in the available samples.</p>}
            </Card>
          );
        })}
      </div>
    </section>
  );
}

export default function ComparisonDetails({ repositories, insights }) {
  const availableTechnologyRepositories = repositories.filter((repository) =>
    repository.success &&
    repository.analysis?.availability?.technologyStack !== 'unavailable');
  const commonTechnologyNames = insights.technologies?.commonAcrossAvailable || [];

  return (
    <>
      <LanguageComparison repositories={repositories} insights={insights} />
      <section className="comparison-section" aria-label="Technology stack by repository">
        <div className="comparison-section__heading">
          <div>
            <span className="eyebrow">Root-level configuration evidence</span>
            <h2>Technology stack by repository</h2>
          </div>
          <p>Language distribution is shown separately above. This list shows detected technologies and may not include every dependency.</p>
        </div>
        {availableTechnologyRepositories.length === 0
          ? <p className="comparison-detail-empty">Technology evidence was unavailable for all repositories.</p>
          : (
              <>
                <p className="comparison-shared-line">
                  Shared among available evidence: {commonTechnologyNames.length
                    ? commonTechnologyNames.join(', ')
                    : 'none identified'}
                </p>
                <div className="comparison-detail-grid">
                  {repositories.map((repository, index) => {
                    if (!repository.success) {
                      return (
                        <Card className="comparison-detail-card" key={`${repository.owner}/${repository.repo}-${index}`}>
                          <h3>{getComparisonRepositoryName(repository)}</h3>
                          <p className="comparison-detail-empty">Analysis unavailable.</p>
                        </Card>
                      );
                    }
                    const technologies = getComparisonRepositoryStack(repository);
                    const unavailable = repository.analysis.availability?.technologyStack === 'unavailable';
                    const partial = repository.analysis.availability?.technologyStack === 'partial';
                    return (
                      <Card className="comparison-detail-card" key={`${repository.owner}/${repository.repo}-${index}`}>
                        <h3><Boxes size={16} aria-hidden="true" />{getComparisonRepositoryName(repository)}</h3>
                        {unavailable
                          ? <p className="comparison-detail-empty">Technology evidence was unavailable.</p>
                          : technologies.length
                            ? <ul className="comparison-technology-list">{technologies.map((technology) => <TechnologyEvidence key={technology.name} technology={technology} />)}</ul>
                            : <p className="comparison-detail-empty">No supported technologies were detected from available evidence.</p>}
                        {partial && (
                          <p className="comparison-detail-caption">Some evidence sources could not be loaded.</p>
                        )}
                        {insights.technologies?.uniqueByRepository
                          ?.find((item) => item.owner === repository.owner && item.repo === repository.repo)
                          ?.values?.length > 0 && (
                            <p className="comparison-unique-line">
                              Unique among available results: {insights.technologies.uniqueByRepository
                                .find((item) => item.owner === repository.owner && item.repo === repository.repo)
                                .values.join(', ')}
                            </p>
                          )}
                      </Card>
                    );
                  })}
                </div>
              </>
            )}
      </section>

      <ContributorComparison repositories={repositories} insights={insights} />

      <section className="comparison-section" aria-label="Root-level repository structure comparison">
        <div className="comparison-section__heading">
          <div>
            <span className="eyebrow">Root contents only</span>
            <h2>Repository structure</h2>
          </div>
          <p>This compares GitHub root entries only; it does not inspect nested folders.</p>
        </div>
        <div className="comparison-detail-grid">
          {repositories.map((repository, index) => {
            const structure = repository.success ? repository.analysis.structure : null;
            const unavailable = repository.success && repositorySectionStatus(repository, 'contents');
            return (
              <Card className="comparison-detail-card" key={`${repository.owner}/${repository.repo}-structure-${index}`}>
                <h3><FolderTree size={16} aria-hidden="true" />{getComparisonRepositoryName(repository)}</h3>
                {!repository.success || unavailable || !structure
                  ? <p className="comparison-detail-empty">Root contents are unavailable.</p>
                  : (
                      <>
                        <div className="comparison-structure-block">
                          <strong>Directories ({structure.rootDirectoryCount})</strong>
                          <DirectoryList items={structure.rootDirectories} label="directories" />
                        </div>
                        <div className="comparison-structure-block">
                          <strong>Files ({structure.rootFileCount})</strong>
                          <DirectoryList items={structure.rootFiles} label="files" />
                        </div>
                        <p className="comparison-detail-caption">
                          {structure.scope || 'Root-level GitHub contents only.'}
                        </p>
                      </>
                    )}
              </Card>
            );
          })}
        </div>
        {insights.rootDirectorySimilarities?.some((item) => item.sharedRootDirectories.length > 0) && (
          <p className="comparison-shared-line">
            Shared root directories between selected pairs:{' '}
            {insights.rootDirectorySimilarities
              .filter((item) => item.sharedRootDirectories.length > 0)
              .map((item) => `${item.repositories.join(' + ')}: ${item.sharedRootDirectories.join(', ')}`)
              .join(' · ')}
          </p>
        )}
        {getRootStructurePairings(repositories).map((pairing) => (
          <Card
            className="comparison-detail-card comparison-structure-pair"
            key={pairing.names.join('+')}
          >
            <h3>{pairing.names.join(' + ')}</h3>
            <p>
              <strong>Shared directories:</strong>{' '}
              {pairing.sharedDirectories.length ? pairing.sharedDirectories.map((name) => `${name}/`).join(', ') : 'none'}
            </p>
            <p>
              <strong>Shared files:</strong>{' '}
              {pairing.sharedFiles.length ? pairing.sharedFiles.join(', ') : 'none'}
            </p>
            <p>
              <strong>Unique directories:</strong>{' '}
              {pairing.uniqueDirectories[0].length
                ? `${pairing.names[0]}: ${pairing.uniqueDirectories[0].map((name) => `${name}/`).join(', ')}`
                : `${pairing.names[0]}: none`}
              {' · '}
              {pairing.uniqueDirectories[1].length
                ? `${pairing.names[1]}: ${pairing.uniqueDirectories[1].map((name) => `${name}/`).join(', ')}`
                : `${pairing.names[1]}: none`}
            </p>
            <p>
              <strong>Unique files:</strong>{' '}
              {pairing.uniqueFiles[0].length
                ? `${pairing.names[0]}: ${pairing.uniqueFiles[0].join(', ')}`
                : `${pairing.names[0]}: none`}
              {' · '}
              {pairing.uniqueFiles[1].length
                ? `${pairing.names[1]}: ${pairing.uniqueFiles[1].join(', ')}`
                : `${pairing.names[1]}: none`}
            </p>
          </Card>
        ))}
      </section>
    </>
  );
}
