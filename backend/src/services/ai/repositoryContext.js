import HttpError from '../../utils/HttpError.js';
import { analyzeRepository } from '../analysis/repositoryAnalysisService.js';
import { getRepositoryTree, getRepositoryFile } from '../githubService.js';
import {
  isSupportedRepositoryFilePath,
  isValidRepositoryFilePath,
  MAX_CHAT_SOURCE_FILES,
  MAX_TOTAL_SOURCE_BYTES,
  redactSourceSecrets,
} from './sourceFile.js';

const BASE_CONTEXT_TTL_MS = 3 * 60 * 1000;
const FILE_CONTEXT_TTL_MS = 60 * 1000;
const MAX_BASE_CONTEXTS = 40;
const MAX_CACHED_FILES = 40;
const MAX_CONTEXT_CHARS = 48_000;
const CONFIG_FILE_NAMES = new Set([
  '.babelrc', '.dockerignore', '.editorconfig', '.eslintrc', '.gitignore',
  '.npmrc', '.nvmrc', '.prettierrc', 'cargo.toml', 'composer.json',
  'dockerfile', 'go.mod', 'makefile', 'package.json', 'pyproject.toml',
  'requirements.txt', 'tsconfig.json', 'vite.config.js', 'vite.config.ts',
]);
const CONFIG_FILE_PATTERN = /^(?:eslint|prettier|babel|postcss|vite|next|jest|vitest|playwright|webpack|rollup|tailwind|storybook|nodemon|nuxt|svelte|astro|angular)\.config\./i;
const TYPESCRIPT_CONFIG_PATTERN = /^tsconfig(?:\..+)?\.json$/i;

function cacheKey(owner, repository) {
  return `${owner.toLowerCase()}/${repository.toLowerCase()}`;
}

function remember(cache, key, value, maxEntries, ttl) {
  if (cache.size >= maxEntries && !cache.has(key)) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttl });
}

function readCache(cache, key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}

function pickRecentCommits(commits) {
  return (commits?.recentCommits || []).slice(0, 5).map((commit) => ({
    path: commit.sha ? `commit ${commit.sha.slice(0, 8)}` : null,
    date: commit.date,
    author: commit.authorUsername || commit.authorName || null,
    message: commit.message?.slice(0, 240) || null,
  }));
}

function buildAnalysisSummary(analysis) {
  return {
    languageDistribution: analysis.languages?.distribution?.slice(0, 12).map((item) => ({
      name: item.name,
      bytes: item.bytes,
      percentage: item.percentage,
    })) ?? null,
    contributorStatistics: analysis.contributors
      ? {
          totalContributorsReturned: analysis.contributors.totalContributorsReturned,
          knownContributionTotal: analysis.contributors.knownContributionTotal,
          sampleScope: analysis.contributors.sampleScope,
          topContributors: analysis.contributors.topContributors?.slice(0, 5).map((item) => ({
            username: item.username,
            contributions: item.contributions,
          })),
        }
      : null,
    recentCommits: pickRecentCommits(analysis.commits),
    healthObservations: analysis.health?.observations?.slice(0, 10).map((item) => ({
      category: item.category,
      title: item.title,
      message: item.message,
      evidence: item.evidence,
    })) ?? null,
    technologies: analysis.technologyStack?.slice(0, 30).map((item) => ({
      name: item.name,
      category: item.category,
      evidence: item.evidence,
    })) ?? [],
    repositoryStructure: analysis.structure
      ? {
          rootDirectories: analysis.structure.rootDirectories?.slice(0, 40).map((item) => item.name),
          importantFiles: analysis.structure.importantFiles?.slice(0, 40),
          scope: analysis.structure.scope,
        }
      : null,
    unavailableSections: analysis.unavailableSections?.map(({ section, message }) => ({
      section,
      message,
    })) ?? [],
  };
}

function buildArchitectureSummary(tree) {
  if (!tree) {
    return {
      available: false,
      message: 'The GitHub architecture tree could not be loaded for this request.',
    };
  }

  const entries = tree.entries || [];
  const configurations = entries
    .filter((entry) => entry.type === 'file' &&
      (CONFIG_FILE_NAMES.has(entry.name.toLowerCase()) ||
        CONFIG_FILE_PATTERN.test(entry.name) ||
        TYPESCRIPT_CONFIG_PATTERN.test(entry.name)))
    .slice(0, 60)
    .map(({ path, size, htmlUrl }) => ({
      path,
      size,
      ...(htmlUrl ? { htmlUrl } : {}),
    }));
  const relationships = entries
    .filter((entry) => entry.type !== 'directory' && entry.path.includes('/'))
    .slice(0, 100)
    .map((entry) => ({
      parentDirectory: entry.path.slice(0, entry.path.lastIndexOf('/')),
      contains: entry.path,
    }));

  return {
    available: true,
    root: tree.entries?.filter((entry) => !entry.path.includes('/'))
      .slice(0, 80).map(({ path, type, htmlUrl }) => ({
        path,
        type,
        ...(htmlUrl ? { htmlUrl } : {}),
      })) ?? [],
    importantDirectories: entries
      .filter((entry) => entry.type === 'directory')
      .slice(0, 40)
      .map(({ path }) => path),
    configurationFiles: configurations,
    containmentRelationships: relationships,
    truncated: Boolean(tree.truncated),
    truncationReasons: tree.truncationReasons || [],
  };
}

function buildBaseContext(analysis, tree) {
  const repository = analysis.repository;
  return redactContextValues({
    repositoryMetadata: {
      name: repository.name,
      owner: repository.owner?.username,
      fullName: repository.fullName,
      description: repository.description,
      primaryLanguage: repository.primaryLanguage,
      stars: repository.stars,
      forks: repository.forks,
      defaultBranch: repository.defaultBranch,
      size: repository.size,
      license: repository.license,
    },
    repositoryAnalysis: buildAnalysisSummary(analysis),
    architecture: buildArchitectureSummary(tree),
  });
}

function withNumberedLines(file) {
  return {
    path: file.path,
    sizeBytes: file.size,
    htmlUrl: file.htmlUrl,
    content: file.content.split(/\r?\n/).map((line, index) =>
      `${String(index + 1).padStart(4, ' ')} | ${line}`).join('\n'),
  };
}

function redactContextValues(value) {
  if (typeof value === 'string') return redactSourceSecrets(value);
  if (Array.isArray(value)) return value.map(redactContextValues);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, redactContextValues(item)]),
    );
  }
  return value;
}

export function createRepositoryContextBuilder({
  loadAnalysis = analyzeRepository,
  loadTree = getRepositoryTree,
  loadFile = getRepositoryFile,
} = {}) {
  const baseCache = new Map();
  const fileCache = new Map();

  async function loadBaseContext(owner, repository) {
    const key = cacheKey(owner, repository);
    const cached = readCache(baseCache, key);
    if (cached) return cached;

    const [analysis, tree] = await Promise.all([
      loadAnalysis(owner, repository),
      Promise.resolve().then(() => loadTree(owner, repository)).catch(() => null),
    ]);

    const context = buildBaseContext(analysis, tree);
    remember(baseCache, key, context, MAX_BASE_CONTEXTS, BASE_CONTEXT_TTL_MS);
    return context;
  }

  async function loadFileContext(owner, repository, path) {
    if (!isValidRepositoryFilePath(path)) {
      throw new HttpError(400, 'Enter a valid path to a repository file.');
    }
    if (!isSupportedRepositoryFilePath(path)) {
      throw new HttpError(415, 'This file type is not supported for AI explanations.');
    }

    const key = `${cacheKey(owner, repository)}:${path}`;
    const cached = readCache(fileCache, key);
    if (cached) return cached;

    const file = await loadFile(owner, repository, path);
    remember(fileCache, key, file, MAX_CACHED_FILES, FILE_CONTEXT_TTL_MS);
    return file;
  }

  return {
    async build({ owner, repository, filePaths = [] }) {
      if (!Array.isArray(filePaths) || filePaths.length > MAX_CHAT_SOURCE_FILES) {
        throw new HttpError(
          400,
          `Select no more than ${MAX_CHAT_SOURCE_FILES} source files per question.`,
        );
      }

      const uniquePaths = [...new Set(filePaths)];
      const [baseContext, files] = await Promise.all([
        loadBaseContext(owner, repository),
        Promise.all(uniquePaths.map((path) => loadFileContext(owner, repository, path))),
      ]);
      const totalSourceBytes = files.reduce((total, file) => total + file.size, 0);
      if (totalSourceBytes > MAX_TOTAL_SOURCE_BYTES) {
        throw new HttpError(413, 'Selected files exceed the total AI context size limit.');
      }

      const context = redactContextValues({
        ...baseContext,
        selectedSourceFiles: files.map(withNumberedLines),
      });
      if (JSON.stringify(context).length > MAX_CONTEXT_CHARS) {
        throw new HttpError(413, 'Repository context exceeds the AI request size limit.');
      }
      return context;
    },
    clearCache() {
      baseCache.clear();
      fileCache.clear();
    },
  };
}

const repositoryContextBuilder = createRepositoryContextBuilder();
export const buildRepositoryContext = (...args) => repositoryContextBuilder.build(...args);
export const clearRepositoryContextCache = () => repositoryContextBuilder.clearCache();
