import assert from 'node:assert/strict';
import test from 'node:test';
import { assessRepositoryHealthScore } from '../src/services/analysis/healthScoreAnalysis.js';

function observed(score, path = 'README.md') {
  return {
    status: 'observed',
    score,
    evidence: [{ source: 'GitHub repository evidence', path }],
  };
}

function allChecks(score) {
  return {
    documentation: {
      readmeQuality: observed(score),
      setupInstructions: observed(score, 'README.md'),
      repositoryDescription: observed(score, 'GitHub repository metadata'),
      license: observed(score, 'LICENSE'),
      contributingGuide: observed(score, 'CONTRIBUTING.md'),
      changelog: observed(score, 'CHANGELOG.md'),
      apiDocumentation: observed(score, 'docs/API.md'),
    },
    dependencies: {
      manifestCoverage: observed(score, 'package.json'),
      lockfileCoverage: observed(score, 'package-lock.json'),
      versionConsistency: observed(score, 'package-lock.json'),
      verifiedFreshness: observed(score, 'package-lock.json'),
      verifiedAdvisories: observed(score, 'GitHub security advisories'),
    },
    security: {
      dependencyAdvisories: observed(score, 'GitHub security advisories'),
      secretIndicators: observed(score, '.env.example'),
      workflowPermissions: observed(score, '.github/workflows/ci.yml'),
      securityPolicy: observed(score, 'SECURITY.md'),
      sensitiveConfiguration: observed(score, '.gitignore'),
    },
    maintenance: {
      pushRecency: observed(score, 'GitHub repository metadata'),
      recentCommitActivity: observed(score, 'GitHub commits API'),
      releaseActivity: observed(score, 'GitHub releases API'),
      automatedMaintenance: observed(score, '.github/workflows/ci.yml'),
    },
    codeQuality: {
      testConfiguration: observed(score, 'vitest.config.js'),
      lintFormatTypeChecks: observed(score, 'eslint.config.js'),
      ciVerification: observed(score, '.github/workflows/ci.yml'),
    },
  };
}

test('calculates the weighted overall score and keeps the requested category weights', () => {
  const checks = allChecks(100);
  checks.documentation.readmeQuality = observed(80);
  checks.dependencies.manifestCoverage = observed(60);

  const assessment = assessRepositoryHealthScore({ checks });
  const expected = Math.round(
    (20 * 93 + 20 * 92 + 25 * 100 + 15 * 100 + 20 * 100) / 100,
  );

  assert.equal(assessment.score, expected);
  assert.deepEqual(assessment.methodology.weights, {
    documentation: 20,
    dependencies: 20,
    security: 25,
    maintenance: 15,
    codeQuality: 20,
  });
  assert.equal(assessment.status, 'excellent');
  assert.equal(assessment.coverage, 100);
});

test('calculates category scores from fixed check weights', () => {
  const checks = allChecks(100);
  checks.documentation.readmeQuality = observed(0);

  const assessment = assessRepositoryHealthScore({ checks });
  const documentation = assessment.categories.find((item) =>
    item.id === 'documentation');

  assert.equal(documentation.score, 65);
  assert.equal(documentation.coverage, 100);
});

test('an observed missing README can score zero without becoming unavailable', () => {
  const checks = allChecks(100);
  checks.documentation.readmeQuality = observed(0, 'GitHub root contents');

  const documentation = assessRepositoryHealthScore({ checks }).categories
    .find((item) => item.id === 'documentation');
  const readme = documentation.checks.find((item) => item.id === 'readmeQuality');

  assert.equal(readme.status, 'observed');
  assert.equal(readme.score, 0);
  assert.equal(documentation.score, 65);
});

test('unavailable checks reduce coverage but are excluded from earned score', () => {
  const checks = allChecks(100);
  checks.security.dependencyAdvisories = { status: 'unavailable' };

  const assessment = assessRepositoryHealthScore({ checks });
  const security = assessment.categories.find((item) => item.id === 'security');

  assert.equal(security.score, 100);
  assert.equal(security.coverage, 65);
  assert.equal(assessment.coverage, 91.3);
  assert.equal(assessment.confidence, 'high');
});

test('category status is insufficient when fewer than half of its checks are observed', () => {
  const checks = allChecks(100);
  checks.security.dependencyAdvisories = { status: 'unavailable' };
  checks.security.secretIndicators = { status: 'unavailable' };

  const security = assessRepositoryHealthScore({ checks }).categories
    .find((item) => item.id === 'security');

  assert.equal(security.score, 100);
  assert.equal(security.coverage, 35);
  assert.equal(security.status, 'insufficient-evidence');
});

test('not-applicable checks do not reduce coverage or grant points', () => {
  const checks = allChecks(100);
  checks.documentation.apiDocumentation = { status: 'not-applicable' };

  const documentation = assessRepositoryHealthScore({ checks }).categories
    .find((item) => item.id === 'documentation');

  assert.equal(documentation.score, 100);
  assert.equal(documentation.coverage, 100);
});

test('missing dependency evidence is unavailable rather than a zero score', () => {
  const checks = allChecks(100);
  checks.dependencies = {};

  const assessment = assessRepositoryHealthScore({ checks });
  const dependencies = assessment.categories.find((item) =>
    item.id === 'dependencies');

  assert.equal(dependencies.score, null);
  assert.equal(dependencies.status, 'unavailable');
  assert.equal(dependencies.coverage, 0);
  assert.equal(assessment.coverage, 80);
});

test('insufficient coverage suppresses a misleading health status', () => {
  const assessment = assessRepositoryHealthScore({
    checks: {
      documentation: {
        readmeQuality: observed(100),
      },
    },
  });

  assert.equal(assessment.score, 100);
  assert.equal(assessment.coverage, 7);
  assert.equal(assessment.status, 'insufficient-evidence');
  assert.equal(assessment.confidence, 'low');
});

test('returns no score when every check is unavailable', () => {
  const assessment = assessRepositoryHealthScore({ checks: {} });

  assert.equal(assessment.score, null);
  assert.equal(assessment.status, 'insufficient-evidence');
  assert.equal(assessment.coverage, 0);
  assert.equal(assessment.confidence, 'insufficient');
});

test('maps fully assessed scores to the specified status ranges', () => {
  const expectedStatuses = [
    [95, 'excellent'],
    [80, 'good'],
    [65, 'moderate'],
    [50, 'needs-improvement'],
    [20, 'poor'],
  ];

  for (const [score, status] of expectedStatuses) {
    const assessment = assessRepositoryHealthScore({ checks: allChecks(score) });
    assert.equal(assessment.score, score);
    assert.equal(assessment.status, status);
  }
});

test('rejects invalid scores and observed checks without evidence', () => {
  assert.throws(
    () => assessRepositoryHealthScore({ checks: null }),
    /checks must be an object/,
  );
  assert.throws(
    () => assessRepositoryHealthScore({
      checks: { documentation: { readmeQuality: observed(101) } },
    }),
    /between 0 and 100/,
  );
  assert.throws(
    () => assessRepositoryHealthScore({
      checks: {
        documentation: {
          readmeQuality: { status: 'observed', score: 100, evidence: [] },
        },
      },
    }),
    /requires evidence/,
  );
});
