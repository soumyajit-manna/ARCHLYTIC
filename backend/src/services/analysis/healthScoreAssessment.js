import { assessRepositoryHealthScore } from './healthScoreAnalysis.js';
import { buildHealthScoreFindings } from './healthScoreFindings.js';

const TREE_SOURCE = 'GitHub repository tree';
const FILE_SOURCE = 'GitHub repository file';
const METADATA_SOURCE = 'GitHub repository metadata';
const COMMIT_SOURCE = 'GitHub commits API';

const MANIFEST_LOCKFILES = new Map([
  ['package.json', ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']],
  ['pyproject.toml', ['poetry.lock', 'pdm.lock', 'uv.lock', 'pipfile.lock']],
  ['requirements.txt', ['requirements.lock', 'pipfile.lock']],
  ['pipfile', ['pipfile.lock']],
  ['cargo.toml', ['cargo.lock']],
  ['go.mod', ['go.sum']],
  ['composer.json', ['composer.lock']],
  ['gemfile', ['gemfile.lock']],
  ['pom.xml', ['gradle.lockfile']],
  ['build.gradle', ['gradle.lockfile']],
  ['build.gradle.kts', ['gradle.lockfile']],
]);

function observed(score, source, path = null) {
  return { status: 'observed', score, evidence: [{ source, path }] };
}

function unavailable() {
  return { status: 'unavailable' };
}

function notApplicable() {
  return { status: 'not-applicable' };
}

function basename(path) {
  return path.slice(path.lastIndexOf('/') + 1).toLowerCase();
}

function directory(path) {
  const separator = path.lastIndexOf('/');
  return separator === -1 ? '' : path.slice(0, separator);
}

function isPathAvailable(path, treeComplete) {
  return path
    ? 'present'
    : treeComplete
      ? 'absent'
      : 'unknown';
}

function filePresenceCheck(paths, treeComplete) {
  const path = paths[0];
  const availability = isPathAvailable(path, treeComplete);
  if (availability === 'present') return observed(100, TREE_SOURCE, path);
  if (availability === 'absent') return observed(0, TREE_SOURCE);
  return unavailable();
}

function getRecencyScore(value, now) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  const daysAgo = Math.max(0, Math.floor((now.getTime() - timestamp) / 86400000));
  if (daysAgo <= 30) return 100;
  if (daysAgo <= 180) return 80;
  return 60;
}

function scoreReadme(content) {
  const headings = [...content.matchAll(/^#{1,6}\s+\S.+$/gm)].length;
  const hasTitle = /^#\s+\S/m.test(content);
  const hasDescription = content
    .split(/\r?\n/)
    .some((line) => line.trim().length >= 40 && !line.trim().startsWith('#'));
  const hasInstall = /\b(install(?:ation)?|getting started|setup)\b/i.test(content);
  const hasUsage = /\b(usage|how to use|examples?)\b/i.test(content);
  return Math.min(
    100,
    (hasTitle ? 20 : 0) +
      (hasDescription ? 20 : 0) +
      (hasInstall ? 20 : 0) +
      (hasUsage ? 20 : 0) +
      (headings >= 3 ? 20 : headings >= 2 ? 10 : 0),
  );
}

function scoreWorkflowPermissions(content) {
  const lines = content
    .split(/\r?\n/)
    .filter((line) => !/^\s*#/.test(line));
  let hasPermissions = false;
  let hasReadPermission = false;
  let hasUnknownPermission = false;
  for (let index = 0; index < lines.length; index += 1) {
    const permissionMatch = /^(\s*)(?:-\s*)?permissions\s*:\s*(.*)$/i.exec(lines[index]);
    if (!permissionMatch) continue;
    hasPermissions = true;
    const inlineValue = permissionMatch[2].trim();
    if (/^write-all$/i.test(inlineValue)) return 0;
    if (/^read-all$/i.test(inlineValue)) {
      hasReadPermission = true;
      continue;
    }

    const baseIndent = permissionMatch[1].length;
    const values = inlineValue ? [inlineValue] : [];
    for (let childIndex = index + 1; childIndex < lines.length; childIndex += 1) {
      const line = lines[childIndex];
      if (!line.trim()) continue;
      if (line.match(/^\s*/)[0].length <= baseIndent) break;
      values.push(line);
    }
    const permissionText = values.join('\n');
    if (/\bwrite\b/i.test(permissionText)) return 40;
    if (/\bread\b/i.test(permissionText)) hasReadPermission = true;
    else hasUnknownPermission = true;
  }
  if (!hasPermissions) return 50;
  return hasReadPermission && !hasUnknownPermission ? 100 : 60;
}

function workflowCommands(content) {
  const lines = content.split(/\r?\n/);
  const commands = [];
  for (let index = 0; index < lines.length; index += 1) {
    const runMatch = /^(\s*)(?:-\s*)?run\s*:\s*(.*)$/i.exec(lines[index]);
    if (!runMatch) continue;
    const baseIndent = runMatch[1].length;
    const parts = runMatch[2] ? [runMatch[2]] : [];
    for (let childIndex = index + 1; childIndex < lines.length; childIndex += 1) {
      const line = lines[childIndex];
      if (!line.trim()) continue;
      if (line.match(/^\s*/)[0].length <= baseIndent) break;
      parts.push(line);
    }
    commands.push(parts.join('\n'));
  }
  return commands;
}

function buildChecks(snapshot, now) {
  const evidence = snapshot.technologyEvidence?.evidence || [];
  const evidencePaths = snapshot.technologyEvidence?.discovery?.evidencePaths || [];
  const fileErrors = snapshot.technologyEvidence?.errors || [];
  const signals = snapshot.technologyEvidence?.healthSignals;
  const hasTechnologyError = snapshot.errors?.some((error) =>
    error.section === 'technologyEvidence');
  const treeAvailable = Boolean(signals) && !hasTechnologyError;
  const treeComplete = treeAvailable && signals.treeTruncated === false;
  const filesByPath = new Map(evidence.map((file) => [
    file.path.toLowerCase(),
    file.content,
  ]));
  const allEvidencePaths = [...new Set([
    ...(signals?.evidencePaths || []),
    ...evidencePaths,
    ...evidence.map((file) => file.path),
  ])].sort((left, right) =>
    Number(Boolean(directory(left))) - Number(Boolean(directory(right))) ||
    left.localeCompare(right));
  const matchingPaths = (predicate) => allEvidencePaths.filter((path) =>
    predicate(path, basename(path)));
  const matchingSignalPaths = (key) => Array.isArray(signals?.[key])
    ? signals[key]
    : [];
  const readFile = (path) => filesByPath.get(path.toLowerCase());
  const erroredPath = (path) => fileErrors.some((error) =>
    error.path.toLowerCase() === path.toLowerCase());
  const firstFileContent = (paths) => paths
    .map((path) => ({ path, content: readFile(path) }))
    .find((item) => typeof item.content === 'string');

  const readmePaths = matchingPaths((path, name) =>
    /^readme(?:\.(?:md|rst|txt))?$/i.test(name));
  const readmeFile = firstFileContent(readmePaths);
  let readmeQuality = unavailable();
  let setupInstructions = unavailable();
  if (readmeFile) {
    readmeQuality = observed(
      scoreReadme(readmeFile.content),
      FILE_SOURCE,
      readmeFile.path,
    );
    const hasInstall = /\b(install(?:ation)?|getting started|setup)\b/i.test(readmeFile.content);
    const hasUsage = /\b(usage|how to use|examples?)\b/i.test(readmeFile.content);
    setupInstructions = observed(
      hasInstall && hasUsage ? 100 : hasInstall || hasUsage ? 50 : 0,
      FILE_SOURCE,
      readmeFile.path,
    );
  } else if (readmePaths.some(erroredPath)) {
    readmeQuality = unavailable();
  } else if (!readmePaths.length && treeComplete) {
    readmeQuality = observed(0, TREE_SOURCE);
    setupInstructions = observed(0, TREE_SOURCE);
  }

  const licensePaths = matchingPaths((path, name) =>
    /^(?:license|licence)(?:\.[^/]+)?$|^copying(?:\.[^/]+)?$/i.test(name));
  const contributingPaths = matchingPaths((path, name) =>
    /^contributing(?:\.[^/]+)?$/i.test(name));
  const changelogPaths = matchingPaths((path, name) =>
    /^(?:changelog|changes|history)(?:\.[^/]+)?$/i.test(name));
  const apiDocumentationPaths = matchingPaths((path, name) =>
    /^(?:openapi|swagger|api)(?:\.[^/]+)?$/i.test(name) ||
    /(?:^|\/)docs\/api(?:\/|$)/i.test(path));

  const manifestNames = new Set([
    ...MANIFEST_LOCKFILES.keys(),
    'requirements.txt',
  ].map((name) => name.toLowerCase()));
  const lockfileNames = new Set([...MANIFEST_LOCKFILES.values()]
    .flat()
    .map((name) => name.toLowerCase()));
  const manifestPaths = matchingPaths((path, name) => manifestNames.has(name));
  const lockfilePaths = matchingPaths((path, name) => lockfileNames.has(name));
  const manifestCoverage = manifestPaths.length
    ? observed(100, TREE_SOURCE, manifestPaths[0])
    : treeComplete
      ? observed(0, TREE_SOURCE)
      : unavailable();
  let lockfileCoverage = notApplicable();
  if (manifestPaths.length) {
    const supportedManifests = manifestPaths.filter((path) =>
      MANIFEST_LOCKFILES.has(basename(path)));
    if (supportedManifests.length) {
      const coveredCount = supportedManifests.filter((manifestPath) => {
      const expectedLockfiles = MANIFEST_LOCKFILES.get(basename(manifestPath));
        return lockfilePaths.some((lockfilePath) =>
          directory(lockfilePath).toLowerCase() === directory(manifestPath).toLowerCase() &&
          expectedLockfiles.includes(basename(lockfilePath)));
      }).length;
      lockfileCoverage = observed(
        Math.round((coveredCount / supportedManifests.length) * 100),
        TREE_SOURCE,
        supportedManifests[0],
      );
    }
  } else if (!treeComplete) {
    lockfileCoverage = unavailable();
  }

  const securityPolicyPaths = matchingPaths((path, name) =>
    /^(?:security|security\.md)$/i.test(name));
  const workflowPaths = matchingSignalPaths('workflowPaths');
  const workflowFiles = workflowPaths.map((path) => ({
    path,
    content: readFile(path),
  }));
  let workflowPermissions = unavailable();
  if (!workflowPaths.length && treeComplete) {
    workflowPermissions = observed(0, TREE_SOURCE);
  } else if (workflowFiles.length && workflowFiles.every((file) =>
    typeof file.content === 'string')) {
    workflowPermissions = observed(
      Math.min(...workflowFiles.map((file) => scoreWorkflowPermissions(file.content))),
      FILE_SOURCE,
      workflowFiles[0].path,
    );
  }

  const sensitivePaths = matchingSignalPaths('sensitiveFilePaths');
  const testPaths = matchingSignalPaths('testPaths');
  const maintenancePaths = matchingSignalPaths('automatedMaintenancePaths');
  const testConfigPaths = matchingPaths((path, name) =>
    /^(?:jest|vitest|pytest|tox|phpunit)\.config\./i.test(name) ||
    /^(?:pytest\.ini|tox\.ini|phpunit\.xml)$/i.test(name));
  const testConfiguration = testPaths.length || testConfigPaths.length
    ? observed(100, TREE_SOURCE, testPaths[0] || testConfigPaths[0])
    : treeComplete
      ? observed(0, TREE_SOURCE)
      : unavailable();

  const configPaths = matchingPaths((path, name) =>
    /^(?:eslint\.config\.|\.eslintrc|prettier\.config\.|\.prettierrc|biome\.json|\.editorconfig|pyrightconfig\.json|mypy\.ini|ruff\.toml|\.flake8|\.pylintrc|tsconfig(?:\.[^/]+)?\.json$)/i.test(name) ||
    name === 'pyproject.toml' ||
    name === 'package.json');
  const configSignals = {
    lint: configPaths.filter((path) =>
      /(?:eslint|biome|ruff|mypy|flake8|pylint)/i.test(basename(path))),
    format: configPaths.filter((path) =>
      /(?:prettier|biome|editorconfig|black|yapf)/i.test(basename(path))),
    types: configPaths.filter((path) =>
      /(?:tsconfig|pyright|mypy)/i.test(basename(path))),
  };
  const signalsFromContents = evidence
    .filter((file) => ['package.json', 'pyproject.toml'].includes(basename(file.path)))
    .filter((file) => {
      const content = file.content.toLowerCase();
      return content.includes('"lint"') ||
        content.includes('"format"') ||
        content.includes('"typecheck"') ||
        content.includes('[tool.ruff]') ||
        content.includes('[tool.black]') ||
        content.includes('[tool.mypy]') ||
        content.includes('[tool.pyright]');
    });
  for (const file of signalsFromContents) {
    const content = file.content.toLowerCase();
    if (content.includes('"lint"') || content.includes('[tool.ruff]') || content.includes('[tool.mypy]')) {
      configSignals.lint.push(file.path);
    }
    if (content.includes('"format"') || content.includes('[tool.black]')) {
      configSignals.format.push(file.path);
    }
    if (content.includes('"typecheck"') || content.includes('[tool.mypy]') || content.includes('[tool.pyright]')) {
      configSignals.types.push(file.path);
    }
  }
  const configEvidencePaths = [...new Set(Object.values(configSignals).flat())];
  const lintFormatTypeChecks = configEvidencePaths.length
    ? observed(
      Math.round(
        (Number(configSignals.lint.length > 0) +
          Number(configSignals.format.length > 0) +
          Number(configSignals.types.length > 0)) / 3 * 100,
      ),
      FILE_SOURCE,
      configEvidencePaths[0],
    )
    : treeComplete
      ? observed(0, TREE_SOURCE)
      : unavailable();

  const readmeText = readmeFile?.content || '';
  const hasApiSignals = /\b(?:api|endpoint|rest api|graphql)\b/i.test(readmeText);

  const commitDates = Array.isArray(snapshot.commits)
    ? snapshot.commits.map((commit) => commit.date).filter(Boolean)
    : null;
  const latestCommitDate = commitDates?.[0] || null;
  const pushScore = getRecencyScore(snapshot.overview?.pushedAt, now);
  const commitScore = latestCommitDate
    ? getRecencyScore(latestCommitDate, now)
    : commitDates?.length === 0
      ? 0
      : null;
  const hasVerifiedCiCommand = workflowFiles.some((file) =>
    typeof file.content === 'string' && workflowCommands(file.content).some((command) =>
      /\b(?:npm|pnpm|yarn)\s+(?:run\s+)?(?:test|build|lint)\b|\bpytest\b|\bgo\s+test\b|\bcargo\s+test\b/i.test(command)));
  const ciVerification = workflowPaths.length && workflowFiles.every((file) =>
    typeof file.content === 'string')
    ? observed(
      hasVerifiedCiCommand ? 100 : 0,
      FILE_SOURCE,
      workflowPaths[0],
    )
    : !workflowPaths.length && treeComplete
      ? observed(0, TREE_SOURCE)
      : unavailable();

  return {
    documentation: {
      readmeQuality,
      setupInstructions,
      repositoryDescription: observed(
        typeof snapshot.overview?.description === 'string' &&
          snapshot.overview.description.trim()
          ? 100
          : 0,
        METADATA_SOURCE,
      ),
      license: snapshot.overview?.license || licensePaths.length
        ? observed(100, snapshot.overview?.license ? METADATA_SOURCE : TREE_SOURCE, licensePaths[0])
        : treeComplete
          ? observed(0, TREE_SOURCE)
          : unavailable(),
      contributingGuide: filePresenceCheck(contributingPaths, treeComplete),
      changelog: filePresenceCheck(changelogPaths, treeComplete),
      apiDocumentation: apiDocumentationPaths.length
        ? observed(100, TREE_SOURCE, apiDocumentationPaths[0])
        : readmePaths.length && !readmeFile
          ? unavailable()
          : hasApiSignals
          ? treeComplete
            ? observed(0, TREE_SOURCE)
            : unavailable()
          : readmeFile
            ? notApplicable()
            : unavailable(),
    },
    dependencies: {
      manifestCoverage,
      lockfileCoverage,
      versionConsistency: unavailable(),
      verifiedFreshness: unavailable(),
      verifiedAdvisories: unavailable(),
    },
    security: {
      dependencyAdvisories: unavailable(),
      secretIndicators: unavailable(),
      workflowPermissions,
      securityPolicy: filePresenceCheck(securityPolicyPaths, treeComplete),
      sensitiveConfiguration: sensitivePaths.length
        ? observed(0, TREE_SOURCE, sensitivePaths[0])
        : treeComplete
          ? observed(100, TREE_SOURCE)
          : unavailable(),
    },
    maintenance: {
      pushRecency: pushScore === null
        ? unavailable()
        : observed(pushScore, METADATA_SOURCE),
      recentCommitActivity: commitScore === null
        ? unavailable()
        : observed(commitScore, COMMIT_SOURCE),
      releaseActivity: unavailable(),
      automatedMaintenance: filePresenceCheck(maintenancePaths, treeComplete),
    },
    codeQuality: {
      testConfiguration,
      lintFormatTypeChecks,
      ciVerification,
    },
  };
}

export function buildRepositoryHealthScore(snapshot, now = new Date()) {
  const assessment = assessRepositoryHealthScore({
    checks: buildChecks(snapshot, now),
  });
  const checks = assessment.categories.flatMap((category) => category.checks);
  const findingData = buildHealthScoreFindings(assessment.categories);
  return {
    ...assessment,
    ...findingData,
    checkCounts: {
      completed: checks.filter((check) => check.status === 'observed').length,
      unavailable: checks.filter((check) => check.status === 'unavailable').length,
      notApplicable: checks.filter((check) => check.status === 'not-applicable').length,
    },
    limitations: [
      'Dependency advisories, package freshness, manifest-lockfile consistency, and release activity are not verified by this assessment.',
      'No source-content secret scan is performed; only sensitive-looking filenames are checked.',
      'Repository evidence may be incomplete when GitHub truncates the recursive tree or a file request fails.',
    ],
  };
}
