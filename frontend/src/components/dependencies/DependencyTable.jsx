import { useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import Button from '../common/Button.jsx';
import {
  DEPENDENCY_TABLE_PAGE_SIZE,
  filterDependencyPackages,
  getDependencyStatusLabel,
  getDependencyTypeLabel,
} from '../../utils/dependencyData.js';

export default function DependencyTable({ packages, onSelect }) {
  const [search, setSearch] = useState('');
  const [dependencyType, setDependencyType] = useState('');
  const [relationship, setRelationship] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => filterDependencyPackages(packages, {
    search,
    dependencyType,
    relationship,
    status,
    sort,
  }), [dependencyType, packages, relationship, search, sort, status]);
  const pageCount = Math.ceil(filtered.length / DEPENDENCY_TABLE_PAGE_SIZE);
  const visible = filtered.slice(
    page * DEPENDENCY_TABLE_PAGE_SIZE,
    (page + 1) * DEPENDENCY_TABLE_PAGE_SIZE,
  );

  function updateFilter(setter, value) {
    setter(value);
    setPage(0);
  }

  return (
    <div className="dependency-table">
      <div className="dependency-table__toolbar">
        <label className="dependency-table__search">
          <Search size={15} aria-hidden="true" />
          <input
            aria-label="Search dependency table"
            onChange={(event) => updateFilter(setSearch, event.target.value)}
            placeholder="Search packages"
            type="search"
            value={search}
          />
        </label>
        <select
          aria-label="Filter dependency type"
          onChange={(event) => updateFilter(setDependencyType, event.target.value)}
          value={dependencyType}
        >
          <option value="">All types</option>
          <option value="production">Production</option>
          <option value="development">Development</option>
          <option value="mixed">Production + development</option>
          <option value="peer">Peer</option>
        </select>
        <select
          aria-label="Filter relationship"
          onChange={(event) => updateFilter(setRelationship, event.target.value)}
          value={relationship}
        >
          <option value="">All relationships</option>
          <option value="direct">Direct</option>
          <option value="transitive">Transitive</option>
        </select>
        <select
          aria-label="Filter version status"
          onChange={(event) => updateFilter(setStatus, event.target.value)}
          value={status}
        >
          <option value="">All statuses</option>
          <option value="up-to-date">Up to date</option>
          <option value="update-available">Update available</option>
          <option value="major-update">Major update</option>
          <option value="unknown">Unknown</option>
        </select>
        <select
          aria-label="Sort dependencies"
          onChange={(event) => updateFilter(setSort, event.target.value)}
          value={sort}
        >
          <option value="name">Sort by package name</option>
          <option value="version">Sort by installed version</option>
        </select>
      </div>

      {visible.length
        ? (
            <div className="dependency-table__scroll">
              <table>
                <thead>
                  <tr>
                    <th>Package</th>
                    <th>Installed</th>
                    <th>Requested</th>
                    <th>Latest verified</th>
                    <th>Type</th>
                    <th>Relationship</th>
                    <th>Status</th>
                    <th><span className="sr-only">Details</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.name}</strong></td>
                      <td>{item.installedVersion || 'Unknown'}</td>
                      <td>{item.requestedRange || 'Unknown'}</td>
                      <td>{item.latestVersion || 'Unknown'}</td>
                      <td>{getDependencyTypeLabel(item.dependencyType)}</td>
                      <td>{item.relationship === 'direct' ? 'Direct' : 'Transitive'}</td>
                      <td>
                        <span className={`dependency-table__status dependency-table__status--${item.versionStatus}`}>
                          {getDependencyStatusLabel(item.versionStatus)}
                        </span>
                      </td>
                      <td>
                        <button
                          aria-label={`View ${item.name} details`}
                          onClick={() => onSelect(item.id)}
                          type="button"
                        >
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        : (
            <div className="dependency-table__empty">
              No dependencies match the current search and filters.
            </div>
          )}

      {pageCount > 1 && (
        <div className="dependency-table__pagination">
          <Button
            disabled={page === 0}
            onClick={() => setPage((value) => Math.max(0, value - 1))}
            size="small"
            variant="secondary"
          >
            Previous
          </Button>
          <span>Page {page + 1} of {pageCount}</span>
          <Button
            disabled={page >= pageCount - 1}
            onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
            size="small"
            variant="secondary"
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
