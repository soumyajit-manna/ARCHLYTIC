import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeCommitActivity } from '../src/services/analysis/commitAnalysis.js';
import { analyzeContributors } from '../src/services/analysis/contributorAnalysis.js';
import { analyzeRepositoryHealth } from '../src/services/analysis/healthAnalysis.js';
import { analyzeLanguages } from '../src/services/analysis/languageAnalysis.js';
import { generateRepositoryInsights } from '../src/services/analysis/insightsGenerator.js';
import { buildRepositoryAnalysis } from '../src/services/analysis/repositoryAnalysisService.js';
import { analyzeRepositoryStructure } from '../src/services/analysis/structureAnalysis.js';
import { detectTechnologies } from '../src/services/analysis/technologyDetection.js';

const now = new Date('2026-06-01T00:00:00.000Z');

function repository(overrides = {}) {
  return {
    fullName: 'example/project',
    description: 'A sample project description.',
    createdAt: '2020-05-01T00:00:00.000Z',
    updatedAt: '2026-05-30T00:00:00.000Z',
    pushedAt: '2026-05-30T00:00:00.000Z',
    stars: 25,
    forks: 4,
    watchers: 12,
    openIssues: 2,
    size: 125,
    defaultBranch: 'main',
    license: { name: 'MIT License', spdxId: 'MIT' },
    primaryLanguage: 'JavaScript',
    ...overrides,
  };
}

test('health analysis reports dates and evidence without inventing a score', () => {
  const analysis = analyzeRepositoryHealth(repository(), now);
  assert.equal(analysis.lastPushedDaysAgo, 2);
  assert.equal(analysis.repositoryAgeDays, 2222);
  assert.equal(analysis.metrics.stars, 25);
  assert.ok(analysis.observations.some((item) => item.title === 'Recently updated'));
  assert.ok(analysis.observations.some((item) => item.title === 'License declared'));
  assert.equal(Object.hasOwn(analysis, 'healthScore'), false);

  const stale = analyzeRepositoryHealth(
    repository({ pushedAt: '2025-01-01T00:00:00.000Z', license: null }),
    now,
  );
  assert.ok(stale.observations.some((item) => item.title === 'No recent pushes'));
  assert.ok(stale.observations.some((item) => item.title === 'No license metadata'));
});

test('language analysis calculates byte shares and handles missing data', () => {
  const result = analyzeLanguages({ JavaScript: 300, TypeScript: 100 }, 'JavaScript');
  assert.equal(result.totalBytes, 400);
  assert.equal(result.languageCount, 2);
  assert.equal(result.primaryLanguage, 'JavaScript');
  assert.equal(result.dominantLanguage, 'JavaScript');
  assert.equal(result.distribution[0].percentage, 75);
  assert.ok(Math.abs(result.distribution.reduce((sum, item) => sum + item.percentage, 0) - 100) < 1e-8);

  const empty = analyzeLanguages(null);
  assert.equal(empty.totalBytes, 0);
  assert.equal(empty.languageCount, 0);
  assert.equal(empty.dominantLanguage, null);
});

test('commit analysis describes only the retrieved sample and handles empty data', () => {
  const commits = [
    { sha: 'a', message: 'feat: add item', authorUsername: 'alice', date: '2026-05-31T00:00:00.000Z' },
    { sha: 'b', message: 'fix(ui): correct layout', authorUsername: 'bob', date: '2026-05-29T00:00:00.000Z' },
    { sha: 'c', message: 'Merge pull request #2', authorName: 'Alice', date: '2026-05-28T00:00:00.000Z' },
  ];
  const result = analyzeCommitActivity(commits, now);
  assert.equal(result.retrievedCommitCount, 3);
  assert.equal(result.contributorsRepresented, 2);
  assert.equal(result.recentWindowCounts.last7Days, 3);
  assert.equal(result.messagePatterns.conventionalPrefixCommits, 2);
  assert.equal(result.messagePatterns.mergeOrRevertCommits, 1);
  assert.equal(result.lifetimeCommitCountKnown, false);

  const empty = analyzeCommitActivity([], now);
  assert.equal(empty.retrievedCommitCount, 0);
  assert.equal(empty.latestCommitDate, null);
  assert.equal(empty.commitsPerDayInSample, null);
});

test('contributor analysis calculates sample shares and exposes pagination limits', () => {
  const result = analyzeContributors({
    contributors: [
      { username: 'alice', contributions: 8 },
      { username: 'bob', contributions: 2 },
    ],
    limitReached: true,
  });
  assert.equal(result.totalContributorsReturned, 2);
  assert.equal(result.knownContributionTotal, 10);
  assert.equal(result.topContributors[0].contributionSharePercentage, 80);
  assert.equal(result.isComplete, false);
  assert.match(result.sampleScope, /300-entry/);

  const empty = analyzeContributors({ contributors: [] });
  assert.equal(empty.totalContributorsReturned, 0);
  assert.equal(empty.knownContributionTotal, 0);
  assert.deepEqual(empty.contributionDistribution, []);
});

test('structure analysis detects only root-level directories and markers', () => {
  const result = analyzeRepositoryStructure([
    { name: 'src', type: 'dir' },
    { name: 'tests', type: 'dir' },
    { name: '.github', type: 'dir' },
    { name: 'README.md', type: 'file' },
    { name: 'package.json', type: 'file' },
    { name: 'unusual.config', type: 'file' },
  ]);
  assert.equal(result.rootItemCount, 6);
  assert.deepEqual(result.commonDirectories, ['src', 'tests']);
  assert.deepEqual(result.importantFiles, ['README.md', 'package.json']);
  assert.equal(result.hasReadme, true);
  assert.equal(result.hasTestDirectory, true);
  assert.equal(analyzeRepositoryStructure(null).rootItemCount, 0);
});

test('technology detection attaches evidence and avoids unsupported framework claims', () => {
  const result = detectTechnologies({
    languages: { JavaScript: 100, TypeScript: 40 },
    contents: [
      { name: 'package.json', type: 'file' },
      { name: 'vite.config.js', type: 'file' },
      { name: 'Dockerfile', type: 'file' },
      { name: 'vitest.config.js', type: 'file' },
      { name: 'src', type: 'dir' },
    ],
  });
  const names = result.map((item) => item.name);
  assert.ok(names.includes('JavaScript'));
  assert.ok(names.includes('Node.js'));
  assert.ok(names.includes('Vite'));
  assert.ok(names.includes('Docker'));
  assert.ok(names.includes('Vitest'));
  assert.ok(!names.includes('React'));
  assert.ok(result.find((item) => item.name === 'Vite').evidence[0].value.includes('vite.config.js'));
});

test('insights include evidence and do not contradict activity observations', () => {
  const health = analyzeRepositoryHealth(repository(), now);
  const language = analyzeLanguages({ JavaScript: 90, Python: 10 });
  const commits = analyzeCommitActivity([
    { message: 'feat: add feature', date: '2026-05-31T00:00:00.000Z' },
  ], now);
  const structure = analyzeRepositoryStructure([
    { name: 'README.md', type: 'file' },
    { name: 'tests', type: 'dir' },
  ]);
  const insights = generateRepositoryInsights({ health, languages: language, commits, structure });
  assert.ok(insights.some((item) => item.title === 'Dominant language' && item.evidence.length));
  assert.ok(insights.some((item) => item.title === 'README available'));
  assert.ok(insights.some((item) => item.title === 'Test directory detected'));
  assert.ok(insights.every((item) =>
    ['positive', 'informational', 'warning'].includes(item.category)));
  assert.equal(
    insights.some((item) => item.title === 'No recent pushes'),
    false,
  );
});

test('complete analysis preserves available sections when other data failed', () => {
  const snapshot = {
    overview: repository(),
    languages: null,
    contributors: { contributors: [], limitReached: false },
    commits: [],
    contents: null,
    errors: [
      { section: 'languages', statusCode: 429, message: 'Rate limited.' },
      { section: 'contents', statusCode: 502, message: 'Contents unavailable.' },
    ],
  };
  const result = buildRepositoryAnalysis(snapshot, now);
  assert.equal(result.health.metrics.stars, 25);
  assert.equal(result.languages, null);
  assert.equal(result.commits.retrievedCommitCount, 0);
  assert.equal(result.structure, null);
  assert.equal(result.availability.languages, 'unavailable');
  assert.equal(result.availability.commits, 'available');
  assert.equal(result.availability.technologyStack, 'unavailable');
  assert.deepEqual(result.unavailableSections.map((item) => item.section), ['languages', 'contents']);
});
