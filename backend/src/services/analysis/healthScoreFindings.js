const FINDING_DEFINITIONS = {
  'documentation.readmeQuality': {
    title: (check) => check.evidence.some((item) => item.path)
      ? 'README content could be more complete'
      : 'README was not found',
    description: (check) => check.evidence.some((item) => item.path)
      ? `The README received a quality score of ${check.score}/100 based on its detected structure and guidance signals.`
      : 'No supported README file was found in the available repository tree.',
    recommendation: (check) => check.evidence.some((item) => item.path)
      ? 'Add a concise project overview, clear sections, and the setup or usage guidance that readers need.'
      : 'Add a README with a project overview and practical setup and usage guidance.',
    severity: 'low',
  },
  'documentation.setupInstructions': {
    title: (check) => check.score === 50
      ? 'README setup or usage guidance is incomplete'
      : 'README setup and usage guidance is missing',
    description: (check) => check.score === 50
      ? 'The README contains a setup or usage signal, but the assessment could not find both.'
      : 'The README does not contain recognizable installation, setup, or usage guidance.',
    recommendation: 'Document how to install or configure the project and how to run or use it.',
    severity: 'low',
  },
  'documentation.repositoryDescription': {
    title: 'Repository description is missing',
    description: 'GitHub repository metadata does not include a project description.',
    recommendation: 'Add a short repository description explaining the project purpose.',
    severity: 'informational',
  },
  'documentation.license': {
    title: 'No license was detected',
    description: 'Neither GitHub license metadata nor a supported license file was found.',
    recommendation: 'Add a license that matches the project owner’s intended usage and distribution terms.',
    severity: 'medium',
  },
  'documentation.contributingGuide': {
    title: 'Contributing guidance was not found',
    description: 'No supported contributing guide was detected in the repository tree.',
    recommendation: 'If outside contributions are expected, document how to propose and validate changes.',
    severity: 'informational',
  },
  'documentation.changelog': {
    title: 'A changelog was not found',
    description: 'No supported changelog or change-history file was detected.',
    recommendation: 'If users need to track changes, publish concise release notes or maintain a changelog.',
    severity: 'informational',
  },
  'documentation.apiDocumentation': {
    title: 'API documentation was not detected',
    description: 'The repository shows API-related signals, but no supported API documentation file was found.',
    recommendation: 'Document the public API or provide an OpenAPI/Swagger specification for the detected API surface.',
    severity: 'low',
  },
  'dependencies.manifestCoverage': {
    title: 'No supported dependency manifest was found',
    description: 'No dependency manifest from the ecosystems supported by this assessment was detected.',
    recommendation: 'If the project uses third-party packages, add and maintain a manifest for its package ecosystem.',
    severity: 'informational',
  },
  'dependencies.lockfileCoverage': {
    title: (check) => check.score === 0
      ? 'No matching dependency lockfile was found'
      : 'Some dependency manifests lack a matching lockfile',
    description: (check) => `Lockfile coverage is ${check.score}%; lockfiles help make dependency resolution reproducible.`,
    recommendation: 'Commit a lockfile beside each supported dependency manifest and keep it synchronized.',
    severity: 'medium',
  },
  'security.workflowPermissions': {
    title: (check) => check.score === 0
      ? 'A workflow requests write-all permissions'
      : check.score <= 40
        ? 'A workflow requests write permissions'
        : check.score === 50
          ? 'Workflow token permissions are not explicit'
          : 'Workflow permissions could not be fully classified',
    description: (check) => check.score === 0
      ? 'A GitHub Actions workflow declares write-all permissions, which grants broader token access than a scoped permission list.'
      : check.score <= 40
        ? 'A GitHub Actions workflow declares write access. Review whether each permission is required.'
        : check.score === 50
          ? 'At least one workflow does not declare explicit token permissions; effective defaults depend on repository settings.'
          : 'The workflow permission declaration did not match the assessment’s read/write patterns.',
    recommendation: 'Declare only the minimum required GitHub Actions token permissions at workflow or job scope.',
    severity: (check) => check.score <= 40
      ? 'high'
      : check.score === 50
        ? 'medium'
        : 'low',
  },
  'security.securityPolicy': {
    title: 'Security policy was not found',
    description: 'No supported SECURITY.md policy file was detected.',
    recommendation: 'Add a security policy describing how to report vulnerabilities and how reports are handled.',
    severity: 'medium',
  },
  'security.sensitiveConfiguration': {
    title: 'Sensitive-looking file path detected',
    description: 'A tracked path resembles a credential or sensitive configuration filename. This is a filename-only signal; file contents were not inspected for secrets.',
    recommendation: 'Review the file and remove it from version control if it contains credentials or private keys; rotate any exposed credentials.',
    severity: 'medium',
    certainty: 'potential',
  },
  'maintenance.recentCommitActivity': {
    title: (check) => check.score === 60
      ? 'No recent commit activity was detected'
      : 'No commit was detected in the last 30 days',
    description: (check) => check.score === 60
      ? 'The latest retrieved commit is more than 180 days old. A quiet repository is not necessarily abandoned.'
      : 'The latest retrieved commit is between 31 and 180 days old. This signal alone does not imply the project is unhealthy.',
    recommendation: 'Confirm whether this activity level is expected for the project; update maintenance notes if its status has changed.',
    severity: 'informational',
  },
  'maintenance.automatedMaintenance': {
    title: 'Automated dependency maintenance was not detected',
    description: 'No supported Dependabot or Renovate configuration was found in the available repository tree.',
    recommendation: 'If automated dependency updates suit this project, configure Dependabot or Renovate.',
    severity: 'low',
  },
  'codeQuality.testConfiguration': {
    title: 'Test files or test configuration were not detected',
    description: 'No supported test file or test framework configuration was found.',
    recommendation: 'Add focused automated tests for important project behavior and run them consistently.',
    severity: 'medium',
  },
  'codeQuality.lintFormatTypeChecks': {
    title: (check) => check.score === 0
      ? 'Lint, formatting, or type-check configuration was not detected'
      : 'Some code-quality tooling is not configured',
    description: (check) => `Detected lint, format, and type-check signals cover ${check.score}% of this assessment check.`,
    recommendation: 'Configure appropriate linting, formatting, and type-checking tools for the project language.',
    severity: (check) => check.score === 0 ? 'medium' : 'low',
  },
  'codeQuality.ciVerification': {
    title: 'CI test or build verification was not detected',
    description: 'No supported GitHub Actions workflow with a recognizable test, build, or lint command was found.',
    recommendation: 'Add a CI workflow that runs the project’s relevant tests or build checks on changes.',
    severity: 'medium',
  },
};

const UNAVAILABLE_REASONS = {
  'dependencies.versionConsistency': 'The current assessment does not compare manifest and lockfile contents.',
  'dependencies.verifiedFreshness': 'The current assessment does not query package registries for current versions.',
  'dependencies.verifiedAdvisories': 'The current assessment does not verify dependency advisories.',
  'security.dependencyAdvisories': 'The current assessment does not retrieve Dependabot or other verified vulnerability advisory data.',
  'security.secretIndicators': 'The current assessment does not scan repository contents for secret values.',
  'maintenance.releaseActivity': 'GitHub release metadata is not included in the current assessment.',
};

const SEVERITY_ORDER = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  informational: 4,
};

function definitionValue(value, check) {
  return typeof value === 'function' ? value(check) : value;
}

function getEvidencePath(evidence) {
  return evidence.find((item) => item.path)?.path || null;
}

function buildFinding(category, check) {
  if (check.status !== 'observed' || check.score === 100) return null;
  const key = `${category.id}.${check.id}`;
  const definition = FINDING_DEFINITIONS[key];
  if (!definition) return null;

  return {
    id: key,
    title: definitionValue(definition.title, check),
    category: category.label,
    severity: definitionValue(definition.severity, check),
    certainty: definition.certainty || 'observed',
    description: definitionValue(definition.description, check),
    evidence: check.evidence,
    path: getEvidencePath(check.evidence),
    recommendation: definitionValue(definition.recommendation, check),
  };
}

function buildUnavailableChecks(categories) {
  return categories.flatMap((category) => category.checks
    .filter((check) => check.status === 'unavailable')
    .map((check) => ({
      id: `${category.id}.${check.id}`,
      category: category.label,
      label: check.label,
      reason: UNAVAILABLE_REASONS[`${category.id}.${check.id}`] ||
        'Required repository evidence was unavailable or incomplete.',
    })));
}

export function buildHealthScoreFindings(categories) {
  const findings = categories
    .flatMap((category) => category.checks
      .map((check) => buildFinding(category, check))
      .filter(Boolean))
    .filter((finding) => !(
      finding.id === 'documentation.setupInstructions' &&
      finding.evidence.every((item) => !item.path) &&
      categories.find((category) => category.id === 'documentation')
        ?.checks.find((check) => check.id === 'readmeQuality')?.score === 0
    ))
    .sort((left, right) =>
      SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity] ||
      left.category.localeCompare(right.category) ||
      left.title.localeCompare(right.title));
  const recommendations = findings.map((finding) => ({
    id: `recommendation:${finding.id}`,
    findingId: finding.id,
    title: finding.recommendation,
    category: finding.category,
    severity: finding.severity,
    description: `Addresses: ${finding.title}`,
    evidence: finding.evidence,
  }));

  return {
    findings,
    recommendations,
    unavailableChecks: buildUnavailableChecks(categories),
  };
}
