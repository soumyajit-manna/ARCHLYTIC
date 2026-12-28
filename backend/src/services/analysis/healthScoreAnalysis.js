const CATEGORY_RUBRIC = [
  {
    id: 'documentation',
    label: 'Documentation',
    weight: 20,
    checks: [
      { id: 'readmeQuality', label: 'README quality', weight: 35 },
      { id: 'setupInstructions', label: 'Setup and usage instructions', weight: 25 },
      { id: 'repositoryDescription', label: 'Repository description', weight: 10 },
      { id: 'license', label: 'License', weight: 10 },
      { id: 'contributingGuide', label: 'Contributing guide', weight: 5 },
      { id: 'changelog', label: 'Changelog', weight: 5 },
      { id: 'apiDocumentation', label: 'API documentation', weight: 10 },
    ],
  },
  {
    id: 'dependencies',
    label: 'Dependencies',
    weight: 20,
    checks: [
      { id: 'manifestCoverage', label: 'Dependency manifests', weight: 20 },
      { id: 'lockfileCoverage', label: 'Lockfile coverage', weight: 25 },
      { id: 'versionConsistency', label: 'Manifest and lockfile consistency', weight: 25 },
      { id: 'verifiedFreshness', label: 'Verified version freshness', weight: 15 },
      { id: 'verifiedAdvisories', label: 'Verified vulnerability advisories', weight: 15 },
    ],
  },
  {
    id: 'security',
    label: 'Security',
    weight: 25,
    checks: [
      { id: 'dependencyAdvisories', label: 'Dependency advisories', weight: 35 },
      { id: 'secretIndicators', label: 'Secret indicators', weight: 30 },
      { id: 'workflowPermissions', label: 'Workflow permissions', weight: 15 },
      { id: 'securityPolicy', label: 'Security policy', weight: 10 },
      { id: 'sensitiveConfiguration', label: 'Sensitive configuration', weight: 10 },
    ],
  },
  {
    id: 'maintenance',
    label: 'Maintenance',
    weight: 15,
    checks: [
      { id: 'pushRecency', label: 'Push recency', weight: 40 },
      { id: 'recentCommitActivity', label: 'Recent commit activity', weight: 30 },
      { id: 'releaseActivity', label: 'Release activity', weight: 15 },
      { id: 'automatedMaintenance', label: 'Automated maintenance', weight: 15 },
    ],
  },
  {
    id: 'codeQuality',
    label: 'Code Quality',
    weight: 20,
    checks: [
      { id: 'testConfiguration', label: 'Test configuration', weight: 40 },
      { id: 'lintFormatTypeChecks', label: 'Lint, format, and type checks', weight: 35 },
      { id: 'ciVerification', label: 'CI verification', weight: 25 },
    ],
  },
];

const CHECK_STATUSES = new Set(['observed', 'unavailable', 'not-applicable']);
const EVIDENCE_STATUSES = new Set(['observed']);
const CONFIDENCE_THRESHOLD_HIGH = 80;
const CONFIDENCE_THRESHOLD_MEDIUM = 50;
const INSUFFICIENT_COVERAGE_THRESHOLD = 50;

function roundPercentage(value) {
  return Math.round(value * 10) / 10;
}

function scoreStatus(score) {
  if (score >= 90) return 'excellent';
  if (score >= 75) return 'good';
  if (score >= 60) return 'moderate';
  if (score >= 40) return 'needs-improvement';
  return 'poor';
}

function confidenceStatus(coverage, hasScore) {
  if (!hasScore) return 'insufficient';
  if (coverage >= CONFIDENCE_THRESHOLD_HIGH) return 'high';
  if (coverage >= CONFIDENCE_THRESHOLD_MEDIUM) return 'medium';
  return 'low';
}

function validateInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('Health score input must be an object.');
  }
  if (!input.checks || typeof input.checks !== 'object' || Array.isArray(input.checks)) {
    throw new TypeError('Health score checks must be an object.');
  }

  const categoryIds = new Set(CATEGORY_RUBRIC.map((category) => category.id));
  for (const [categoryId, categoryChecks] of Object.entries(input.checks)) {
    if (!categoryIds.has(categoryId)) {
      throw new TypeError(`Unknown health score category: ${categoryId}.`);
    }
    if (!categoryChecks || typeof categoryChecks !== 'object' || Array.isArray(categoryChecks)) {
      throw new TypeError(`Checks for ${categoryId} must be an object.`);
    }
    const category = CATEGORY_RUBRIC.find((item) => item.id === categoryId);
    const checkIds = new Set(category.checks.map((check) => check.id));
    for (const checkId of Object.keys(categoryChecks)) {
      if (!checkIds.has(checkId)) {
        throw new TypeError(`Unknown ${categoryId} check: ${checkId}.`);
      }
    }
  }
}

function normalizeEvidence(evidence, categoryId, checkId) {
  if (!Array.isArray(evidence) || evidence.length === 0) {
    throw new TypeError(
      `Observed check ${categoryId}.${checkId} requires evidence.`,
    );
  }

  return evidence.map((item) => {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.source !== 'string' ||
      !item.source.trim() ||
      (item.path !== undefined && item.path !== null && typeof item.path !== 'string')
    ) {
      throw new TypeError(
        `Evidence for ${categoryId}.${checkId} must contain a source and an optional path.`,
      );
    }
    return {
      source: item.source.trim(),
      path: item.path || null,
    };
  });
}

function normalizeCheckResult(result, categoryId, check) {
  if (result === undefined) {
    return { status: 'unavailable', score: null, evidence: [] };
  }
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new TypeError(`Result for ${categoryId}.${check.id} must be an object.`);
  }

  const status = result.status || 'unavailable';
  if (!CHECK_STATUSES.has(status)) {
    throw new TypeError(`Invalid status for ${categoryId}.${check.id}.`);
  }

  if (!EVIDENCE_STATUSES.has(status)) {
    return { status, score: null, evidence: [] };
  }
  if (!Number.isFinite(result.score) || result.score < 0 || result.score > 100) {
    throw new RangeError(`Score for ${categoryId}.${check.id} must be between 0 and 100.`);
  }

  return {
    status,
    score: result.score,
    evidence: normalizeEvidence(result.evidence, categoryId, check.id),
  };
}

function calculateCategory(category, providedChecks) {
  const checks = category.checks.map((definition) => ({
    ...definition,
    ...normalizeCheckResult(
      providedChecks[definition.id],
      category.id,
      definition,
    ),
  }));
  const observedChecks = checks.filter((check) => check.status === 'observed');
  const applicableChecks = checks.filter((check) => check.status !== 'not-applicable');
  const observedWeight = observedChecks.reduce((total, check) => total + check.weight, 0);
  const applicableWeight = applicableChecks.reduce((total, check) => total + check.weight, 0);
  const weightedPoints = observedChecks.reduce(
    (total, check) => total + check.score * check.weight,
    0,
  );
  const score = observedWeight > 0
    ? Math.round(weightedPoints / observedWeight)
    : null;
  const coverage = applicableWeight > 0
    ? roundPercentage((observedWeight / applicableWeight) * 100)
    : null;

  return {
    id: category.id,
    label: category.label,
    weight: category.weight,
    score,
    status: score === null
      ? applicableWeight === 0
        ? 'not-applicable'
        : 'unavailable'
      : coverage < INSUFFICIENT_COVERAGE_THRESHOLD
        ? 'insufficient-evidence'
        : scoreStatus(score),
    coverage,
    checks,
  };
}

export function assessRepositoryHealthScore(input) {
  validateInput(input);
  const categories = CATEGORY_RUBRIC.map((category) =>
    calculateCategory(category, input.checks[category.id] || {}));
  const applicableCategoryWeight = categories.reduce(
    (total, category) => total + category.weight * (
      category.checks
        .filter((check) => check.status !== 'not-applicable')
        .reduce((checkWeight, check) => checkWeight + check.weight, 0) / 100
    ),
    0,
  );
  const observedCategoryWeight = categories.reduce(
    (total, category) => total + category.weight * (
      category.checks
        .filter((check) => check.status === 'observed')
        .reduce((checkWeight, check) => checkWeight + check.weight, 0) / 100
    ),
    0,
  );
  const coverage = applicableCategoryWeight > 0
    ? roundPercentage((observedCategoryWeight / applicableCategoryWeight) * 100)
    : 0;
  const scoreWeight = categories.reduce(
    (total, category) => total + category.weight * (
      category.coverage === null ? 0 : category.coverage / 100
    ),
    0,
  );
  const weightedScore = categories.reduce(
    (total, category) => total + category.weight *
      (category.coverage === null ? 0 : category.coverage / 100) *
      (category.score ?? 0),
    0,
  );
  const score = scoreWeight > 0 ? Math.round(weightedScore / scoreWeight) : null;
  const confidence = confidenceStatus(coverage, score !== null);
  const status = score === null || coverage < INSUFFICIENT_COVERAGE_THRESHOLD
    ? 'insufficient-evidence'
    : scoreStatus(score);

  return {
    score,
    status,
    coverage,
    confidence,
    categories,
    methodology: {
      version: 1,
      weights: Object.fromEntries(
        CATEGORY_RUBRIC.map(({ id, weight }) => [id, weight]),
      ),
      insufficientCoverageThreshold: INSUFFICIENT_COVERAGE_THRESHOLD,
    },
  };
}
