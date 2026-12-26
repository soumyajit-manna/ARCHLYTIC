import {
  Boxes,
  ChevronDown,
  ChevronRight,
  Code2,
  File,
  FileText,
  FlaskConical,
  Folder,
  FolderTree,
  Package,
  Settings2,
} from 'lucide-react';
import { Handle, Position } from '@xyflow/react';
import { motion } from 'framer-motion';

const nodeIcons = {
  repository: FolderTree,
  directory: Folder,
  testing: FlaskConical,
  source: Code2,
  configuration: Settings2,
  documentation: FileText,
  file: File,
  submodule: Package,
  technology: Boxes,
};

const nodeLabels = {
  repository: 'Repository',
  directory: 'Directory',
  testing: 'Testing directory',
  source: 'Source file',
  configuration: 'Configuration',
  documentation: 'Documentation',
  file: 'File',
  submodule: 'Submodule',
  technology: 'Technology',
};

export default function ArchitectureNode({ data, selected, type }) {
  const Icon = nodeIcons[type] || File;
  const expandable = data.entry?.type === 'directory' && data.childCount > 0;
  const ExpansionIcon = data.isExpanded ? ChevronDown : ChevronRight;

  return (
    <>
      <Handle className="architecture-node__handle" position={Position.Left} type="target" />
      <motion.div
        className={[
          'architecture-node',
          `architecture-node--${type}`,
          selected ? 'architecture-node--selected' : '',
          data.searchMatch ? 'architecture-node--search-match' : '',
        ].filter(Boolean).join(' ')}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        initial={data.reduceMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
        title={`${nodeLabels[type] || 'Repository item'} · ${data.path || data.label}`}
        transition={{
          duration: data.reduceMotion ? 0 : 0.2,
          delay: data.reduceMotion ? 0 : Math.min((data.depth || 0) * 0.025, 0.15),
          ease: 'easeOut',
        }}
      >
        <span className="architecture-node__icon"><Icon size={16} aria-hidden="true" /></span>
        <span className="architecture-node__copy">
          <strong>{data.label}</strong>
          <small>{nodeLabels[type] || 'Repository item'}{data.childCount > 0 ? ` · ${data.childCount} items` : ''}</small>
        </span>
        {expandable && (
          <button
            aria-expanded={data.isExpanded}
            aria-label={`${data.isExpanded ? 'Collapse' : 'Expand'} ${data.label}`}
            className="architecture-node__expand"
            onClick={(event) => {
              event.stopPropagation();
              data.onTogglePath?.(data.path);
            }}
            onMouseDown={(event) => event.stopPropagation()}
            type="button"
          >
            <ExpansionIcon size={14} aria-hidden="true" />
          </button>
        )}
      </motion.div>
      <Handle className="architecture-node__handle" position={Position.Right} type="source" />
    </>
  );
}
