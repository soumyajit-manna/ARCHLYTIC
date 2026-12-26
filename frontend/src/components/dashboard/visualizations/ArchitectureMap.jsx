import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from 'framer-motion';
import {
  CircleHelp,
  ChevronDown,
  ChevronUp,
  Maximize,
  Network,
  RotateCcw,
  Search,
} from 'lucide-react';
import Card from '../../common/Card.jsx';
import ArchitectureDetails from './ArchitectureDetails.jsx';
import ArchitectureNode from './ArchitectureNode.jsx';
import {
  ARCHITECTURE_TYPE_FILTERS,
  buildArchitectureGraph,
  DEFAULT_VISIBLE_TYPES,
} from '../../../utils/architectureMap.js';
import '@xyflow/react/dist/style.css';

const nodeTypes = {
  repository: ArchitectureNode,
  directory: ArchitectureNode,
  testing: ArchitectureNode,
  source: ArchitectureNode,
  configuration: ArchitectureNode,
  documentation: ArchitectureNode,
  file: ArchitectureNode,
  submodule: ArchitectureNode,
  technology: ArchitectureNode,
};

const architectureNodeLegend = [
  { type: 'repository', label: 'Repository root' },
  { type: 'directory', label: 'Directory' },
  { type: 'testing', label: 'Testing directory' },
  { type: 'source', label: 'Source file' },
  { type: 'configuration', label: 'Configuration' },
  { type: 'documentation', label: 'Documentation' },
  { type: 'file', label: 'Other file' },
  { type: 'submodule', label: 'Submodule' },
  { type: 'technology', label: 'Technology' },
];

function minimapColor(node) {
  const colors = {
    repository: '#9b7af4',
    directory: '#8065c8',
    testing: '#e5c27b',
    source: '#78d7e5',
    configuration: '#d89059',
    documentation: '#83d6a5',
    file: '#8d8d98',
    submodule: '#e17cb6',
    technology: '#8dc4f4',
  };
  return colors[node.type] || '#8d8d98';
}

function ArchitectureCanvas({
  tree,
  repository,
  technologies,
  loading,
  error,
  onRetry,
  owner,
  repositoryName,
}) {
  const prefersReducedMotion = useReducedMotion();
  const [expandedPaths, setExpandedPaths] = useState(() => new Set());
  const [visibleTypes, setVisibleTypes] = useState(() => new Set(DEFAULT_VISIBLE_TYPES));
  const [showTechnologies, setShowTechnologies] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fitRequested, setFitRequested] = useState(0);
  const [resetRequested, setResetRequested] = useState(0);
  const [expandRequested, setExpandRequested] = useState(0);
  const [collapseRequested, setCollapseRequested] = useState(0);
  const onTogglePath = useCallback((path) => {
    setExpandedPaths((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const graph = useMemo(() => buildArchitectureGraph({
    tree,
    repository,
    technologies,
    expandedPaths,
    visibleTypes: [...visibleTypes],
    showTechnologies,
    searchTerm: search,
    selectedNodeId,
  }), [tree, repository, technologies, expandedPaths, visibleTypes, showTechnologies, search, selectedNodeId]);

  const nodes = useMemo(() => graph.nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      onTogglePath,
      reduceMotion: Boolean(prefersReducedMotion),
    },
  })), [graph.nodes, onTogglePath, prefersReducedMotion]);
  const selectedNode = nodes.find((node) => node.id === selectedNodeId) || null;

  const toggleType = (type) => {
    setVisibleTypes((current) => {
      const next = new Set(current);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedPaths(new Set(
      (tree?.entries || [])
        .filter((entry) => entry.type === 'directory')
        .map((entry) => entry.path),
    ));
    setExpandRequested((value) => value + 1);
  };

  const collapseAll = () => {
    setExpandedPaths(new Set());
    setCollapseRequested((value) => value + 1);
  };

  return (
    <div className="architecture-map">
      <div className="architecture-map__toolbar">
        <label className="architecture-map__search">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="Search repository files and folders"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search files and folders"
            type="search"
            value={search}
          />
        </label>
        <div className="architecture-map__actions">
          <button onClick={() => setFitRequested((value) => value + 1)} type="button">
            <Maximize size={14} aria-hidden="true" /> Fit view
          </button>
          <button onClick={() => setResetRequested((value) => value + 1)} type="button">
            <RotateCcw size={14} aria-hidden="true" /> Reset view
          </button>
          <button onClick={expandAll} type="button">
            <ChevronDown size={14} aria-hidden="true" /> Expand all
          </button>
          <button onClick={collapseAll} type="button">
            <ChevronUp size={14} aria-hidden="true" /> Collapse all
          </button>
          <label className="architecture-map__toggle">
            <input
              checked={showTechnologies}
              onChange={(event) => setShowTechnologies(event.target.checked)}
              type="checkbox"
            />
            <span>Technology nodes</span>
          </label>
        </div>
      </div>

      <div className="architecture-map__filters">
        <button
          aria-expanded={filtersOpen}
          className="architecture-map__filter-toggle"
          onClick={() => setFiltersOpen((value) => !value)}
          type="button"
        >
          <Network size={14} aria-hidden="true" />
          Filter node types
          {filtersOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        {filtersOpen && (
          <div className="architecture-map__filter-list">
            {ARCHITECTURE_TYPE_FILTERS.map(({ id, label }) => (
              <label key={id}>
                <input
                  checked={visibleTypes.has(id)}
                  onChange={() => toggleType(id)}
                  type="checkbox"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <details className="architecture-map__legend">
        <summary>
          <CircleHelp size={14} aria-hidden="true" />
          Map legend
        </summary>
        <div className="architecture-map__legend-panel">
          <div className="architecture-map__legend-group">
            <strong>Node colors</strong>
            <ul className="architecture-map__legend-nodes">
              {architectureNodeLegend.map(({ type, label }) => (
                <li key={type}>
                  <span
                    aria-hidden="true"
                    className="architecture-map__legend-swatch"
                    style={{ backgroundColor: minimapColor({ type }) }}
                  />
                  {label}
                </li>
              ))}
            </ul>
          </div>
          <div className="architecture-map__legend-group">
            <strong>Connections</strong>
            <ul className="architecture-map__legend-edges">
              <li>
                <span aria-hidden="true" className="architecture-map__legend-line" />
                Folder containment
              </li>
              <li>
                <span aria-hidden="true" className="architecture-map__legend-line architecture-map__legend-line--evidence" />
                Technology evidence (not imports)
              </li>
            </ul>
          </div>
        </div>
      </details>

      {tree?.truncated && (
        <div className="architecture-map__notice" role="status">
          <strong>This architecture map is incomplete.</strong>
          <ul>{tree.truncationReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        </div>
      )}
      {graph.renderLimited && (
        <p className="architecture-map__limit-note" role="status">
          The map limits visible nodes and entries per expanded directory to stay responsive. Use search to locate items in the full returned tree.
        </p>
      )}
      {graph.searchLimited && (
        <p className="architecture-map__limit-note" role="status">
          Search results are limited to the first 100 matches. Refine the query to narrow the map.
        </p>
      )}

      {loading
        ? (
            <div className="architecture-map__loading" role="status">
              <span className="loader__spinner" />
              <div><strong>Loading repository tree</strong><small>Fetching the default branch architecture from GitHub.</small></div>
            </div>
          )
        : error
          ? (
              <Card className="architecture-map__error" role="alert">
                <p>{error}</p>
                <button onClick={onRetry} type="button"><RotateCcw size={14} /> Retry</button>
              </Card>
            )
          : graph.nodes.length === 1
            ? <p className="architecture-map__empty">
                {search.trim() || visibleTypes.size === 0
                  ? 'No repository entries match the current search and filters.'
                  : 'No files or directories are available for this repository tree.'}
              </p>
            : (
                <>
                  <div className="architecture-map__workspace">
                    <div className="architecture-map__canvas" aria-label="Interactive repository architecture map">
                      <ReactFlowProvider>
                        <ArchitectureFlow
                          nodes={nodes}
                          edges={graph.edges}
                          fitRequested={fitRequested}
                          resetRequested={resetRequested}
                          collapseRequested={collapseRequested}
                          expandRequested={expandRequested}
                          onNodeSelect={setSelectedNodeId}
                          prefersReducedMotion={Boolean(prefersReducedMotion)}
                        />
                      </ReactFlowProvider>
                    </div>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        animate={{ opacity: 1, x: 0 }}
                        className="architecture-map__details-transition"
                        exit={prefersReducedMotion ? undefined : { opacity: 0, x: -8 }}
                        initial={prefersReducedMotion ? false : { opacity: 0, x: 12 }}
                        key={selectedNode?.id || 'empty'}
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.18,
                          ease: 'easeOut',
                        }}
                      >
                        <ArchitectureDetails
                          node={selectedNode}
                          technologies={technologies}
                          owner={owner}
                          repositoryName={repositoryName}
                        />
                      </motion.div>
                    </AnimatePresence>
                  </div>
                  <p className="architecture-map__summary">
                    Showing {graph.renderedEntryCount.toLocaleString()} of {graph.totalEntryCount.toLocaleString()} returned tree entries
                    {tree.defaultBranch ? ` · ${tree.defaultBranch}` : ''}.
                    Relationships show directory containment and technology evidence only.
                  </p>
                </>
              )}
    </div>
  );
}

function ArchitectureFlow({
  nodes,
  edges,
  fitRequested,
  resetRequested,
  collapseRequested,
  expandRequested,
  onNodeSelect,
  prefersReducedMotion,
}) {
  const { fitView, setViewport } = useReactFlow();
  useEffect(() => {
    if (fitRequested) {
      void fitView({ padding: 0.18, duration: prefersReducedMotion ? 0 : 320 });
    }
  }, [fitRequested, fitView, prefersReducedMotion]);
  useEffect(() => {
    if (resetRequested) {
      void setViewport(
        { x: 24, y: 24, zoom: 1 },
        { duration: prefersReducedMotion ? 0 : 220 },
      );
    }
  }, [resetRequested, setViewport, prefersReducedMotion]);
  useEffect(() => {
    if (expandRequested) {
      void fitView({ padding: 0.18, duration: prefersReducedMotion ? 0 : 320 });
    }
  }, [expandRequested, fitView, prefersReducedMotion]);
  useEffect(() => {
    if (collapseRequested) {
      void fitView({ padding: 0.18, duration: prefersReducedMotion ? 0 : 320 });
    }
  }, [collapseRequested, fitView, prefersReducedMotion]);

  return (
    <ReactFlow
      aria-label="Repository architecture map"
      edges={edges}
      fitView
      fitViewOptions={{ padding: 0.18 }}
      maxZoom={1.6}
      minZoom={0.12}
      nodes={nodes}
      nodeTypes={nodeTypes}
      nodesConnectable={false}
      nodesDraggable={false}
      onNodeClick={(_, node) => onNodeSelect(node.id)}
      onlyRenderVisibleElements
      panOnDrag
      selectionOnDrag={false}
      zoomOnDoubleClick={false}
    >
      <Background color="#292934" gap={20} size={1} variant={BackgroundVariant.Dots} />
      <MiniMap
        nodeColor={minimapColor}
        pannable
        position="bottom-right"
        zoomable
      />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}

export default function ArchitectureMap(props) {
  return <ArchitectureCanvas {...props} />;
}
