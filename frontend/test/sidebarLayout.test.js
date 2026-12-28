import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('sidebar keeps fixed top and profile areas while middle navigation scrolls', async () => {
  const [component, css] = await Promise.all([
    readFile(
      new URL('../src/components/dashboard/DashboardSidebar.jsx', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../src/index.css', import.meta.url),
      'utf8',
    ),
  ]);

  assert.match(component, /sidebar-scroll/);
  assert.match(component, /dashboard-sidebar__brand-row/);
  assert.match(component, /sidebar-workspace/);
  assert.match(component, /sidebar-footer/);
  assert.match(css, /\.sidebar-scroll \{[^}]*overflow-y: auto/s);
  assert.match(css, /\.sidebar-scroll::-webkit-scrollbar-thumb \{[^}]*background: #51436a/s);
});
