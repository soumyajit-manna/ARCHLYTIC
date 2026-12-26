import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDependencyGraph,
  filterDependencyPackages,
  getDependencyStatusLabel,
} from '../src/utils/dependencyData.js';

const packages = [
  {
    id: 'foo@1.0.0',
    name: 'foo',
    installedVersion: '1.0.0',
    relationship: 'direct',
    dependencyType: 'production',
    versionStatus: 'up-to-date',
  },
  {
    id: 'bar@2.0.0',
    name: 'bar',
    installedVersion: '2.0.0',
    relationship: 'transitive',
    dependencyType: 'development',
    versionStatus: 'major-update',
  },
  {
    id: 'baz@3.0.0',
    name: 'baz',
    installedVersion: '3.0.0',
    relationship: 'transitive',
    dependencyType: 'production',
    versionStatus: 'unknown',
  },
];

test('dependency table filtering and sorting use actual package fields', () => {
  assert.deepEqual(
    filterDependencyPackages(packages, {
      relationship: 'transitive',
      dependencyType: 'production',
      status: 'unknown',
    }).map((item) => item.name),
    ['baz'],
  );
  assert.deepEqual(
    filterDependencyPackages(packages, { sort: 'version' })
      .map((item) => item.name),
    ['foo', 'bar', 'baz'],
  );
});

test('dependency graph keeps only real nodes and relationships', () => {
  const graph = buildDependencyGraph({
    data: {
      repository: { fullName: 'example/project' },
      packages,
      graph: {
        nodes: [
          { id: 'root', label: 'example/project', type: 'repository' },
          { id: 'foo@1.0.0', label: 'foo', type: 'package' },
          { id: 'bar@2.0.0', label: 'bar', type: 'package' },
          { id: 'baz@3.0.0', label: 'baz', type: 'package' },
        ],
        edges: [
          { id: 'root->foo', source: 'root', target: 'foo@1.0.0' },
          { id: 'foo->bar', source: 'foo@1.0.0', target: 'bar@2.0.0' },
          { id: 'fake', source: 'missing', target: 'baz@3.0.0' },
        ],
      },
    },
  });

  assert.deepEqual(graph.nodes.map((item) => item.id), [
    'root',
    'foo@1.0.0',
    'bar@2.0.0',
    'baz@3.0.0',
  ]);
  assert.deepEqual(graph.edges.map((item) => item.id), [
    'root->foo',
    'foo->bar',
  ]);
});

test('dependency graph filters and caps without adding decorative nodes', () => {
  const manyPackages = Array.from({ length: 305 }, (_, index) => ({
    id: `package-${index}@1.0.0`,
    name: `package-${index}`,
    installedVersion: '1.0.0',
    relationship: 'transitive',
    dependencyType: 'production',
    versionStatus: 'unknown',
  }));
  const graph = buildDependencyGraph({
    data: {
      repository: { fullName: 'example/project' },
      packages: manyPackages,
      graph: {
        nodes: [
          { id: 'root', label: 'example/project', type: 'repository' },
          ...manyPackages.map((item) => ({
            id: item.id,
            label: item.name,
            type: 'package',
          })),
        ],
        edges: [],
      },
    },
  });

  test('dependency graph keeps application nodes for all-app aggregation', () => {
    const graph = buildDependencyGraph({
      data: {
        repository: { fullName: 'example/project' },
        packages: [
          {
            id: 'frontend:react@19.0.0',
            name: 'react',
            installedVersion: '19.0.0',
            relationship: 'direct',
            dependencyType: 'production',
            versionStatus: 'unknown',
          },
        ],
        graph: {
          nodes: [
            { id: 'application:frontend', label: 'frontend', type: 'application' },
            {
              id: 'frontend:react@19.0.0',
              label: 'react',
              type: 'package',
            },
          ],
          edges: [
            {
              id: 'application:frontend->frontend:react@19.0.0',
              source: 'application:frontend',
              target: 'frontend:react@19.0.0',
            },
          ],
        },
      },
    });

    assert.ok(graph.nodes.some((item) => item.id === 'application:frontend'));
    assert.ok(graph.edges.some((item) =>
      item.source === 'application:frontend' &&
      item.target === 'frontend:react@19.0.0'));
  });

  assert.equal(graph.nodes.length, 300);
  assert.equal(graph.limited, true);
  assert.equal(graph.visibleCount, 299);
  assert.equal(graph.totalCount, 305);
});

test('dependency status labels are explicit and user-facing', () => {
  assert.equal(getDependencyStatusLabel('up-to-date'), 'Up to date');
  assert.equal(getDependencyStatusLabel('major-update'), 'Major update');
  assert.equal(getDependencyStatusLabel('unknown'), 'Unknown');
});
