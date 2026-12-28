import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('Technology Stack renders application breakdown only for multi-app data', async () => {
  const component = await readFile(
    new URL('../src/components/analysis/TechnologyStack.jsx', import.meta.url),
    'utf8',
  );
  assert.match(component, /Application Breakdown/);
  assert.match(component, /applications\.length > 1/);
  assert.match(component, /aria-expanded=\{expanded\}/);
  assert.match(component, /application\.path/);
});

test('Technology Stack renders technologies in an expandable evidence-backed category tree', async () => {
  const component = await readFile(
    new URL('../src/components/analysis/TechnologyStack.jsx', import.meta.url),
    'utf8',
  );
  assert.match(component, /technology-tree__branches/);
  assert.match(component, /aria-controls=\{branchId\}/);
  assert.match(component, /<details className="technology-tree__leaf-details">/);
  assert.match(component, /Detection evidence/);
  assert.match(component, /do not represent dependencies/);
});

test('Technology Stack is provided by a dedicated repository page', async () => {
  const [app, snapshot, page] = await Promise.all([
    readFile(new URL('../src/App.jsx', import.meta.url), 'utf8'),
    readFile(
      new URL('../src/components/analysis/RepositoryAnalysisSnapshot.jsx', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../src/pages/RepositoryTechnologyStack.jsx', import.meta.url),
      'utf8',
    ),
  ]);
  assert.match(app, /repositories\/:owner\/:repo\/technology/);
  assert.doesNotMatch(snapshot, /TechnologyStack/);
  assert.match(page, /applications=\{analysis\.technologyApplications\}/);
  assert.match(page, /repositoryLabel=/);
});
