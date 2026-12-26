import { useEffect, useMemo, useRef, useState } from 'react';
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
  Maximize,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
} from 'lucide-react';
import DependencyNode from './DependencyNode.jsx';
import {
  buildDependencyGraph,
  getDependencyStatusLabel,
  MAX_DEPENDENCY_GRAPH_NODES,
} from '../../utils/dependencyData.js';
import '@xyflow/react/dist/style.css';

const nodeTypes = {
  repository: DependencyNode,
  dependency: DependencyNode,
};

function nodeColor(node) {
  if (node.type === 'repository') return '#9b7af4';
  if (node.data?.package?.dependencyType === 'development') return '#72c4d2';
  if (node.data?.package?.dependencyType === 'mixed') return '#e5c27b';
  if (node.data?.package?.relationship === 'transitive') return '#7f8291';
  return '#b69af2';
}

function DependencyFlow({
  nodes,
  edges,
  fitRequested,
  resetRequested,
  onSelect,
}) {
  const { fitView, setViewport } = useReactFlow();

  useEffect(() => {
    if (fitRequested) {
      void fitView({ padding: 0.18, duration: 280 });
    }
  }, [fitRequested, fitView]);

  useEffect(() => {
    if (resetRequested) {
      void setViewport({ x: 24, y: 24, zoom: 1 }, { duration: 220 });
    }
  }, [resetRequested, setViewport]);

  return (
    <ReactFlow
      aria-label="Interactive dependency relationship graph"
      edges={edges}
      fitView
      fitViewOptions={{ padding: 0.18 }}
      maxZoom={1.8}
      minZoom={0.08}
      nodes={nodes}
      nodeTypes={nodeTypes}
      nodesConnectable={false}
      nodesDraggable={false}
      onNodeClick={(_, node) => onSelect(node.id === 'root' ? null : node.id)}
      onlyRenderVisibleElements
      panOnDrag
      selectionOnDrag={false}
      zoomOnDoubleClick={false}
    >
      <Background color="#292934" gap={20} size={1} variant={BackgroundVariant.Dots} />
      <MiniMap nodeColor={nodeColor} pannable position="bottom-right" zoomable />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}

export default function DependencyGraph({
  data,
  selectedPackageId,
  onSelect,
}) {
  const [search, setSearch] = useState('');
  const [relationship, setRelationship] = useState('');
  const [dependencyType, setDependencyType] = useState('');
  const [status, setStatus] = useState('');
  const [fitRequested, setFitRequested] = useState(0);
  const [resetRequested, setResetRequested] = useState(0);
  const graphRef = useRef(null);
  const [browserFullscreen, setBrowserFullscreen] = useState(false);
  const [immersiveFallback, setImmersiveFallback] = useState(false);
  const isFullscreen = browserFullscreen || immersiveFallback;

  useEffect(() => {
    function syncFullscreen() {
      setBrowserFullscreen(
        document.fullscreenElement === graphRef.current ||
        document.webkitFullscreenElement === graphRef.current,
      );
    }
    function handleEscape(event) {
      if (event.key === 'Escape') setImmersiveFallback(false);
    }
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    document.addEventListener('keydown', handleEscape);
    syncFullscreen();
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    if (browserFullscreen || immersiveFallback) {
      setFitRequested((value) => value + 1);
    }
  }, [browserFullscreen, immersiveFallback]);

  async function toggleFullscreen() {
    if (browserFullscreen) {
      if (document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
      return;
    }
    if (immersiveFallback) {
      setImmersiveFallback(false);
      return;
    }

    const element = graphRef.current;
    try {
      if (element?.requestFullscreen) {
        await element.requestFullscreen();
      } else if (element?.webkitRequestFullscreen) {
        element.webkitRequestFullscreen();
      } else {
        setImmersiveFallback(true);
      }
    } catch {
      setImmersiveFallback(true);
    }
  }

  const graph = useMemo(() => buildDependencyGraph({
    data,
    search,
    relationship,
    dependencyType,
    status,
    selectedPackageId,
  }), [
    data,
    dependencyType,
    relationship,
    search,
    selectedPackageId,
    status,
  ]);

  const highlighted = useMemo(() => {
    if (!selectedPackageId) {
      return { incoming: new Set(), outgoing: new Set() };
    }
    const incoming = new Set();
    const outgoing = new Set();
    for (const edge of graph.edges) {
      if (edge.source === selectedPackageId) outgoing.add(edge.target);
      if (edge.target === selectedPackageId) incoming.add(edge.source);
    }
    return { incoming, outgoing };
  }, [graph.edges, selectedPackageId]);

  const nodes = useMemo(() => graph.nodes.map((node) => {
    const isSelected = node.id === selectedPackageId;
    const isRelated = highlighted.incoming.has(node.id) ||
      highlighted.outgoing.has(node.id);
    return {
      ...node,
      data: {
        ...node.data,
        highlighted: isRelated,
      },
      className: isSelected
        ? 'dependency-flow-node dependency-flow-node--selected'
        : isRelated
          ? 'dependency-flow-node dependency-flow-node--related'
          : 'dependency-flow-node',
    };
  }), [graph.nodes, highlighted, selectedPackageId]);

  const edges = useMemo(() => graph.edges.map((edge) => {
    const isRelated = edge.source === selectedPackageId ||
      edge.target === selectedPackageId;
    return {
      ...edge,
      animated: isRelated || edge.source === 'root',
      style: isRelated
        ? { stroke: '#b69af2', strokeWidth: 2 }
        : { stroke: '#514d5d', strokeWidth: 1 },
    };
  }), [graph.edges, selectedPackageId]);

  const graphLimited = graph.limited ||
    (data?.packages?.length || 0) > MAX_DEPENDENCY_GRAPH_NODES;

  return (
    <div
      className={`dependency-graph${isFullscreen ? ' dependency-graph--fullscreen' : ''}`}
      ref={graphRef}
    >
      <div className="dependency-graph__toolbar">
        <label className="dependency-graph__search">
          <Search size={15} aria-hidden="true" />
          <input
            aria-label="Search dependency graph"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search package"
            type="search"
            value={search}
          />
        </label>
        <div className="dependency-graph__filters">
          <select
            aria-label="Filter dependency relationship"
            onChange={(event) => setRelationship(event.target.value)}
            value={relationship}
          >
            <option value="">All relationships</option>
            <option value="direct">Direct</option>
            <option value="transitive">Transitive</option>
          </select>
          <select
            aria-label="Filter dependency type"
            onChange={(event) => setDependencyType(event.target.value)}
            value={dependencyType}
          >
            <option value="">All types</option>
            <option value="production">Production</option>
            <option value="development">Development</option>
            <option value="mixed">Production + development</option>
            <option value="peer">Peer</option>
          </select>
          <select
            aria-label="Filter version status"
            onChange={(event) => setStatus(event.target.value)}
            value={status}
          >
            <option value="">All version statuses</option>
            <option value="up-to-date">Up to date</option>
            <option value="update-available">Update available</option>
            <option value="major-update">Major update</option>
            <option value="unknown">Unknown</option>
          </select>
        </div>
        <div className="dependency-graph__actions">
          <button
            aria-label="Fit dependency graph to screen"
            onClick={() => setFitRequested((value) => value + 1)}
            title="Fit graph to screen"
            type="button"
          >
            <Maximize size={14} aria-hidden="true" /> Fit screen
          </button>
          <button
            onClick={() => setResetRequested((value) => value + 1)}
            type="button"
          >
            <RotateCcw size={14} aria-hidden="true" /> Reset
          </button>
          <button
            aria-label={isFullscreen ? 'Exit dependency graph full screen' : 'Open dependency graph full screen'}
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit full screen' : 'Full screen'}
            type="button"
          >
            {isFullscreen
              ? <Minimize2 size={14} aria-hidden="true" />
              : <Maximize2 size={14} aria-hidden="true" />}
            {isFullscreen ? 'Exit full screen' : 'Full screen'}
          </button>
        </div>
      </div>

      {graphLimited && (
        <p className="dependency-graph__limit" role="status">
          Showing {graph.visibleCount} of {graph.totalCount} matching packages.
          The graph is capped to remain responsive; the full table remains available.
        </p>
      )}

      {nodes.length <= 1
        ? (
            <div className="dependency-graph__empty">
              No dependency nodes match the current search and filters.
            </div>
          )
        : (
            <div className="dependency-graph__canvas">
              <ReactFlowProvider>
                <DependencyFlow
                  edges={edges}
                  fitRequested={fitRequested}
                  nodes={nodes}
                  onSelect={onSelect}
                  resetRequested={resetRequested}
                />
              </ReactFlowProvider>
            </div>
          )}

      <div className="dependency-graph__legend">
        <span><i className="dependency-graph__legend-direct" /> Direct</span>
        <span><i className="dependency-graph__legend-transitive" /> Transitive</span>
        <span><i className="dependency-graph__legend-production" /> Production</span>
        <span><i className="dependency-graph__legend-development" /> Development</span>
        <span><i className="dependency-graph__legend-mixed" /> Mixed</span>
        <small>{getDependencyStatusLabel('unknown')} = latest version not verified</small>
      </div>
    </div>
  );
}
