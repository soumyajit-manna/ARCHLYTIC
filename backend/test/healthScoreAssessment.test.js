import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRepositoryHealthScore } from '../src/services/analysis/healthScoreAssessment.js';
import { buildRepositoryAnalysis } from '../src/services/analysis/repositoryAnalysisService.js';

const now = new Date('2026-06-01T00:00:00.000Z');
const files = {
  'README.md': `# Example project

A useful project description that explains what this repository provides.

## Installation
Install the project dependencies.

## Usage
Run the project and follow the examples.
`,
  'LICENSE': 'MIT License',
  'CONTRIBUTING.md': '# Contributing',
  'CHANGELOG.md': '# Changelog',
  'package.json': '{"scripts":{"lint":"eslint .","format":"prettier .","typecheck":"tsc"}}',
  'package-lock.json': '{}',
  'SECURITY.md': '# Security policy',
  '.github/workflows/ci.yml': 'name: CI\npermissions:\n  contents: read\njobs:\n  test:\n    steps:\n      - run: npm test\n',
  'eslint.config.js': 'export default [];',
  'prettier.config.js': 'export default {};',
  'tsconfig.json': '{}',
  'docs/api.md': '# API',
};

function completeSnapshot(overrides = {}) {
  const paths = Object.keys(files);
  return {
    overview: {
      description: 'An example repository.',
      license: { name: 'MIT', spdxId: 'MIT' },
      pushedAt: '2026-05-20T00:00:00.000Z',
    },
    commits: [{ date: '2026-05-20T00:00:00.000Z' }],
    technologyEvidence: {
      evidence: paths.map((path) => ({ path, content: files[path] })),
      errors: [],
      healthSignals: {
        treeTruncated: false,
        evidencePaths: paths,
        testPaths: ['tests/example.test.js'],
        workflowPaths: ['.github/workflows/ci.yml'],
        sensitiveFilePaths: [],
        automatedMaintenancePaths: ['.github/dependabot.yml'],
      },
      discovery: {
        evidencePaths: paths,
        recursiveTreeTruncated: false,
      },
    },
    errors: [],
    ...overrides,
  };
}

test('builds an evidence-based assessment and reports unavailable checks', () => {
  const assessment = buildRepositoryHealthScore(completeSnapshot(), now);
  const security = assessment.categories.find((category) =>
    category.id === 'security');
  const advisoryCheck = security.checks.find((check) =>
    check.id === 'dependencyAdvisories');
  const secretCheck = security.checks.find((check) =>
    check.id === 'secretIndicators');

  assert.equal(assessment.score, 100);
  assert.equal(assessment.status, 'excellent');
  assert.equal(assessment.coverage, 70.5);
  assert.equal(assessment.confidence, 'medium');
  assert.equal(assessment.checkCounts.completed, 18);
  assert.equal(assessment.checkCounts.unavailable, 6);
  assert.equal(advisoryCheck.status, 'unavailable');
  assert.equal(secretCheck.status, 'unavailable');
  assert.equal(security.status, 'insufficient-evidence');
  assert.equal(JSON.stringify(assessment).includes('top-secret'), false);
});

test('includes the health assessment in the existing repository analysis response', () => {
  const snapshot = completeSnapshot({
    languages: null,
    contributors: null,
    contents: [],
  });

  const analysis = buildRepositoryAnalysis(snapshot, now);

  assert.equal(analysis.healthScore.score, 100);
  assert.deepEqual(analysis.healthScore.checkCounts, {
    completed: 18,
    unavailable: 6,
    notApplicable: 0,
  });
});

test('does not report missing files as absent when GitHub truncated the tree', () => {
  const snapshot = completeSnapshot({
    technologyEvidence: {
      ...completeSnapshot().technologyEvidence,
      evidence: [],
      errors: [],
      healthSignals: {
        ...completeSnapshot().technologyEvidence.healthSignals,
        treeTruncated: true,
        evidencePaths: [],
        testPaths: [],
        workflowPaths: [],
        sensitiveFilePaths: [],
        automatedMaintenancePaths: [],
      },
      discovery: { evidencePaths: [], recursiveTreeTruncated: true },
    },
  });
  const assessment = buildRepositoryHealthScore(snapshot, now);
  const documentation = assessment.categories.find((category) =>
    category.id === 'documentation');
  const readme = documentation.checks.find((check) =>
    check.id === 'readmeQuality');

  assert.equal(readme.status, 'unavailable');
  assert.equal(assessment.status, 'insufficient-evidence');
});

test('a detected sensitive-looking filename lowers the signal without exposing its contents', () => {
  const assessment = buildRepositoryHealthScore(completeSnapshot({
    technologyEvidence: {
      ...completeSnapshot().technologyEvidence,
      healthSignals: {
        ...completeSnapshot().technologyEvidence.healthSignals,
        sensitiveFilePaths: ['config/production.pem'],
      },
    },
  }), now);
  const security = assessment.categories.find((category) =>
    category.id === 'security');
  const sensitiveCheck = security.checks.find((check) =>
    check.id === 'sensitiveConfiguration');

  assert.equal(sensitiveCheck.score, 0);
  assert.deepEqual(sensitiveCheck.evidence, [{
    source: 'GitHub repository tree',
    path: 'config/production.pem',
  }]);
});

test('workflow checks account for job-level write permissions and executable commands', () => {
  const snapshot = completeSnapshot();
  const workflow = snapshot.technologyEvidence.evidence.find((file) =>
    file.path === '.github/workflows/ci.yml');
  workflow.content = [
    'name: npm test',
    'permissions: read-all',
    'jobs:',
    '  deploy:',
    '    permissions:',
    '      contents: write',
    '    steps:',
    '      - run: echo "no tests here"',
  ].join('\n');

  const assessment = buildRepositoryHealthScore(snapshot, now);
  const security = assessment.categories.find((category) =>
    category.id === 'security');
  const workflowPermissions = security.checks.find((check) =>
    check.id === 'workflowPermissions');
  const codeQuality = assessment.categories.find((category) =>
    category.id === 'codeQuality');
  const ciVerification = codeQuality.checks.find((check) =>
    check.id === 'ciVerification');

  assert.equal(workflowPermissions.score, 40);
  assert.equal(ciVerification.score, 0);
});
