import assert from 'node:assert/strict';
import test from 'node:test';
import { createTimedCache } from '../src/services/repositoryDataCache.js';

test('timed repository cache reuses entries until their expiry', async () => {
  let now = 100;
  const cache = createTimedCache({ ttlMs: 50, now: () => now });
  let loads = 0;
  const loader = async () => {
    loads += 1;
    return { value: loads };
  };

  assert.deepEqual(await cache.getOrLoad('repo', loader), { value: 1 });
  assert.deepEqual(await cache.getOrLoad('repo', loader), { value: 1 });
  assert.equal(loads, 1);

  now = 151;
  assert.deepEqual(await cache.getOrLoad('repo', loader), { value: 2 });
  assert.equal(loads, 2);
});

test('timed repository cache deduplicates concurrent loads for the same request', async () => {
  const cache = createTimedCache();
  let loads = 0;
  let resolveLoad;
  const loader = () => {
    loads += 1;
    return new Promise((resolve) => {
      resolveLoad = resolve;
    });
  };

  const first = cache.getOrLoad('repo', loader);
  const second = cache.getOrLoad('repo', loader);
  await Promise.resolve();
  assert.equal(loads, 1);
  resolveLoad({ result: 'ok' });
  assert.deepEqual(await first, { result: 'ok' });
  assert.deepEqual(await second, { result: 'ok' });
});

test('invalidated in-flight loads cannot overwrite newer repository data', async () => {
  const cache = createTimedCache();
  let resolveOld;
  const oldLoad = cache.getOrLoad('repo', () => new Promise((resolve) => {
    resolveOld = resolve;
  }));
  await Promise.resolve();
  cache.invalidate('repo');
  assert.deepEqual(await cache.getOrLoad('repo', async () => 'new'), 'new');
  resolveOld('old');
  await oldLoad;
  assert.equal(cache.getEntry('repo').value, 'new');
});

test('forced cache refreshes supersede stale loads and deduplicate with each other', async () => {
  const cache = createTimedCache();
  let resolveOld;
  let forcedLoads = 0;
  const oldLoad = cache.getOrLoad('repo', () => new Promise((resolve) => {
    resolveOld = resolve;
  }));
  await Promise.resolve();

  const forcedLoad = cache.getOrLoad(
    'repo',
    async () => {
      forcedLoads += 1;
      return 'fresh';
    },
    { force: true },
  );
  const duplicateForcedLoad = cache.getOrLoad(
    'repo',
    async () => {
      forcedLoads += 1;
      return 'duplicate';
    },
    { force: true },
  );

  assert.equal(await forcedLoad, 'fresh');
  assert.equal(await duplicateForcedLoad, 'fresh');
  resolveOld('stale');
  await oldLoad;
  assert.equal(forcedLoads, 1);
  assert.equal(cache.getEntry('repo').value, 'fresh');
});
