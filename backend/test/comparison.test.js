import assert from 'node:assert/strict';
import express from 'express';
import test from 'node:test';
import { createComparisonRouter } from '../src/routes/comparison.js';
import {
  createComparisonService,
  mapWithConcurrency,
  validateComparisonRepositories,
} from '../src/services/comparisonService.js';
import HttpError from '../src/utils/HttpError.js';

function analysis(owner, repo, overrides = {}) {
  return {
    repository: {
      fullName: `${owner}/${repo}`,
      primaryLanguage: owner === 'alpha' ? 'JavaScript' : 'Python',
    },
    languages: {
      distribution: owner === 'alpha'
        ? [{ name: 'JavaScript', bytes: 80 }, { name: 'TypeScript', bytes: 20 }]
        : [{ name: 'JavaScript', bytes: 50 }, { name: 'Python', bytes: 50 }],
    },
    technologyStack: owner === 'alpha'
      ? [
          { name: 'Node.js', category: 'runtime', evidence: [{ source: 'package.json' }] },
          { name: 'Vite', category: 'build tool', evidence: [{ source: 'vite.config.js' }] },
          { name: 'JavaScript', category: 'language', evidence: [{ source: 'GitHub language metadata' }] },
        ]
      : [
          { name: 'Node.js', category: 'runtime', evidence: [{ source: 'package.json' }] },
          { name: 'JavaScript', category: 'language', evidence: [{ source: 'GitHub language metadata' }] },
        ],
    availability: { technologyStack: 'available' },
    commits: {
      retrievedCommitCount: 2,
      latestCommitDate: '2026-06-01T00:00:00.000Z',
      recentWindowCounts: { last7Days: 2, last30Days: 2, last90Days: 2 },
    },
    contributors: {
      totalContributorsReturned: owner === 'alpha' ? 2 : 1,
      contributionDistribution: owner === 'alpha'
        ? [{ username: 'Alice' }, { username: 'SharedUser' }]
        : [{ username: 'SharedUser' }, { username: 'Bob' }],
      sampleScope: 'API returned contributor sample.',
      isComplete: true,
    },
    structure: {
      rootDirectories: owner === 'alpha'
        ? [{ name: 'src' }, { name: 'docs' }]
        : [{ name: 'src' }, { name: 'tests' }],
    },
    ...overrides,
  };
}

test('comparison validates selection size, names, and case-insensitive duplicates', () => {
  assert.throws(() => validateComparisonRepositories([]), /between 2 and 3/);
  assert.throws(() => validateComparisonRepositories([
    { owner: 'octocat', repo: 'Hello-World' },
  ]), /between 2 and 3/);
  assert.throws(() => validateComparisonRepositories([
    { owner: 'octocat', repo: 'Hello-World' },
    { owner: 'OCTOCAT', repo: 'hello-world' },
  ]), /Duplicate repositories/);
  assert.throws(() => validateComparisonRepositories([
    { owner: 'not valid', repo: 'repo' },
    { owner: 'octocat', repo: 'Hello-World' },
  ]), /valid owner/);
  assert.doesNotThrow(() => validateComparisonRepositories([
    { owner: 'octocat', repo: 'Hello-World' },
    { owner: 'vercel', repo: 'next.js' },
    { owner: 'vitejs', repo: 'vite' },
  ]));
});

test('analysis loads preserve order and use no more than the configured concurrency', async () => {
  let active = 0;
  let peak = 0;
  const service = createComparisonService({
    cacheTtlMs: 0,
    concurrency: 2,
    loadAnalysis: async (owner, repo) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return analysis(owner, repo);
    },
  });
  const result = await service.compare([
    { owner: 'alpha', repo: 'one' },
    { owner: 'beta', repo: 'two' },
    { owner: 'gamma', repo: 'three' },
  ]);
  assert.equal(peak, 2);
  assert.deepEqual(result.repositories.map((item) => item.repo), ['one', 'two', 'three']);
});

test('partial repository failures do not discard successful analyses or expose unexpected errors', async () => {
  const service = createComparisonService({
    loadAnalysis: async (owner, repo) => {
      if (repo === 'missing') throw new HttpError(404, 'Repository was not found.');
      if (repo === 'broken') throw new Error('private upstream response');
      return analysis(owner, repo);
    },
  });
  const result = await service.compare([
    { owner: 'alpha', repo: 'good' },
    { owner: 'beta', repo: 'missing' },
    { owner: 'gamma', repo: 'broken' },
  ]);
  assert.deepEqual(result.repositories.map((item) => item.success), [true, false, false]);
  assert.equal(result.repositories[1].error.statusCode, 404);
  assert.equal(result.repositories[1].error.message, 'Repository was not found.');
  assert.equal(result.repositories[2].error.message, 'Repository analysis is temporarily unavailable.');
  assert.doesNotMatch(JSON.stringify(result), /private upstream response/);
  assert.deepEqual(result.insights.unavailableRepositories.map((item) => item.repo), ['missing', 'broken']);
});

test('comparison insights report exact shared and unique evidence with activity sample context', async () => {
  const service = createComparisonService({
    loadAnalysis: async (owner, repo) => analysis(owner, repo),
  });
  const result = await service.compare([
    { owner: 'alpha', repo: 'one' },
    { owner: 'beta', repo: 'two' },
  ]);
  assert.deepEqual(result.insights.languages.commonAcrossAvailable, ['JavaScript']);
  assert.deepEqual(
    result.insights.languages.uniqueByRepository.map((item) => [item.fullName, item.values]),
    [['alpha/one', ['TypeScript']], ['beta/two', ['Python']]],
  );
  assert.deepEqual(result.insights.technologies.commonAcrossAvailable, ['Node.js']);
  assert.deepEqual(result.insights.technologies.uniqueByRepository.map((item) => item.values), [['Vite'], []]);
  assert.deepEqual(result.insights.rootDirectorySimilarities[0].sharedRootDirectories, ['src']);
  assert.equal(result.insights.rootDirectorySimilarities[0].jaccardPercentage, 33);
  assert.deepEqual(result.insights.contributors.commonAcrossAvailable, ['shareduser']);
  assert.deepEqual(
    result.insights.contributors.uniqueByRepository.map((item) => item.values),
    [['alice'], ['bob']],
  );
  assert.equal(result.insights.contributors.complete, true);
  assert.equal(result.insights.activitySummary[0].sampleLimit, 10);
  assert.match(result.insights.technicalInsights.join(' '), /not a lifetime activity comparison/);
  assert.match(result.insights.technicalInsights.join(' '), /API samples may be incomplete/);
});

test('partial technology evidence remains visible but is marked incomplete', async () => {
  const service = createComparisonService({
    loadAnalysis: async (owner, repo) => analysis(owner, repo, {
      availability: { technologyStack: owner === 'alpha' ? 'partial' : 'available' },
      unavailableSections: owner === 'alpha'
        ? [{ section: 'languages', message: 'Language data unavailable.' }]
        : [],
    }),
  });
  const result = await service.compare([
    { owner: 'alpha', repo: 'one' },
    { owner: 'beta', repo: 'two' },
  ]);
  assert.equal(result.insights.technologies.complete, false);
  assert.deepEqual(result.insights.technologies.commonAcrossAvailable, ['Node.js']);
});

test('one successful repository is not described as having shared patterns', async () => {
  const service = createComparisonService({
    loadAnalysis: async (owner, repo) => {
      if (repo === 'missing') throw new HttpError(404, 'Repository was not found.');
      return analysis(owner, repo);
    },
  });
  const result = await service.compare([
    { owner: 'alpha', repo: 'one' },
    { owner: 'beta', repo: 'missing' },
  ]);
  assert.deepEqual(result.insights.languages.commonAcrossAvailable, []);
  assert.deepEqual(result.insights.technologies.commonAcrossAvailable, []);
  assert.deepEqual(result.insights.contributors.commonAcrossAvailable, []);
  assert.ok(result.insights.similarities.some((item) => /Not enough successful/.test(item)));
});

test('comparison analysis cache coalesces repeated repository requests', async () => {
  let loads = 0;
  const service = createComparisonService({
    cacheTtlMs: 1000,
    loadAnalysis: async (owner, repo) => {
      loads += 1;
      return analysis(owner, repo);
    },
  });
  const repositories = [
    { owner: 'alpha', repo: 'one' },
    { owner: 'beta', repo: 'two' },
  ];
  await Promise.all([service.compare(repositories), service.compare(repositories)]);
  assert.equal(loads, 2);
});

test('comparison route requires authentication and validates repository requests', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/comparison', createComparisonRouter({
    authenticate(req, res, next) {
      if (req.headers.authorization !== 'Bearer test') {
        res.status(401).json({ success: false, message: 'Authentication required.' });
        return;
      }
      next();
    },
    controller: {
      async compareRepositories(req, res) {
        res.status(200).json({ success: true, data: { repositories: req.body.repositories } });
      },
    },
  }));
  const server = app.listen(0);
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const url = `http://127.0.0.1:${server.address().port}/api/comparison`;
    const payload = {
      repositories: [
        { owner: 'octocat', repo: 'Hello-World' },
        { owner: 'vercel', repo: 'next.js' },
      ],
    };
    const unauthenticated = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(unauthenticated.status, 401);

    const invalid = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repositories: [payload.repositories[0], payload.repositories[0]],
      }),
    });
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).success, false);

    const valid = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(valid.status, 200);
    assert.equal((await valid.json()).data.repositories.length, 2);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('concurrency helper preserves output order', async () => {
  const result = await mapWithConcurrency([1, 2, 3], 3, async (value) => {
    await new Promise((resolve) => setTimeout(resolve, 4 - value));
    return value * 2;
  });
  assert.deepEqual(result, [2, 4, 6]);
});
