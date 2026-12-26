import axios from 'axios';
import HttpError from '../utils/HttpError.js';
import { normalizeGitTreeResponse } from './analysis/architectureTree.js';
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
]);
const MAX_DEPENDENCY_FILE_BYTES = 20 * 1024 * 1024;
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

export async function getRepositoryTree(owner, repository) {
  const rawRepository = await getPublicRepository(owner, repository);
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
  const snapshot = {
    overview: mapRepositoryOverview(rawRepository),
    languages: null,
    contributors: null,
    commits: null,
    contents: null,
    errors: [],
  };
  const sections = [...new Set(requestedSections)]
    .filter((section) => Object.hasOwn(sectionFetchers, section));

  const results = await Promise.all(
    sections.map(async (section) => {
      try {
        return { section, data: await sectionFetchers[section](owner, repository) };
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
