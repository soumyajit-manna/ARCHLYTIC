import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getComparisonActivityChartData,
  getComparisonContributorChartData,
  getComparisonLanguageChartData,
  getComparisonRepositoryStack,
} from '../src/utils/comparisonData.js';

function result(owner, repo, analysis) {
  return { owner, repo, success: true, analysis };
}

test('comparison language data keeps per-repository byte percentages and bounds chart series', () => {
  const firstDistribution = Array.from({ length: 14 }, (_, index) => ({
    name: `Language ${index}`,
    bytes: 100,
    percentage: 100 - index,
  }));
  const data = getComparisonLanguageChartData([
    result('alpha', 'one', { languages: { distribution: firstDistribution } }),
    result('beta', 'two', {
      languages: { distribution: [{ name: 'Language 0', percentage: 65 }] },
    }),
    { owner: 'gamma', repo: 'failed', success: false },
  ]);
  assert.equal(data.repositories.length, 2);
  assert.equal(data.data.length, 12);
  assert.deepEqual(data.data[0], {
    name: 'Language 0',
    repo0: 100,
    repo1: 65,
  });
  assert.equal(data.omittedLanguageCount, 2);
});

test('comparison activity and contributor charts only include returned sample values', () => {
  const repositories = [
    result('alpha', 'one', {
      commits: {
        recentWindowCounts: { last7Days: 2, last30Days: 5, last90Days: 9 },
      },
      contributors: { totalContributorsReturned: 4 },
    }),
    result('beta', 'two', {
      commits: null,
      contributors: { totalContributorsReturned: 1 },
    }),
    { owner: 'gamma', repo: 'failed', success: false },
  ];
  assert.deepEqual(getComparisonActivityChartData(repositories), [
    { name: 'alpha/one', last7Days: 2, last30Days: 5, last90Days: 9 },
  ]);
  assert.deepEqual(getComparisonContributorChartData(repositories), [
    { name: 'alpha/one', returnedContributors: 4 },
    { name: 'beta/two', returnedContributors: 1 },
  ]);
});

test('repository stack excludes languages already shown in the language section', () => {
  const technology = {
    name: 'Vite',
    category: 'build tool',
    evidence: [{ source: 'Root-level configuration', value: ['vite.config.js'] }],
  };
  const repository = result('alpha', 'one', {
    languages: {
      distribution: [
        { name: 'JavaScript', bytes: 900, percentage: 90 },
        { name: 'Elixir', bytes: 100, percentage: 10 },
      ],
    },
    technologyStack: [
      {
        name: 'JavaScript',
        category: 'language',
        evidence: [{ source: 'GitHub language metadata', value: 'JavaScript' }],
      },
      technology,
    ],
  });

  const stack = getComparisonRepositoryStack(repository);
  assert.deepEqual(stack.map(({ name }) => name), ['Vite']);
  assert.deepEqual(technology.evidence, [
    { source: 'Root-level configuration', value: ['vite.config.js'] },
  ]);
});
