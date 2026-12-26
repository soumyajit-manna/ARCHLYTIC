export const MAX_DEPENDENCY_GRAPH_NODES = 300;
export const DEPENDENCY_TABLE_PAGE_SIZE = 12;

export function getDependencyStatusLabel(status) {
  switch (status) {
    case 'up-to-date':
      return 'Up to date';
    case 'update-available':
      return 'Update available';
    case 'major-update':
      return 'Major update';
    default:
      return 'Unknown';
  }
}

export function getDependencyTypeLabel(type) {
  switch (type) {
    case 'production':
      return 'Production';
    case 'development':
      return 'Development';
    case 'mixed':
      return 'Production + development';
    case 'peer':
      return 'Peer';
    default:
      return 'Unknown';
  }
}

export function filterDependencyPackages(
  packages,
  {
    search = '',
    dependencyType = '',
    relationship = '',
    status = '',
    sort = 'name',
  } = {},
) {
  const query = search.trim().toLocaleLowerCase();
  const filtered = packages.filter((item) => {
    if (query && !item.name.toLocaleLowerCase().includes(query)) return false;
    if (dependencyType && item.dependencyType !== dependencyType) return false;
    if (relationship && item.relationship !== relationship) return false;
    if (status && item.versionStatus !== status) return false;
    return true;
  });

  return [...filtered].sort((left, right) => {
    if (sort === 'version') {
      return (left.installedVersion || '').localeCompare(
        right.installedVersion || '',
        undefined,
        { numeric: true, sensitivity: 'base' },
      );
    }
    return left.name.localeCompare(right.name, undefined, { sensitivity: 'base' });
  });
}

function assignGraphPositions(nodes, edges) {
  const adjacency = new Map();
  const incoming = new Map();
  for (const edge of edges) {
    const targets = adjacency.get(edge.source) || [];
    targets.push(edge.target);
    adjacency.set(edge.source, targets);
    incoming.set(edge.target, (incoming.get(edge.target) || 0) + 1);
  }

  const depthById = new Map([['root', 0]]);
  const queue = ['root'];
  while (queue.length) {
    const current = queue.shift();
    const depth = depthById.get(current) || 0;
    for (const target of adjacency.get(current) || []) {
      if (!depthById.has(target)) {
        depthById.set(target, depth + 1);
        queue.push(target);
      }
    }
  }

  const groups = new Map();
  for (const node of nodes) {
    const depth = depthById.get(node.id) ?? 0;
    const group = groups.get(depth) || [];
    group.push(node);
    groups.set(depth, group);
  }

  const positions = new Map();
  for (const [depth, group] of groups.entries()) {
    group.forEach((node, index) => {
      positions.set(node.id, {
        x: depth * 260,
        y: (index - (group.length - 1) / 2) * 105,
      });
    });
  }
  return positions;
}

export function buildDependencyGraph({
  data,
  search = '',
  relationship = '',
  dependencyType = '',
  status = '',
  selectedPackageId = null,
  maxNodes = MAX_DEPENDENCY_GRAPH_NODES,
} = {}) {
  const packages = Array.isArray(data?.packages) ? data.packages : [];
  const apiNodes = Array.isArray(data?.graph?.nodes) ? data.graph.nodes : [];
  const apiEdges = Array.isArray(data?.graph?.edges) ? data.graph.edges : [];
  const query = search.trim().toLocaleLowerCase();
  const filteredPackages = packages.filter((item) => {
    if (query && !item.name.toLocaleLowerCase().includes(query)) return false;
    if (relationship && item.relationship !== relationship) return false;
    if (dependencyType && item.dependencyType !== dependencyType) return false;
    if (status && item.versionStatus !== status) return false;
    return true;
  });

  const directPackages = filteredPackages
    .filter((item) => item.relationship === 'direct')
    .sort((left, right) => left.name.localeCompare(right.name));
  const remainingPackages = filteredPackages
    .filter((item) => item.relationship !== 'direct')
    .sort((left, right) => left.name.localeCompare(right.name));
  const selected = filteredPackages.find((item) => item.id === selectedPackageId);
  const applicationNodes = apiNodes.filter((node) => node.type === 'application');
  const visiblePackageLimit = Math.max(
    0,
    maxNodes - 1 - applicationNodes.length,
  );
  const prioritized = [
    ...(selected ? [selected] : []),
    ...directPackages,
    ...remainingPackages,
  ];
  const uniquePrioritized = [...new Map(
    prioritized.map((item) => [item.id, item]),
  ).values()];
  const visiblePackages = uniquePrioritized.slice(0, visiblePackageLimit);
  const visibleIds = new Set([
    'root',
    ...applicationNodes.map((node) => node.id),
    ...visiblePackages.map((item) => item.id),
  ]);
  const visibleEdges = apiEdges.filter((edge) =>
    visibleIds.has(edge.source) && visibleIds.has(edge.target));
  const apiNodeMap = new Map(apiNodes.map((node) => [node.id, node]));
  const packageMap = new Map(packages.map((item) => [item.id, item]));
  const nodes = [
    apiNodeMap.get('root') || {
      id: 'root',
      label: data?.repository?.fullName || 'Repository',
      type: 'repository',
    },
    ...applicationNodes,
    ...visiblePackages.map((item) => ({
      ...(apiNodeMap.get(item.id) || {}),
      id: item.id,
      label: item.name,
      type: 'package',
      data: item,
    })),
  ];
  const positions = assignGraphPositions(nodes, visibleEdges);

  return {
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.type === 'repository' ? 'repository' : 'dependency',
      position: positions.get(node.id) || { x: 0, y: 0 },
      data: {
        label: node.label,
        package: packageMap.get(node.id) || null,
        selected: node.id === selectedPackageId,
        isRepository: node.id === 'root',
      },
    })),
    edges: visibleEdges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.requestedRange || undefined,
      animated: edge.source === 'root',
      data: edge,
    })),
    visibleCount: visiblePackages.length,
    totalCount: filteredPackages.length,
    limited: filteredPackages.length > visiblePackages.length,
  };
}
