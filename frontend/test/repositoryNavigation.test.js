import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearLastRepository,
  getRepositoryContextFromPathname,
  getRepositoryOverviewPath,
  readLastRepository,
  rememberRepository,
} from '../src/utils/repositoryNavigation.js';

function withSessionStorage(callback, initialValues = []) {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const values = new Map(initialValues);
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      sessionStorage: {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
        removeItem: (key) => values.delete(key),
      },
    },
  });

  try {
    callback();
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      delete globalThis.window;
    }
  }
}

test('repository context survives overview, analysis feature, and assistant routes', () => {
  for (const pathname of [
    '/dashboard/repositories/octocat/Hello-World',
    '/dashboard/repositories/octocat/Hello-World/architecture',
    '/dashboard/repositories/octocat/Hello-World/technology',
    '/dashboard/repositories/octocat/Hello-World/dependencies',
    '/dashboard/repositories/octocat/Hello-World/ai-assistant',
    '/dashboard/repositories/octocat/Hello-World/health-score',
  ]) {
    assert.deepEqual(
      getRepositoryContextFromPathname(pathname),
      { owner: 'octocat', repo: 'Hello-World' },
    );
  }
});

test('repository context decodes URL path segments and rejects unrelated routes', () => {
  assert.deepEqual(
    getRepositoryContextFromPathname('/dashboard/repositories/my%20team/repo%20name'),
    { owner: 'my team', repo: 'repo name' },
  );
  assert.equal(getRepositoryContextFromPathname('/dashboard/saved'), null);
  assert.equal(getRepositoryContextFromPathname('/dashboard/repositories'), null);
  assert.equal(getRepositoryContextFromPathname('/dashboard/repositories/octocat/repo/unknown'), null);
  assert.equal(getRepositoryContextFromPathname('/dashboard/repositories/octocat/%E0%A4%A'), null);
});

test('last repository is remembered per user for return navigation', () => {
  withSessionStorage(() => {
    rememberRepository('user-one', { owner: 'octocat', repo: 'Hello-World' });

    assert.deepEqual(readLastRepository('user-one'), { owner: 'octocat', repo: 'Hello-World' });
    assert.equal(readLastRepository('user-two'), null);
  });
});

test('logout clears only the last repository for the logged-out user', () => {
  withSessionStorage(() => {
    rememberRepository('user-one', { owner: 'octocat', repo: 'Hello-World' });
    rememberRepository('user-two', { owner: 'vercel', repo: 'next.js' });

    clearLastRepository('user-one');

    assert.equal(readLastRepository('user-one'), null);
    assert.deepEqual(readLastRepository('user-two'), { owner: 'vercel', repo: 'next.js' });
  });
});

test('repositories navigation returns to the remembered overview without adding another route', () => {
  assert.equal(
    getRepositoryOverviewPath({ owner: 'octocat', repo: 'Hello World' }),
    '/dashboard/repositories/octocat/Hello%20World',
  );
  assert.equal(getRepositoryOverviewPath(null), '/dashboard/repositories');
});
