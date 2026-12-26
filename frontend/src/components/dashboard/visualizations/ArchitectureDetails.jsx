import { ArrowUpRight, CircleHelp, FileCode2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import Card from '../../common/Card.jsx';

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return 'Unavailable';
  }
  if (bytes < 1024) {
    return `${new Intl.NumberFormat().format(bytes)} bytes`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function getFileTechnologies(entry, technologies) {
  if (!entry) {
    return [];
  }

  return technologies.filter((technology) =>
    technology.evidence?.some((evidence) => {
      if (evidence.source === 'GitHub language metadata') {
        return false;
      }
      const values = Array.isArray(evidence.value) ? evidence.value : [evidence.value];
      return values.some((value) =>
        value === entry.path || (!String(value).includes('/') && value === entry.name));
    }));
}

export default function ArchitectureDetails({
  node,
  technologies = [],
  owner,
  repositoryName,
}) {
  if (!node) {
    return (
      <Card className="architecture-details architecture-details--empty">
        <CircleHelp size={18} aria-hidden="true" />
        <p>Select a node to inspect its repository evidence.</p>
      </Card>
    );
  }

  const data = node.data;
  const entry = data.entry;
  const relatedTechnologies = getFileTechnologies(entry, technologies);

  return (
    <Card className="architecture-details">
      <div className="architecture-details__heading">
        <span><FileCode2 size={16} aria-hidden="true" /></span>
        <div>
          <small>{data.nodeType}</small>
          <h3>{data.label}</h3>
        </div>
      </div>
      <dl>
        <div>
          <dt>Repository path</dt>
          <dd>{data.path || 'Repository root'}</dd>
        </div>
        {entry?.size !== undefined && (
          <div>
            <dt>File size</dt>
            <dd>{formatBytes(entry.size)}</dd>
          </div>
        )}
        {entry?.sha && (
          <div>
            <dt>Git object</dt>
            <dd><code>{entry.sha.slice(0, 12)}</code></dd>
          </div>
        )}
      </dl>

      {data.technology && (
        <div className="architecture-details__evidence">
          <strong>Detection evidence</strong>
          <ul>
            {(data.evidence || []).map((item, index) => (
              <li key={`${item.source}-${index}`}>
                <span>{item.source}</span>
                <small>{Array.isArray(item.value) ? item.value.join(', ') : item.value}</small>
              </li>
            ))}
          </ul>
        </div>
      )}

      {relatedTechnologies.length > 0 && (
        <div className="architecture-details__related">
          <strong>Associated technology</strong>
          <ul>
            {relatedTechnologies.map((technology) => <li key={technology.name}>{technology.name}</li>)}
          </ul>
        </div>
      )}

      {entry?.htmlUrl && (
        <a
          className="architecture-details__link"
          href={entry.htmlUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open on GitHub <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      )}
      {entry?.type === 'file' && owner && repositoryName && (
        <Link
          className="architecture-details__assistant-link"
          to={`/dashboard/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repositoryName)}/ai-assistant?filePath=${encodeURIComponent(entry.path)}`}
        >
          <FileCode2 size={14} aria-hidden="true" /> Explain with ARCHLYTIC AI
        </Link>
      )}
    </Card>
  );
}
