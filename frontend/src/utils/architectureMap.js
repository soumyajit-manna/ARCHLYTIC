export const ARCHITECTURE_TYPE_FILTERS = [
  { id: 'directory', label: 'Directories' },
  { id: 'testing', label: 'Testing directories' },
  { id: 'source', label: 'Source files' },
  { id: 'configuration', label: 'Configuration files' },
  { id: 'documentation', label: 'Documentation' },
  { id: 'file', label: 'Other files' },
  { id: 'submodule', label: 'Submodules' },
];

export const DEFAULT_VISIBLE_TYPES = ARCHITECTURE_TYPE_FILTERS.map(({ id }) => id);
export const MAX_ARCHITECTURE_NODES = 400;
const MAX_CHILDREN_PER_DIRECTORY = 80;
const MAX_SEARCH_MATCHES = 100;

const SOURCE_EXTENSION = /\.(?:c|cc|cpp|cs|css|go|h|hpp|html|java|js|jsx|kt|mjs|php|py|rb|rs|scss|sql|swift|ts|tsx|vue|svelte)$/i;
const DOCUMENTATION_NAME = /^(?:readme|license|licence|contributing|changelog|code_of_conduct)(?:\.|$)/i;
const DOCUMENTATION_EXTENSION = /\.(?:md|mdx|markdown|rst|adoc)$/i;
const CONFIGURATION_NAME = /^(?:\.env(?:\..*)?|\.gitignore|\.editorconfig|dockerfile|makefile|package(?:-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|cargo\.toml|go\.mod|pyproject\.toml|requirements\.txt|composer\.json|tsconfig(?:\.[^/]+)?\.json|[^/]+\.(?:config|conf|ini|toml|ya?ml|properties)(?:\.[^/]*)?)$/i;
const TEST_DIRECTORY = /^(?:test|tests|__tests__|e2e)$/i;

function basename(path) {
  return path.slice(path.lastIndexOf('/') + 1);
}

export function classifyArchitectureEntry(entry) {
  if (entry.type === 'directory') {
    return TEST_DIRECTORY.test(entry.name) ? 'testing' : 'directory';
  }
  if (entry.type === 'submodule') {
    return 'submodule';
  }

  const name = basename(entry.path);
  if (DOCUMENTATION_NAME.test(name) || DOCUMENTATION_EXTENSION.test(name)) {
    return 'documentation';
  }
  if (CONFIGURATION_NAME.test(name)) {
    return 'configuration';
  }
  if (SOURCE_EXTENSION.test(name)) {
    return 'source';
  }
  return 'file';
}

function parentPath(path) {
  const separator = path.lastIndexOf('/');
  return separator === -1 ? '' : path.slice(0, separator);
}

function addAncestors(path, paths) {
  let current = path;
  while (current) {
    paths.add(current);
    current = parentPath(current);
  }
}

function getSelectedNodeLineage(selectedNodeId) {
  const lineage = new Set();
  if (!selectedNodeId?.startsWith('entry:')) {
    return lineage;
  }

  let path = selectedNodeId.slice('entry:'.length);
  while (path) {
    lineage.add(`entry:${path}`);
    path = parentPath(path);
  }
  lineage.add('repository-root');
  return lineage;
}

function getTechnologyEvidencePaths(technologies, entriesByPath) {
  const paths = new Set();
  for (const technology of technologies) {
    for (const evidence of technology.evidence || []) {
      if (evidence.source === 'GitHub language metadata') {
        continue;
      }

      const values = Array.isArray(evidence.value) ? evidence.value : [evidence.value];
      for (const value of values) {
        if (typeof value !== 'string') {
          continue;
        }
        if (entriesByPath.has(value)) {
          paths.add(value);
        } else {
          const matchingEntry = [...entriesByPath.values()].find((entry) =>
            entry.path === value || (!value.includes('/') && entry.name === value));
          if (matchingEntry) {
            paths.add(matchingEntry.path);
          }
        }
      }
    }
  }
  return paths;
}

function compareEntries(left, right) {
  const leftIsDirectory = left.type === 'directory';
  const rightIsDirectory = right.type === 'directory';
  if (leftIsDirectory !== rightIsDirectory) {
    return leftIsDirectory ? -1 : 1;
  }
  return left.name.localeCompare(right.name);
}

export function buildArchitectureGraph({
  tree,
  repository,
  technologies = [],
  expandedPaths = new Set(),
  visibleTypes = DEFAULT_VISIBLE_TYPES,
  showTechnologies = true,
  searchTerm = '',
  selectedNodeId = null,
  maxNodes = MAX_ARCHITECTURE_NODES,
} = {}) {
  const entries = Array.isArray(tree?.entries) ? tree.entries : [];
  const entriesByPath = new Map(entries
    .filter((entry) => typeof entry?.path === 'string')
    .map((entry) => [entry.path, entry]));
  const childrenByParent = new Map();
  for (const entry of entriesByPath.values()) {
    const parent = parentPath(entry.path);
    const siblings = childrenByParent.get(parent) || [];
    siblings.push(entry);
    childrenByParent.set(parent, siblings);
  }
  for (const siblings of childrenByParent.values()) {
    siblings.sort(compareEntries);
  }

  const enabledTypes = new Set(visibleTypes);
  const selectedNodeLineage = getSelectedNodeLineage(selectedNodeId);
  const query = searchTerm.trim().toLocaleLowerCase();
  const allMatchingEntries = entries.filter((entry) =>
    enabledTypes.has(classifyArchitectureEntry(entry)) &&
    (!query || entry.path.toLocaleLowerCase().includes(query)));
  const matchingEntries = query
    ? allMatchingEntries.slice(0, MAX_SEARCH_MATCHES)
    : allMatchingEntries;
  const relevantPaths = new Set();
  const searchExpandedPaths = new Set();
  for (const entry of matchingEntries) {
    relevantPaths.add(entry.path);
    addAncestors(entry.path, relevantPaths);
    if (query) {
      addAncestors(entry.path, searchExpandedPaths);
    }
  }

  const visibleTechnologies = showTechnologies
    ? technologies.filter((technology) => {
        if (!query || technology.name.toLocaleLowerCase().includes(query)) {
          return true;
        }
        return [...getTechnologyEvidencePaths([technology], entriesByPath)]
          .some((path) => path.toLocaleLowerCase().includes(query));
      })
    : [];
  const technologyPaths = getTechnologyEvidencePaths(visibleTechnologies, entriesByPath);
  for (const path of technologyPaths) {
    relevantPaths.add(path);
    addAncestors(path, relevantPaths);
  }

  const nodes = [];
  const edges = [];
  const nodeDepths = new Map();
  const renderedPaths = new Set();
  let renderLimited = false;
  let maxDepth = 0;

  function addNode(id, type, data, depth, parentId = null) {
    if (nodes.length >= maxNodes) {
      renderLimited = true;
      return false;
    }
    nodes.push({
      id,
      type,
      selected: id === selectedNodeId,
      position: { x: 0, y: 0 },
      initialWidth: 190,
      initialHeight: 58,
      data: { ...data, depth },
    });
    nodeDepths.set(id, depth);
    maxDepth = Math.max(maxDepth, depth);
    if (parentId) {
      const highlighted = selectedNodeLineage.has(parentId) &&
        selectedNodeLineage.has(id);
      edges.push({
        id: `${parentId}->${id}`,
        source: parentId,
        target: id,
        type: 'smoothstep',
        animated: highlighted,
        ...(highlighted
          ? { style: { stroke: '#b69aff', strokeWidth: 2 } }
          : {}),
      });
    }
    return true;
  }

  addNode('repository-root', 'repository', {
    label: repository?.fullName || 'Repository',
    path: '',
    nodeType: 'Repository root',
    description: 'Repository root from GitHub metadata.',
    isExpanded: true,
  }, 0);

  function isEntryRelevant(entry) {
    const category = classifyArchitectureEntry(entry);
    if (query) {
      return relevantPaths.has(entry.path);
    }
    return enabledTypes.has(category) || relevantPaths.has(entry.path);
  }

  function addDirectoryChildren(parent, parentId, depth) {
    const children = (childrenByParent.get(parent) || [])
      .filter(isEntryRelevant);
    const displayedChildren = children.slice(0, MAX_CHILDREN_PER_DIRECTORY);
    if (children.length > displayedChildren.length) {
      renderLimited = true;
    }

    for (const entry of displayedChildren) {
      if (nodes.length >= maxNodes) {
        renderLimited = true;
        break;
      }
      const category = classifyArchitectureEntry(entry);
      const id = `entry:${entry.path}`;
      const childCount = childrenByParent.get(entry.path)?.length || 0;
      const expanded = entry.type === 'directory' &&
        (expandedPaths.has(entry.path) || searchExpandedPaths.has(entry.path));
      if (!addNode(id, category, {
        label: entry.name,
        path: entry.path,
        nodeType: category,
        entry,
        childCount,
        isExpanded: expanded,
        searchMatch: query && entry.path.toLocaleLowerCase().includes(query),
        description: entry.type === 'directory'
          ? `${childCount} direct entr${childCount === 1 ? 'y' : 'ies'}`
          : null,
      }, depth, parentId)) {
        break;
      }
      renderedPaths.add(entry.path);

      if (expanded) {
        addDirectoryChildren(entry.path, id, depth + 1);
      }
    }
  }

  addDirectoryChildren('', 'repository-root', 1);

  if (visibleTechnologies.length > 0) {
    const technologyDepth = maxDepth + 1;
    for (const technology of visibleTechnologies) {
      if (nodes.length >= maxNodes) {
        renderLimited = true;
        break;
      }
      const slug = technology.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const id = `technology:${slug}`;
      addNode(id, 'technology', {
        label: technology.name,
        nodeType: 'Technology',
        technology,
        evidence: technology.evidence || [],
        path: null,
      }, technologyDepth);

      const sourcePaths = getTechnologyEvidencePaths([technology], entriesByPath);
      const visibleSources = [...sourcePaths].filter((path) => renderedPaths.has(path));
      if (visibleSources.length) {
        for (const path of visibleSources) {
          const highlighted = selectedNodeId === id ||
            selectedNodeLineage.has(`entry:${path}`);
          edges.push({
            id: `evidence:${path}->${id}`,
            source: `entry:${path}`,
            target: id,
            type: 'smoothstep',
            animated: highlighted,
            label: 'evidence',
            style: {
              stroke: highlighted ? '#9ce8ef' : '#55b9c9',
              strokeDasharray: '4 4',
              strokeWidth: highlighted ? 2 : 1.45,
            },
          });
        }
      } else if (technology.evidence?.some((item) =>
        item.source === 'GitHub language metadata')) {
        const highlighted = selectedNodeId === id;
        edges.push({
          id: `metadata:repository-root->${id}`,
          source: 'repository-root',
          target: id,
          type: 'smoothstep',
          animated: highlighted,
          label: 'metadata',
          style: {
            stroke: highlighted ? '#9ce8ef' : '#55b9c9',
            strokeDasharray: '4 4',
            strokeWidth: highlighted ? 2 : 1.45,
          },
        });
      }
    }
  }

  const layers = new Map();
  for (const node of nodes) {
    const depth = nodeDepths.get(node.id);
    const layer = layers.get(depth) || [];
    layer.push(node);
    layers.set(depth, layer);
  }
  for (const [depth, layer] of layers) {
    layer.forEach((node, index) => {
      node.position = {
        x: depth * 300,
        y: (index - (layer.length - 1) / 2) * 112,
      };
    });
  }

  return {
    nodes,
    edges,
    matchingCount: matchingEntries.length,
    searchLimited: Boolean(query) && allMatchingEntries.length > MAX_SEARCH_MATCHES,
    renderLimited,
    renderedEntryCount: renderedPaths.size,
    totalEntryCount: entries.length,
  };
}
