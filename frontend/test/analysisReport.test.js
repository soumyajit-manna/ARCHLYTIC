import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAnalysisReportJson,
  createAnalysisReportPdfBlob,
  getAnalysisReportFilename,
} from '../src/utils/analysisReport.js';

const analysis = {
  repository: {
    fullName: 'owner/repository',
    description: '<script>alert("test")</script>',
    visibility: 'public',
    primaryLanguage: 'JavaScript',
  },
  health: {
    metrics: {
      stars: 10,
      forks: 2,
      watchers: 5,
      openIssues: 1,
    },
  },
  languages: {
    distribution: [
      { name: 'JavaScript', percentage: 75, bytes: 300 },
    ],
  },
  commits: {
    recentWindowCounts: {
      last7Days: 2,
      last30Days: 4,
      last90Days: 8,
    },
  },
  contributors: {
    contributionDistribution: [
      {
        username: 'alice',
        contributions: 8,
        contributionSharePercentage: 80,
      },
    ],
  },
  structure: {
    rootDirectories: [{ name: 'src' }],
    rootFiles: [{ name: 'README.md' }],
  },
  technologyStack: [
    {
      name: 'Node.js',
      category: 'runtime',
      evidence: [{ source: 'package.json', value: ['package.json'] }],
    },
  ],
  insights: [
    {
      title: 'Recent activity',
      message: 'Recent commits were returned.',
      evidence: ['2 commits in 7 days'],
    },
  ],
  unavailableSections: [],
};

test('analysis report JSON includes report metadata and exact stored analysis', () => {
  const json = createAnalysisReportJson({
    analysis,
    analyzedAt: '2026-01-01T00:00:00.000Z',
    historical: true,
    repositoryUrl: 'https://github.com/owner/repository',
    status: 'completed',
  });
  const report = JSON.parse(json);

  assert.equal(report.reportType, 'historical-analysis');
  assert.equal(report.analyzedAt, '2026-01-01T00:00:00.000Z');
  assert.equal(report.repositoryUrl, 'https://github.com/owner/repository');
  assert.equal(report.status, 'completed');
  assert.deepEqual(report.analysis, analysis);
});

test('analysis report PDF creates a downloadable PDF blob', async () => {
  const blob = await createAnalysisReportPdfBlob({
    analysis,
    analyzedAt: '2026-01-01T00:00:00.000Z',
    historical: true,
    repositoryUrl: 'https://github.com/owner/repository',
  });

  assert.equal(blob.type, 'application/pdf');
  assert.ok(blob.size > 1000);
});

test('analysis report filename is safe and date-based', () => {
  assert.equal(
    getAnalysisReportFilename({
      repositoryName: 'owner/repository name',
      analyzedAt: '2026-01-02T00:00:00.000Z',
      extension: 'json',
    }),
    'owner-repository-name-2026-01-02.json',
  );
});

