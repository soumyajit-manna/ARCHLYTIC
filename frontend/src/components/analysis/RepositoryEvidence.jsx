import { Fragment } from 'react';
import { getRepositoryEvidenceUrl } from '../../utils/repositoryEvidence.js';

export default function RepositoryEvidence({
  linkFiles = true,
  prefix,
  structure,
  values,
}) {
  const evidenceValues = (Array.isArray(values) ? values : [])
    .filter((value) => typeof value === 'string' || typeof value === 'number')
    .map(String);

  if (evidenceValues.length === 0) {
    return null;
  }

  return (
    <span className="repository-evidence">
      {prefix && <span>{prefix}: </span>}
      {evidenceValues.map((value, index) => {
        const url = linkFiles ? getRepositoryEvidenceUrl(value, structure) : null;
        return (
          <Fragment key={`${value}-${index}`}>
            {index > 0 && ' · '}
            {url
              ? <a href={url} rel="noopener noreferrer" target="_blank">{value}</a>
              : value}
          </Fragment>
        );
      })}
    </span>
  );
}
