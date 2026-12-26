import assert from 'node:assert/strict';
import test from 'node:test';
import { getPostLoginDestination } from '../src/utils/authNavigation.js';

test('successful logout ignores a protected-route return URL after the next login', () => {
  assert.equal(
    getPostLoginDestination({
      logoutCompleted: true,
      from: { pathname: '/dashboard/repositories/octocat/Hello-World' },
    }),
    '/dashboard',
  );
});

test('normal sign-in preserves a requested protected dashboard route', () => {
  assert.deepEqual(
    getPostLoginDestination({
      from: {
        pathname: '/dashboard/repositories/octocat/Hello-World',
        search: '?tab=files',
        hash: '#src',
      },
    }),
    {
      pathname: '/dashboard/repositories/octocat/Hello-World',
      search: '?tab=files',
      hash: '#src',
    },
  );
});

test('sign-in defaults to dashboard for missing or non-dashboard return routes', () => {
  assert.equal(getPostLoginDestination(null), '/dashboard');
  assert.equal(
    getPostLoginDestination({ from: { pathname: 'https://example.com' } }),
    '/dashboard',
  );
});
