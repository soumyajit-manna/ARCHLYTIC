import assert from 'node:assert/strict';
import test from 'node:test';
import api from '../src/services/api.js';
import {
  getCachedRepositoryAnalysis,
  getCachedRepositoryArchitecture,
  getCachedRepositoryHealthScore,
  getRepositoryAnalysis,
  getRepositoryArchitecture,
  getRepositoryHealthScore,
} from '../src/services/analysis.js';
import {
  clearRepositoryDataCache,
} from '../src/services/repositoryDataCache.js';
import {
  getCachedRepositoryDependencies,
  getRepositoryDependencies,
} from '../src/services/dependencies.js';

test('repository analysis and architecture requests reuse cached responses', async () => {
  const originalGet = api.get;
  const calls = [];
  const analysis = { technologyStack: [{ name: 'React' }] };
  const tree = { entries: [{ path: 'src', type: 'directory' }] };
  clearRepositoryDataCache('cache-owner', 'cache-repo');
  api.get = async (path) => {
    calls.push(path);
    return { data: { data: path.endsWith('/tree') ? tree : analysis } };
  };

  try {
    assert.equal(await getRepositoryAnalysis('Cache-Owner', 'Cache-Repo', { skipHistory: true }), analysis);
    assert.equal(await getRepositoryAnalysis('cache-owner', 'cache-repo', { skipHistory: true }), analysis);
    assert.equal(await getRepositoryArchitecture('cache-owner', 'cache-repo'), tree);
    assert.equal(await getRepositoryArchitecture('CACHE-OWNER', 'CACHE-REPO'), tree);
    assert.equal(calls.length, 2);
    assert.equal(getCachedRepositoryAnalysis('cache-owner', 'cache-repo').analysis, analysis);
    assert.equal(getCachedRepositoryArchitecture('cache-owner', 'cache-repo').tree, tree);
  } finally {
    api.get = originalGet;
    clearRepositoryDataCache('cache-owner', 'cache-repo');
  }
});

test('health score requests use the dedicated endpoint and reuse cached assessments', async () => {
  const originalGet = api.get;
  const calls = [];
  const assessment = { score: 82, coverage: 76.5 };
  clearRepositoryDataCache('health-owner', 'health-repo');
  api.get = async (path) => {
    calls.push(path);
    return { data: { data: assessment } };
  };

  try {
    assert.equal(
      await getRepositoryHealthScore('health-owner', 'health-repo'),
      assessment,
    );
    assert.equal(
      await getRepositoryHealthScore('health-owner', 'health-repo'),
      assessment,
    );
    assert.equal(
      getCachedRepositoryHealthScore('health-owner', 'health-repo'),
      assessment,
    );
    assert.deepEqual(calls, [
      '/analysis/health-owner/health-repo/health-score',
    ]);
  } finally {
    api.get = originalGet;
    clearRepositoryDataCache('health-owner', 'health-repo');
  }
});

test('health score reuses a cached full repository analysis when available', async () => {
  const originalGet = api.get;
  const assessment = { score: 92 };
  let calls = 0;
  clearRepositoryDataCache('health-cache-owner', 'health-cache-repo');
  api.get = async () => {
    calls += 1;
    return { data: { data: { healthScore: assessment } } };
  };

  try {
    await getRepositoryAnalysis(
      'health-cache-owner',
      'health-cache-repo',
      { skipHistory: true },
    );
    assert.equal(
      await getRepositoryHealthScore('health-cache-owner', 'health-cache-repo'),
      assessment,
    );
    assert.equal(calls, 1);
  } finally {
    api.get = originalGet;
    clearRepositoryDataCache('health-cache-owner', 'health-cache-repo');
  }
});

test('explicit analysis refresh bypasses cache and invalidates related repository data', async () => {
  const originalGet = api.get;
  let calls = 0;
  clearRepositoryDataCache('refresh-owner', 'refresh-repo');
  api.get = async (path) => {
    calls += 1;
    return {
      data: {
        data: path.endsWith('/tree')
          ? { entries: [{ path: `tree-${calls}` }] }
          : { version: calls },
      },
    };
  };

  try {
    const first = await getRepositoryAnalysis('refresh-owner', 'refresh-repo', { skipHistory: true });
    const tree = await getRepositoryArchitecture('refresh-owner', 'refresh-repo');
    const refreshed = await getRepositoryAnalysis('refresh-owner', 'refresh-repo', {
      skipHistory: true,
      forceRefresh: true,
    });

    assert.notEqual(refreshed, first);
    assert.equal(calls, 3);
    assert.equal(getCachedRepositoryArchitecture('refresh-owner', 'refresh-repo'), null);
    assert.equal(tree.entries[0].path, 'tree-2');
  } finally {
    api.get = originalGet;
    clearRepositoryDataCache('refresh-owner', 'refresh-repo');
  }
});

test('a cached history-skipped analysis is fetched once before overview history is recorded', async () => {
  const originalGet = api.get;
  const calls = [];
  const analysis = { repository: { fullName: 'history-owner/history-repo' } };
  clearRepositoryDataCache('history-owner', 'history-repo');
  api.get = async (_path, options) => {
    calls.push(options.headers);
    return { data: { data: analysis } };
  };

  try {
    await getRepositoryAnalysis('history-owner', 'history-repo', { skipHistory: true });
    await getRepositoryAnalysis('history-owner', 'history-repo', { requestId: 'history-request' });
    await getRepositoryAnalysis('history-owner', 'history-repo', { requestId: 'another-request' });

    assert.equal(calls.length, 2);
    assert.equal(calls[0]['X-Analysis-Skip-History'], 'true');
    assert.equal(calls[1]['X-Analysis-Request-ID'], 'history-request');
  } finally {
    api.get = originalGet;
    clearRepositoryDataCache('history-owner', 'history-repo');
  }
});

test('dependency requests deduplicate concurrent loads and reuse successful data', async () => {
  const originalGet = api.get;
  let calls = 0;
  const dependencies = { packages: [{ name: 'react' }] };
  clearRepositoryDataCache('deps-owner', 'deps-repo');
  api.get = async () => {
    calls += 1;
    return { data: { data: dependencies } };
  };

  try {
    const [first, second] = await Promise.all([
      getRepositoryDependencies('deps-owner', 'deps-repo'),
      getRepositoryDependencies('deps-owner', 'deps-repo'),
    ]);
    const third = await getRepositoryDependencies(
      'deps-owner',
      'deps-repo',
      { signal: new AbortController().signal },
    );

    assert.equal(first, dependencies);
    assert.equal(second, dependencies);
    assert.equal(third, dependencies);
    assert.equal(calls, 1);
    assert.equal(getCachedRepositoryDependencies('deps-owner', 'deps-repo'), dependencies);
  } finally {
    api.get = originalGet;
    clearRepositoryDataCache('deps-owner', 'deps-repo');
  }
});
