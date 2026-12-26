import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatRepositorySize,
  getCommitActivityChartData,
  getContributorChartData,
  getLanguageChartData,
} from '../src/utils/visualizationData.js';

test('language chart data switches between actual percentages and bytes', () => {
  const analysis = {
    distribution: [
      { name: 'JavaScript', bytes: 300, percentage: 75 },
      { name: 'CSS', bytes: 100, percentage: 25 },
    ],
  };

  assert.deepEqual(
    getLanguageChartData(analysis).map(({ name, value }) => [name, value]),
    [['JavaScript', 75], ['CSS', 25]],
  );
  assert.deepEqual(
    getLanguageChartData(analysis, 'bytes').map(({ name, value }) => [name, value]),
    [['JavaScript', 300], ['CSS', 100]],
  );
  assert.deepEqual(getLanguageChartData(null), []);
});

test('commit chart groups only actual dated commits and preserves authors', () => {
  const result = getCommitActivityChartData({
    recentCommits: [
      { date: '2026-03-02T11:00:00Z', authorUsername: 'zoe' },
      { date: '2026-03-01T10:00:00Z', authorName: 'Alex' },
      { date: 'invalid', authorUsername: 'unknown' },
      { date: '2026-03-02T12:00:00Z', authorUsername: 'lee' },
    ],
  });

  assert.deepEqual(result, [
    { date: '2026-03-01', count: 1, authors: ['Alex'] },
    { date: '2026-03-02', count: 2, authors: ['lee', 'zoe'] },
  ]);
});

test('contributor chart sorts actual returned entries and size formatting states units', () => {
  const contributors = getContributorChartData({
    topContributors: [
      { username: 'low', contributions: 1 },
      { username: 'high', contributions: 8 },
    ],
  });
  assert.deepEqual(contributors.map(({ username }) => username), ['high', 'low']);
  assert.equal(formatRepositorySize(512), '512 KB');
  assert.equal(formatRepositorySize(2048), '2.0 MB');
  assert.equal(formatRepositorySize(null), null);
});
