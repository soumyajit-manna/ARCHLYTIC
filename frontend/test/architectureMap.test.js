import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildArchitectureGraph,
  classifyArchitectureEntry,
} from '../src/utils/architectureMap.js';

const tree = {
  entries: [
    { path: 'src', name: 'src', type: 'directory' },
    { path: 'src/main.js', name: 'main.js', type: 'file', size: 15 },
    { path: 'tests', name: 'tests', type: 'directory' },
    { path: 'tests/main.test.js', name: 'main.test.js', type: 'file' },
    { path: 'vite.config.js', name: 'vite.config.js', type: 'file' },
    { path: 'README.md', name: 'README.md', type: 'file' },
  ],
};

test('classifies architecture entries from names and paths', () => {
  assert.equal(classifyArchitectureEntry(tree.entries[0]), 'directory');
  assert.equal(classifyArchitectureEntry(tree.entries[2]), 'testing');
  assert.equal(classifyArchitectureEntry(tree.entries[1]), 'source');
  assert.equal(classifyArchitectureEntry(tree.entries[5]), 'documentation');
});

test('architecture graph renders containment and evidence links from real paths', () => {
  const collapsedGraph = buildArchitectureGraph({ tree });
  assert.ok(!collapsedGraph.nodes.some((node) => node.id === 'entry:src/main.js'));

  const graph = buildArchitectureGraph({
    tree,
    repository: { fullName: 'octocat/hello-world' },
    technologies: [{
      name: 'Vite',
      category: 'build tool',
      evidence: [{ source: 'Root-level configuration or manifest', value: ['vite.config.js'] }],
    }],
    expandedPaths: new Set(['src']),
  });

  assert.ok(graph.nodes.some((node) => node.id === 'repository-root'));
  assert.ok(graph.nodes.every((node) =>
    node.initialWidth > 0 && node.initialHeight > 0));
  assert.ok(graph.nodes.some((node) => node.id === 'entry:src/main.js'));
  assert.ok(graph.nodes.some((node) => node.id === 'technology:vite'));
  assert.ok(graph.edges.some((edge) =>
    edge.source === 'repository-root' && edge.target === 'entry:src'));
  assert.ok(graph.edges.some((edge) =>
    edge.source === 'entry:vite.config.js' && edge.target === 'technology:vite'));
  const withoutTechnology = buildArchitectureGraph({
    tree,
    technologies: [{ name: 'Vite', evidence: [{ source: 'Root-level configuration or manifest', value: ['vite.config.js'] }] }],
    showTechnologies: false,
  });
  assert.ok(!withoutTechnology.nodes.some((node) => node.type === 'technology'));
});

test('selecting a file highlights its directory path and technology evidence edge', () => {
  const graph = buildArchitectureGraph({
    tree,
    technologies: [{
      name: 'Vite',
      category: 'build tool',
      evidence: [{ source: 'Root-level configuration or manifest', value: ['vite.config.js'] }],
    }],
    expandedPaths: new Set(['src']),
    selectedNodeId: 'entry:vite.config.js',
  });
  const selectedPath = graph.edges.find((edge) =>
    edge.id === 'repository-root->entry:vite.config.js');
  const evidence = graph.edges.find((edge) =>
    edge.id === 'evidence:vite.config.js->technology:vite');
  const unrelatedPath = graph.edges.find((edge) =>
    edge.id === 'repository-root->entry:src');

  assert.equal(selectedPath.animated, true);
  assert.equal(evidence.animated, true);
  assert.equal(unrelatedPath.animated, false);
});

test('search expands matching paths and large graphs remain capped', () => {
  const searched = buildArchitectureGraph({ tree, searchTerm: 'main.js' });
  assert.ok(searched.nodes.some((node) => node.id === 'entry:src/main.js'));
  assert.ok(searched.nodes.some((node) => node.id === 'entry:src'));

  const largeTree = {
    entries: [
      { path: 'src', name: 'src', type: 'directory' },
      ...Array.from({ length: 450 }, (_, index) => ({
        path: `src/file-${index}.js`,
        name: `file-${index}.js`,
        type: 'file',
      })),
    ],
  };
  const large = buildArchitectureGraph({
    tree: largeTree,
    expandedPaths: new Set(['src']),
    maxNodes: 25,
  });
  assert.ok(large.nodes.length <= 25);
  assert.equal(large.renderLimited, true);
});
