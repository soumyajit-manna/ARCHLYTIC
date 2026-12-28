import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('health score is available as a direct repository sidebar route', async () => {
  const [app, sidebar, layout, navigation] = await Promise.all([
    readFile(new URL('../src/App.jsx', import.meta.url), 'utf8'),
    readFile(
      new URL('../src/components/dashboard/DashboardSidebar.jsx', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../src/components/dashboard/DashboardLayout.jsx', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../src/utils/repositoryNavigation.js', import.meta.url),
      'utf8',
    ),
  ]);

  assert.match(app, /repositories\/:owner\/:repo\/health-score/);
  assert.match(sidebar, /Repository health/);
  assert.match(sidebar, /healthScorePath/);
  assert.match(layout, /'Repository health'/);
  assert.match(navigation, /health-score/);
});

test('health dashboard presents the score, evidence coverage, categories, and limitations', async () => {
  const page = await readFile(
    new URL('../src/pages/RepositoryHealthScore.jsx', import.meta.url),
    'utf8',
  );

  assert.match(page, /ScoreGauge/);
  assert.match(page, /Assessment coverage/);
  assert.match(page, /Health by category/);
  assert.match(page, /Category score distribution/);
  assert.match(page, /Assessment limitations/);
  assert.match(page, /Filter findings by severity/);
  assert.match(page, /How to Improve Repository Health/);
  assert.match(page, /Checks unavailable/);
  assert.match(page, /useReducedMotion/);
});
