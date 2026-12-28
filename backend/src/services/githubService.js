import axios from 'axios';
import HttpError from '../utils/HttpError.js';
import { normalizeGitTreeResponse } from './analysis/architectureTree.js';
import {
  buildCodebaseStatistics,
  collectCodebaseStatistics,
  LOC_LIMITS,
} from './analysis/locAnalysis.js';
import { decodeGitHubTextFile } from './ai/sourceFile.js';

const GITHUB_API_BASE_URL = 'https://api.github.com';
const GITHUB_API_VERSION = '2022-11-28';
const REQUEST_TIMEOUT_MS = 10000;
const CONTRIBUTORS_PER_PAGE = 100;
const MAX_CONTRIBUTOR_PAGES = 3;
const DEPENDENCY_FILE_NAMES = new Set([
  'package.json',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
]);
const EXCLUDED_DEPENDENCY_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.next',
  'out',
  'vendor',
  'target',
  '.venv',
]);
const TECHNOLOGY_EVIDENCE_FILE_NAMES = new Set([
  'readme',
  'readme.md',
  'readme.rst',
  'license',
  'license.md',
  'licence',
  'licence.md',
  'copying',
  'contributing.md',
  'changelog',
  'changelog.md',
  'changes.md',
  'security.md',
  '.gitignore',
  '.eslintrc',
  '.eslintrc.json',
  '.prettierrc',
  '.editorconfig',
  'ruff.toml',
  'mypy.ini',
  '.flake8',
  '.pylintrc',
  'package.json',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'pipfile',
  'pipfile.lock',
  'requirements.lock',
  'poetry.lock',
  'pdm.lock',
  'uv.lock',
  'requirements.txt',
  'pyproject.toml',
  'gemfile.lock',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'gradle.lockfile',
  'composer.json',
  'composer.lock',
  'gemfile',
  'dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
  'compose.yml',
  'compose.yaml',
  'cargo.toml',
  'cargo.lock',
  'go.mod',
  'go.sum',
  'vercel.json',
  'netlify.toml',
  'render.yaml',
]);
const MAX_TECHNOLOGY_EVIDENCE_FILES = 200;
const MAX_TECHNOLOGY_EVIDENCE_CONCURRENCY = 6;
const MAX_DEPENDENCY_FILE_BYTES = 20 * 1024 * 1024;
const TEST_FILE_PATTERN = /(?:^|\/)(?:test|tests|spec|specs)\/.+|(?:^|\/)[^/]+\.(?:test|spec)\.[^/]+$/i;
const SENSITIVE_FILE_PATTERN = /(?:^|\/)(?:\.env(?:\.[^/]+)?|id_rsa|id_ed25519|credentials(?:\.[^/]+)?|secrets(?:\.[^/]+)?|[^/]+\.(?:pem|p12|pfx|key))$/i;
const AUTOMATED_MAINTENANCE_PATTERN = /(?:^|\/)(?:\.github\/dependabot\.ya?ml|renovate\.json(?:c)?|\.renovaterc(?:\.[^/]+)?|dependabot\.ya?ml)$/i;
const githubClient = axios.create({
  baseURL: GITHUB_API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  maxRedirects: 3,
  beforeRedirect(options) {
    if (
      options.protocol !== 'https:' ||
      options.hostname !== 'api.github.com' ||
      (options.port && options.port !== '443')
    ) {
      throw new Error('GitHub API redirected to an unsupported host.');
    }
  },
  maxContentLength: 20 * 1024 * 1024,
  maxBodyLength: 20 * 1024 * 1024,
  headers: {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': GITHUB_API_VERSION,
    'User-Agent': 'ARCHLYTIC',
  },
});

function getRequestHeaders() {
  const token = process.env.GITHUB_TOKEN?.trim();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function getRetryAfterSeconds(headers) {
  const retryAfterValue = headers['retry-after'];
  const retryAfter = Number(retryAfterValue);
  if (Number.isFinite(retryAfter) && retryAfter >= 0) {
    return Math.ceil(retryAfter);
  }
  if (typeof retryAfterValue === 'string') {
    const retryAt = Date.parse(retryAfterValue);
    if (Number.isFinite(retryAt)) {
      return Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
    }
  }

  const resetTime = Number(headers['x-ratelimit-reset']);
  if (Number.isFinite(resetTime) && resetTime > 0) {
    return Math.max(0, Math.ceil(resetTime - Date.now() / 1000));
  }

  return undefined;
}

function isRateLimitError(status, data, headers) {
  const message = typeof data?.message === 'string' ? data.message.toLowerCase() : '';
  return status === 429 ||
    (status === 403 && (
      headers['x-ratelimit-remaining'] === '0' ||
      Boolean(headers['retry-after']) ||
      message.includes('rate limit')
    ));
}

export function mapGitHubError(error) {
  const status = error.response?.status;
  const data = error.response?.data;
  const headers = error.response?.headers || {};

  if (isRateLimitError(status, data, headers)) {
    return new HttpError(
      429,
      'GitHub API rate limit reached. Try again later.',
      { retryAfterSeconds: getRetryAfterSeconds(headers) },
    );
  }

  if (status === 404) {
    return new HttpError(404, 'Repository not found or not publicly accessible.');
  }

  if (status === 403) {
    return new HttpError(403, 'GitHub denied access to this public repository.');
  }

  if (status === 401) {
    return new HttpError(502, 'GitHub API authentication is temporarily unavailable.');
  }

  if (status && status >= 500) {
    return new HttpError(502, 'GitHub API is temporarily unavailable.');
  }

  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return new HttpError(504, 'GitHub API request timed out. Please try again.');
  }

  return new HttpError(502, 'Unable to reach the GitHub API. Please try again.');
}

async function get(
  path,
  params,
  { emptyRepositoryAllowed = false, notFoundMessage } = {},
) {
  try {
    const response = await githubClient.get(path, {
      params,
      headers: getRequestHeaders(),
    });
    return response.data;
  } catch (error) {
    if (!axios.isAxiosError(error)) {
      throw error;
    }

    const status = error.response?.status;
    const data = error.response?.data;

    if (
      emptyRepositoryAllowed &&
      status === 404 &&
      data?.message === 'This repository is empty.'
    ) {
      return [];
    }
    if (
      emptyRepositoryAllowed &&
      status === 409 &&
      typeof data?.message === 'string' &&
      data.message.toLowerCase().includes('empty')
    ) {
      return [];
    }
    if (status === 404 && notFoundMessage) {
      throw new HttpError(404, notFoundMessage);
    }

    throw mapGitHubError(error);
  }
}

function repositoryPath(owner, repository) {
  return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
}

function requireObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(502, 'GitHub returned an unexpected response.');
  }
  return value;
}

function requireArray(value) {
  if (!Array.isArray(value)) {
    throw new HttpError(502, 'GitHub returned an unexpected response.');
  }
  return value;
}

function requireObjectArray(value) {
  return requireArray(value).map(requireObject);
}

export function isPublicGitHubRepository(repository) {
  return repository?.private === false &&
    (repository.visibility === undefined || repository.visibility === 'public');
}

async function getPublicRepository(owner, repository) {
  const data = requireObject(await get(repositoryPath(owner, repository)));
  if (
    typeof data.name !== 'string' ||
    typeof data.full_name !== 'string' ||
    typeof data.private !== 'boolean'
  ) {
    throw new HttpError(502, 'GitHub returned an unexpected response.');
  }
  if (!isPublicGitHubRepository(data)) {
    throw new HttpError(404, 'Repository not found or not publicly accessible.');
  }
  return data;
}

function mapRepositoryOverview(data) {
  return {
    name: data.name,
    fullName: data.full_name,
    description: data.description ?? null,
    htmlUrl: data.html_url ?? null,
    owner: {
      username: data.owner?.login ?? null,
      avatarUrl: data.owner?.avatar_url ?? null,
      profileUrl: data.owner?.html_url ?? null,
    },
    visibility: data.visibility ?? (data.private ? 'private' : 'public'),
    defaultBranch: data.default_branch ?? null,
    createdAt: data.created_at ?? null,
    updatedAt: data.updated_at ?? null,
    pushedAt: data.pushed_at ?? null,
    stars: Number.isFinite(data.stargazers_count) ? data.stargazers_count : null,
    watchers: Number.isFinite(data.subscribers_count) ? data.subscribers_count : null,
    forks: Number.isFinite(data.forks_count) ? data.forks_count : null,
    openIssues: Number.isFinite(data.open_issues_count) ? data.open_issues_count : null,
    primaryLanguage: data.language ?? null,
    license: data.license
      ? { name: data.license.name ?? null, spdxId: data.license.spdx_id ?? null }
      : null,
    size: Number.isFinite(data.size) ? data.size : null,
  };
}

async function fetchRepositoryLanguages(owner, repository) {
  const data = requireObject(
    await get(`${repositoryPath(owner, repository)}/languages`),
  );
  const languages = {};

  for (const [name, bytes] of Object.entries(data)) {
    if (Number.isFinite(bytes)) {
      languages[name] = bytes;
    }
  }

  return languages;
}

async function fetchRepositoryContributors(owner, repository) {
  const contributors = [];
  let limitReached = false;

  for (let page = 1; page <= MAX_CONTRIBUTOR_PAGES; page += 1) {
    const data = requireObjectArray(
      await get(`${repositoryPath(owner, repository)}/contributors`, {
        per_page: CONTRIBUTORS_PER_PAGE,
        page,
      }),
    );

    contributors.push(
      ...data.map((contributor) => ({
        username: contributor.login ?? null,
        avatarUrl: contributor.avatar_url ?? null,
        profileUrl: contributor.html_url ?? null,
        contributions: Number.isFinite(contributor.contributions)
          ? contributor.contributions
          : null,
      })),
    );

    if (data.length < CONTRIBUTORS_PER_PAGE) {
      break;
    }
    if (page === MAX_CONTRIBUTOR_PAGES) {
      limitReached = true;
    }
  }

  return { contributors, limitReached };
}

async function fetchRepositoryCommits(owner, repository) {
  const data = requireObjectArray(
    await get(
      `${repositoryPath(owner, repository)}/commits`,
      { per_page: 10 },
      { emptyRepositoryAllowed: true },
    ),
  );

  return data.map((item) => ({
    sha: item.sha ?? null,
    message: item.commit?.message ?? null,
    authorName: item.commit?.author?.name ?? item.commit?.committer?.name ?? null,
    authorUsername: item.author?.login ?? null,
    date: item.commit?.author?.date ?? item.commit?.committer?.date ?? null,
    url: item.html_url ?? null,
  }));
}

async function fetchRepositoryContents(owner, repository) {
  const data = requireObjectArray(
    await get(`${repositoryPath(owner, repository)}/contents`, undefined, {
      emptyRepositoryAllowed: true,
    }),
  );

  return data.map((item) => ({
    name: item.name ?? null,
    path: item.path ?? null,
    type: item.type ?? null,
    size: Number.isFinite(item.size) ? item.size : null,
    htmlUrl: item.html_url ?? null,
  }));
}

const sectionFetchers = {
  languages: fetchRepositoryLanguages,
  contributors: fetchRepositoryContributors,
  commits: fetchRepositoryCommits,
  contents: fetchRepositoryContents,
  technologyEvidence: fetchTechnologyEvidence,
  codebaseStatistics: fetchCodebaseStatistics,
};

export async function getRepositoryOverview(owner, repository) {
  return mapRepositoryOverview(await getPublicRepository(owner, repository));
}

export async function getRepositoryLanguages(owner, repository) {
  await getPublicRepository(owner, repository);
  return fetchRepositoryLanguages(owner, repository);
}

export async function getRepositoryContributors(owner, repository) {
  await getPublicRepository(owner, repository);
  return fetchRepositoryContributors(owner, repository);
}

export async function getRepositoryCommits(owner, repository) {
  await getPublicRepository(owner, repository);
  return fetchRepositoryCommits(owner, repository);
}

export async function getRepositoryContents(owner, repository) {
  await getPublicRepository(owner, repository);
  return fetchRepositoryContents(owner, repository);
}

async function fetchTechnologyEvidence(owner, repository, context) {
  const result = await getRepositoryTechnologyEvidence(owner, repository, context);
  return {
    evidence: result.evidence,
    warnings: result.warnings,
    discovery: result.discovery,
    errors: result.errors,
  };
}

async function fetchCodebaseStatistics(owner, repository, context) {
  try {
    const tree = await context.loadTree(owner, repository);
    return await collectCodebaseStatistics({
      discoveredFiles: tree.entries,
      treeComplete: tree.truncated === false,
      loadFile: async (path, { signal } = {}) => {
        const file = await context.loadFile(path, { signal });
        if (file.size > LOC_LIMITS.maxFileBytes) {
          throw new HttpError(413, 'Source file exceeds the LOC file-size limit.');
        }
        return decodeDependencyFile(path, file).content;
      },
    });
  } catch (error) {
    console.error(`[github] LOC collection failed: ${error.name || 'Error'}`);
    return buildCodebaseStatistics({
      discoveredFiles: [],
      fileResults: [],
      discoveryAvailable: false,
      treeComplete: false,
      limitations: [
        error instanceof HttpError
          ? `LOC collection unavailable: ${error.message}`
          : 'LOC collection could not complete because repository file discovery failed.',
      ],
    });
  }
}

export async function getRepositoryFile(owner, repository, path) {
  await getPublicRepository(owner, repository);
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  const data = await get(
    `${repositoryPath(owner, repository)}/contents/${encodedPath}`,
    undefined,
    { notFoundMessage: 'File not found in this repository.' },
  );
  if (Array.isArray(data)) {
    throw new HttpError(400, 'Select a repository file, not a directory.');
  }
  const file = requireObject(data);
  return decodeGitHubTextFile(path, file);
}

function decodeDependencyFile(path, file) {
  if (!file || file.type !== 'file') {
    throw new HttpError(400, 'The dependency file is not a regular file.');
  }
  if (!Number.isInteger(file.size) || file.size < 0) {
    throw new HttpError(502, 'GitHub did not provide a valid dependency file size.');
  }
  if (file.size > MAX_DEPENDENCY_FILE_BYTES) {
    throw new HttpError(413, 'The dependency file exceeds the analysis size limit.');
  }
  if (file.encoding !== 'base64' || typeof file.content !== 'string') {
    throw new HttpError(502, 'GitHub did not return the dependency file as text.');
  }

  const encoded = file.content.replace(/\s/g, '');
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
    throw new HttpError(502, 'GitHub returned an invalid dependency file encoding.');
  }
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > MAX_DEPENDENCY_FILE_BYTES) {
    throw new HttpError(413, 'The dependency file exceeds the analysis size limit.');
  }
  if (bytes.includes(0)) {
    throw new HttpError(415, 'The dependency file is not valid UTF-8 text.');
  }
  const content = bytes.toString('utf8');
  if (!Buffer.from(content, 'utf8').equals(bytes)) {
    throw new HttpError(415, 'The dependency file is not valid UTF-8 text.');
  }

  return {
    path,
    size: bytes.length,
    content,
    htmlUrl: typeof file.html_url === 'string' &&
      file.html_url.startsWith('https://github.com/')
      ? file.html_url
      : null,
  };
}

export async function getRepositoryTechnologyEvidence(
  owner,
  repository,
  {
    loadRepository = getPublicRepository,
    loadTree = getRepositoryTree,
    loadContents,
    loadFile,
  } = {}) {
  await loadRepository(owner, repository);
  const tree = await loadTree(owner, repository);
  const evidence = [];
  const errors = [];
  const warnings = [];
  const files = new Set();

  function isExcludedPath(path) {
    return path.replace(/\\/g, '/').split('/').some((segment) =>
      EXCLUDED_DEPENDENCY_DIRECTORIES.has(segment.toLowerCase()));
  }

  function isEvidencePath(path) {
    if (!path || isExcludedPath(path)) return false;
    const normalized = path.replace(/\\/g, '/');
    const fileName = normalized.split('/').pop().toLowerCase();
    if (
      TECHNOLOGY_EVIDENCE_FILE_NAMES.has(fileName) ||
      /^(?:readme|license|licence|copying|contributing|changelog|changes|history|security)(?:\.[^/]+)?$/.test(fileName)
    ) return true;
    if (
      /^(?:api|openapi|swagger)(?:\.[^/]+)?$/.test(fileName) ||
      /^docs\/api(?:\/|$)/i.test(normalized)
    ) return true;
    if (/^\.github\/workflows\/[^/]+\.(ya?ml)$/.test(normalized)) return true;
    if (/^(?:eslint|prettier|biome|tsconfig|jest|vitest|playwright|pytest|tox|phpunit|vite|next|cypress|tailwind)/.test(fileName)) {
      return /\.(?:js|mjs|cjs|ts|mts|cts|json|ya?ml|toml|ini|xml)$/.test(fileName);
    }
    return /^vite|^next|^jest|^vitest|^playwright|^cypress|^tailwind/.test(fileName) &&
      /\.(?:js|mjs|cjs|ts|mts|cts|json)$/.test(fileName);
  }

  async function fetchEvidenceFile(path) {
    if (files.size >= MAX_TECHNOLOGY_EVIDENCE_FILES) return;
    try {
      const data = loadFile
        ? await loadFile(path)
        : requireObject(
            await get(
              `${repositoryPath(owner, repository)}/contents/${path.split('/').map(encodeURIComponent).join('/')}`,
              undefined,
              { notFoundMessage: 'Technology evidence file not found.' },
            ),
          );
      const decoded = decodeDependencyFile(path, data);
      evidence.push({ path, content: decoded.content });
      files.add(path);
    } catch (error) {
      if (error instanceof HttpError && error.statusCode === 404) return;
      errors.push({
        path,
        statusCode: error instanceof HttpError ? error.statusCode : 502,
        message: error instanceof HttpError
          ? error.message
          : 'The technology evidence file could not be loaded.',
      });
    }
  }

  const paths = tree.entries
    .filter((entry) => entry.type === 'file' && isEvidencePath(entry.path))
    .map((entry) => entry.path)
    .sort((left, right) => {
      const priority = (path) => {
        const fileName = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
        if (path === fileName && /^readme\./.test(fileName)) return 0;
        if (/^\.github\/workflows\//i.test(path)) return 1;
        if (['security.md', 'license', 'license.md', 'licence', 'licence.md'].includes(fileName)) return 2;
        if (['package.json', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'].includes(fileName)) return 3;
        return 4;
      };
      return priority(left) - priority(right) || left.localeCompare(right);
    })
    .slice(0, MAX_TECHNOLOGY_EVIDENCE_FILES);
  const treeFilePaths = tree.entries
    .filter((entry) => entry.type === 'file' && !isExcludedPath(entry.path))
    .map((entry) => entry.path);
  const workflowPaths = treeFilePaths.filter((path) =>
    /^\.github\/workflows\/[^/]+\.(ya?ml)$/i.test(path));
  const healthEvidencePaths = treeFilePaths.filter((path) => isEvidencePath(path));
  const testPaths = treeFilePaths.filter((path) => TEST_FILE_PATTERN.test(path));
  const sensitiveFilePaths = treeFilePaths.filter((path) =>
    SENSITIVE_FILE_PATTERN.test(path) &&
    !/(?:^|\.)(?:example|sample|template)$/i.test(path));
  const automatedMaintenancePaths = treeFilePaths.filter((path) =>
    AUTOMATED_MAINTENANCE_PATTERN.test(path));

  let nextPathIndex = 0;
  await Promise.all(Array.from(
    { length: Math.min(MAX_TECHNOLOGY_EVIDENCE_CONCURRENCY, paths.length) },
    async () => {
      while (nextPathIndex < paths.length) {
        const path = paths[nextPathIndex];
        nextPathIndex += 1;
        await fetchEvidenceFile(path);
      }
    },
  ));

  if (tree.truncated) {
    warnings.push({
      code: 'TREE_TRUNCATED',
      message: 'GitHub recursive tree was truncated; nested technology evidence may be incomplete.',
    });
    const traversedPaths = new Set();
    async function traverseDirectory(path = '') {
      if (traversedPaths.has(path) || evidence.length >= MAX_TECHNOLOGY_EVIDENCE_FILES) return;
      traversedPaths.add(path);
      const directoryEntries = loadContents
        ? await loadContents(path)
        : await get(
            `${repositoryPath(owner, repository)}/contents${path ? `/${path.split('/').map(encodeURIComponent).join('/')}` : ''}`,
          );
      if (!Array.isArray(directoryEntries)) return;
      for (const entry of directoryEntries) {
        if (
          entry?.type === 'dir' &&
          typeof entry.path === 'string' &&
          !isExcludedPath(entry.path)
        ) {
          await traverseDirectory(entry.path);
          continue;
        }
        if (
          entry?.type === 'file' &&
          typeof entry.path === 'string' &&
          isEvidencePath(entry.path) &&
          !files.has(entry.path)
        ) {
          await fetchEvidenceFile(entry.path);
        }
      }
    }
    try {
      await traverseDirectory();
    } catch (error) {
      warnings.push({
        code: 'TRUNCATED_TREE_FALLBACK_FAILED',
        message: error instanceof HttpError
          ? error.message
          : 'Recursive contents fallback could not complete.',
      });
    }
  }

  return {
    evidence,
    errors,
    warnings,
    healthSignals: {
      treeTruncated: tree.truncated,
      evidencePaths: healthEvidencePaths,
      testPaths: testPaths.slice(0, 5),
      workflowPaths,
      sensitiveFilePaths: sensitiveFilePaths.slice(0, 20),
      automatedMaintenancePaths,
    },
    discovery: {
      recursiveTreeUsed: true,
      recursiveTreeTruncated: tree.truncated,
      evidencePaths: paths,
    },
  };
}

export async function getRepositoryDependencyFiles(
  owner,
  repository,
  {
    loadRepository = getPublicRepository,
    loadTree = getRepositoryTree,
    loadContents,
    loadFile,
  } = {},
) {
  const rawRepository = await loadRepository(owner, repository);
  const repositoryOverview = mapRepositoryOverview(rawRepository);
  const files = {};
  const errors = [];
  const discoveryWarnings = [];

  function isExcludedPath(path) {
    return path.split('/').some((segment) =>
      EXCLUDED_DEPENDENCY_DIRECTORIES.has(segment.toLowerCase()));
  }

  function isDependencyFilePath(path) {
    if (!path || isExcludedPath(path)) return false;
    const fileName = path.slice(path.lastIndexOf('/') + 1);
    return DEPENDENCY_FILE_NAMES.has(fileName);
  }

  async function fetchDependencyFile(path) {
    try {
      const data = loadFile
        ? await loadFile(path)
        : requireObject(
            await get(
              `${repositoryPath(owner, repository)}/contents/${path.split('/').map(encodeURIComponent).join('/')}`,
              undefined,
              { notFoundMessage: 'Dependency file not found.' },
            ),
          );
      files[path] = decodeDependencyFile(path, data);
    } catch (error) {
      if (error instanceof HttpError && error.statusCode === 404) {
        return;
      }
      errors.push({
        path,
        statusCode: error instanceof HttpError ? error.statusCode : 502,
        message: error instanceof HttpError
          ? error.message
          : 'The dependency file could not be loaded.',
      });
    }
  }

  const tree = await loadTree(owner, repository);
  const dependencyPaths = tree.entries
    .filter((entry) => entry.type === 'file' && isDependencyFilePath(entry.path))
    .map((entry) => entry.path);

  if (tree.truncated) {
    discoveryWarnings.push({
      code: 'TREE_TRUNCATED',
      message: 'GitHub recursive tree was truncated; nested dependency files may be incomplete.',
    });
  }

  await Promise.all(dependencyPaths.map(fetchDependencyFile));

  if (tree.truncated) {
    const traversedPaths = new Set();
    async function traverseDirectory(path = '') {
      if (traversedPaths.has(path)) return;
      traversedPaths.add(path);
      const directoryEntries = loadContents
        ? await loadContents(path)
        : await get(
            `${repositoryPath(owner, repository)}/contents${path ? `/${path.split('/').map(encodeURIComponent).join('/')}` : ''}`,
          );
      if (!Array.isArray(directoryEntries)) return;
      for (const entry of directoryEntries) {
        if (
          entry?.type === 'dir' &&
          typeof entry.path === 'string' &&
          !isExcludedPath(entry.path)
        ) {
          await traverseDirectory(entry.path);
          continue;
        }
        if (
          entry?.type === 'file' &&
          typeof entry.path === 'string' &&
          isDependencyFilePath(entry.path) &&
          !files[entry.path]
        ) {
          await fetchDependencyFile(entry.path);
        }
      }
    }
    try {
      await traverseDirectory();
    } catch (error) {
      discoveryWarnings.push({
        code: 'TRUNCATED_TREE_FALLBACK_FAILED',
        message: error instanceof HttpError
          ? error.message
          : 'Recursive contents fallback could not complete.',
      });
    }
  }

  if (tree.truncated || (dependencyPaths.length === 0 && Object.keys(files).length === 0)) {
    const rootPaths = [...DEPENDENCY_FILE_NAMES];
    await Promise.all(rootPaths.map(async (path) => {
      if (files[path]) return;
      await fetchDependencyFile(path);
    }));
  }

  return {
    repository: repositoryOverview,
    files,
    errors,
    discoveryWarnings,
    discovery: {
      recursiveTreeUsed: true,
      recursiveTreeTruncated: tree.truncated,
      dependencyPaths,
      fallbackRootPathsUsed: tree.truncated || dependencyPaths.length === 0,
    },
  };
}

export async function getRepositoryTree(owner, repository, { repositoryData } = {}) {
  const rawRepository = repositoryData || await getPublicRepository(owner, repository);
  const overview = mapRepositoryOverview(rawRepository);
  if (!overview.defaultBranch) {
    return normalizeGitTreeResponse({ tree: [] }, { repository: overview });
  }

  const commit = requireObject(
    await get(
      `${repositoryPath(owner, repository)}/commits/${encodeURIComponent(overview.defaultBranch)}`,
    ),
  );
  const commitSha = commit.sha;
  const treeSha = commit.commit?.tree?.sha;
  if (typeof commitSha !== 'string' || typeof treeSha !== 'string') {
    throw new HttpError(502, 'GitHub did not provide the default branch tree.');
  }

  const tree = requireObject(
    await get(`${repositoryPath(owner, repository)}/git/trees/${encodeURIComponent(treeSha)}`, {
      recursive: 1,
    }),
  );
  if (!Array.isArray(tree.tree)) {
    throw new HttpError(502, 'GitHub returned an unexpected repository tree.');
  }

  return normalizeGitTreeResponse(tree, {
    repository: overview,
    defaultBranch: overview.defaultBranch,
    commitSha,
    treeSha,
  });
}

export async function getRepositorySnapshot(
  owner,
  repository,
  requestedSections = Object.keys(sectionFetchers),
) {
  const rawRepository = await getPublicRepository(owner, repository);
  let treePromise;
  const filePromises = new Map();
  const context = {
    loadRepository: async () => rawRepository,
    loadTree: () => {
      if (!treePromise) {
        treePromise = getRepositoryTree(owner, repository, {
          repositoryData: rawRepository,
        });
      }
      return treePromise;
    },
    loadFile: (path) => {
      if (!filePromises.has(path)) {
        const promise = (async () => {
          const tree = await context.loadTree();
          const encodedPath = path.split('/').map(encodeURIComponent).join('/');
          return requireObject(await get(
            `${repositoryPath(owner, repository)}/contents/${encodedPath}`,
            { ref: tree.commitSha },
            { notFoundMessage: 'Repository source file not found.' },
          ));
        })();
        filePromises.set(path, promise);
      }
      return filePromises.get(path);
    },
    loadContents: async (path) => {
      const tree = await context.loadTree();
      const encodedPath = path
        ? `/${path.split('/').map(encodeURIComponent).join('/')}`
        : '';
      return requireArray(await get(
        `${repositoryPath(owner, repository)}/contents${encodedPath}`,
        { ref: tree.commitSha },
      ));
    },
  };
  const snapshot = {
    overview: mapRepositoryOverview(rawRepository),
    languages: null,
    contributors: null,
    commits: null,
    contents: null,
    technologyEvidence: null,
    codebaseStatistics: null,
    errors: [],
  };
  const sections = [...new Set(requestedSections)]
    .filter((section) => Object.hasOwn(sectionFetchers, section));

  const results = await Promise.all(
    sections.map(async (section) => {
      try {
        return {
          section,
          data: await sectionFetchers[section](owner, repository, context),
        };
      } catch (error) {
        if (!(error instanceof HttpError)) {
          console.error(`[github] Unexpected ${section} response failure: ${error.name || 'Error'}`);
        }
        return {
          section,
          error: {
            statusCode: error instanceof HttpError ? error.statusCode : 502,
            message: error instanceof HttpError
              ? error.message
              : 'GitHub API is temporarily unavailable.',
            retryAfterSeconds: error instanceof HttpError
              ? error.retryAfterSeconds
              : undefined,
          },
        };
      }
    }),
  );

  for (const result of results) {
    if (result.error) {
      snapshot.errors.push({ section: result.section, ...result.error });
    } else {
      snapshot[result.section] = result.data;
    }
  }

  return snapshot;
}
