import { Package, ShieldCheck } from 'lucide-react';
import { Handle, Position } from '@xyflow/react';
import { getDependencyStatusLabel } from '../../utils/dependencyData.js';

export default function DependencyNode({ data, selected }) {
  const item = data.package;
  const statusLabel = getDependencyStatusLabel(item?.versionStatus);
  return (
    <>
      <Handle position={Position.Left} type="target" />
      <div
        className={[
          'dependency-node',
          `dependency-node--${item?.relationship || 'transitive'}`,
          `dependency-node--${item?.dependencyType || 'unknown'}`,
          selected ? 'dependency-node--selected' : '',
        ].join(' ')}
        title={`${item?.name || data.label} · ${item?.installedVersion || 'Version unknown'}`}
      >
        <span className="dependency-node__icon">
          {data.isRepository
            ? <ShieldCheck size={16} aria-hidden="true" />
            : <Package size={16} aria-hidden="true" />}
        </span>
        <span className="dependency-node__copy">
          <strong>{item?.name || data.label}</strong>
          <small>{item?.installedVersion || 'Version unknown'}</small>
        </span>
        {item && (
          <span className={`dependency-node__status dependency-node__status--${item.versionStatus}`}>
            {statusLabel}
          </span>
        )}
      </div>
      <Handle position={Position.Right} type="source" />
    </>
  );
}
