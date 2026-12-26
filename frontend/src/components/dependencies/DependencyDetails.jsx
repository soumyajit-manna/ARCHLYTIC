import { Box, CircleAlert, GitFork, Package, X } from 'lucide-react';
import {
  getDependencyStatusLabel,
  getDependencyTypeLabel,
} from '../../utils/dependencyData.js';

function valueOrUnavailable(value) {
  return value || 'Unavailable';
}

export default function DependencyDetails({
  item,
  relationships,
  packages,
  onClose,
}) {
  if (!item) return null;
  const packageMap = new Map(packages.map((packageItem) => [
    packageItem.id,
    packageItem,
  ]));
  const usedBy = relationships
    .filter((relationship) => relationship.target === item.id)
    .map((relationship) => packageMap.get(relationship.source))
    .filter(Boolean);
  const dependsOn = relationships
    .filter((relationship) => relationship.source === item.id)
    .map((relationship) => packageMap.get(relationship.target))
    .filter(Boolean);

  return (
    <aside className="dependency-details" aria-label={`${item.name} details`}>
      <header>
        <span className="dependency-details__icon"><Package size={18} aria-hidden="true" /></span>
        <div>
          <span>Package details</span>
          <h2>{item.name}</h2>
        </div>
        <button aria-label="Close package details" onClick={onClose} type="button">
          <X size={16} aria-hidden="true" />
        </button>
      </header>

      <dl className="dependency-details__facts">
        <div><dt>Installed version</dt><dd>{valueOrUnavailable(item.installedVersion)}</dd></div>
        <div><dt>Requested range</dt><dd>{valueOrUnavailable(item.requestedRange)}</dd></div>
        <div><dt>Latest verified</dt><dd>{valueOrUnavailable(item.latestVersion)}</dd></div>
        <div><dt>Dependency type</dt><dd>{getDependencyTypeLabel(item.dependencyType)}</dd></div>
        <div><dt>Relationship</dt><dd>{item.relationship === 'direct' ? 'Direct' : 'Transitive'}</dd></div>
        <div><dt>Version status</dt><dd>{getDependencyStatusLabel(item.versionStatus)}</dd></div>
        <div><dt>License</dt><dd>{valueOrUnavailable(item.license)}</dd></div>
      </dl>

      {!item.latestVersionVerified && (
        <p className="dependency-details__notice">
          <CircleAlert size={14} aria-hidden="true" />
          Latest version could not be verified.
        </p>
      )}

      <section>
        <h3><GitFork size={14} aria-hidden="true" /> Depends on</h3>
        {dependsOn.length
          ? <ul>{dependsOn.map((packageItem) =>
              <li key={packageItem.id}><span>{packageItem.name}</span><small>{packageItem.installedVersion || 'Version unknown'}</small></li>)}</ul>
          : <p>No verified package dependencies were returned.</p>}
      </section>

      <section>
        <h3><Box size={14} aria-hidden="true" /> Used by</h3>
        {usedBy.length
          ? <ul>{usedBy.map((packageItem) =>
              <li key={packageItem.id}><span>{packageItem.name}</span><small>{packageItem.installedVersion || 'Version unknown'}</small></li>)}</ul>
          : <p>No verified dependent packages were returned.</p>}
      </section>
    </aside>
  );
}
