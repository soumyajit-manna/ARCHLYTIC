import HttpError from '../utils/HttpError.js';
import {
  isValidGitHubOwner,
  isValidGitHubRepository,
} from '../utils/githubRepository.js';
import { analyzeRepository } from './analysis/repositoryAnalysisService.js';

const MAX_REPOSITORIES = 3;
const MIN_REPOSITORIES = 2;
const DEFAULT_CONCURRENCY = 2;
const DEFAULT_CACHE_TTL_MS = 90 * 1000;
const MAX_CACHED_ANALYSES = 40;

function repositoryKey({ owner, repo }) {
  return `${owner.toLowerCase()}/${repo.toLowerCase()}`;
}

export function validateComparisonRepositories(repositories) {
  if (!Array.isArray(repositories) ||
      repositories.length < MIN_REPOSITORIES ||
      repositories.length > MAX_REPOSITORIES) {
    throw new HttpError(400, 'Compare between 2 and 3 repositories.');
  }

  const keys = new Set();
  for (const repository of repositories) {
    if (
      !repository ||
      typeof repository !== 'object' ||
      Array.isArray(repository) ||
      !isValidGitHubOwner(repository.owner) ||
      !isValidGitHubRepository(repository.repo)
    ) {
      throw new HttpError(400, 'Each repository must contain a valid owner and repository name.');
    }

    const key = repositoryKey(repository);
    if (keys.has(key)) {
      throw new HttpError(400, 'Duplicate repositories cannot be compared.');
    }
    keys.add(key);
  }
}

export async function mapWithConcurrency(items, concurrency, iteratee) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const requestedConcurrency = Number.isFinite(concurrency) && concurrency > 0
    ? Math.floor(concurrency)
    : 1;
  const workerCount = Math.min(Math.max(1, requestedConcurrency), items.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await iteratee(items[index], index);
      }
    }),
  );
  return results;
}

function getLanguageSet(analysis) {
  if (!Array.isArray(analysis?.languages?.distribution)) return null;
  return new Set(
    analysis.languages.distribution
      .filter((language) => Number.isFinite(language.bytes) && language.bytes > 0)
      .map((language) => language.name),
  );
}

function getTechnologyMap(analysis) {
  if (!Array.isArray(analysis?.technologyStack)) return null;
  return new Map(
    analysis.technologyStack
      .filter((technology) =>
        typeof technology?.name === 'string' &&
        technology.category !== 'language')
      .map((technology) => [technology.name, technology]),
  );
}

function getContributorSet(analysis) {
  if (!Array.isArray(analysis?.contributors?.contributionDistribution)) return null;
  return new Set(
    analysis.contributors.contributionDistribution
      .map((contributor) =>
        typeof contributor.username === 'string' ? contributor.username.trim().toLowerCase() : '')
      .filter(Boolean),
  );
}

function getRootDirectorySet(analysis) {
  if (!Array.isArray(analysis?.structure?.rootDirectories)) return null;
  return new Set(analysis.structure.rootDirectories.map((directory) => directory.name));
}

function intersection(sets) {
  if (sets.length < 2) return [];
  return [...sets[0]].filter((value) => sets.slice(1).every((set) => set.has(value)))
    .sort((left, right) => left.localeCompare(right));
}

function buildUniqueByRepository(entries, getSet) {
  const available = entries
    .filter((entry) => entry.success)
    .map((entry) => ({ entry, values: getSet(entry.analysis) }))
    .filter((item) => item.values !== null);
  const counts = new Map();
  for (const { values } of available) {
    for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  }

  return available.map(({ entry, values }) => ({
    owner: entry.owner,
    repo: entry.repo,
    fullName: entry.analysis.repository?.fullName || `${entry.owner}/${entry.repo}`,
    values: [...values]
      .filter((value) => counts.get(value) === 1)
      .sort((left, right) => left.localeCompare(right)),
  }));
}

function buildDirectorySimilarities(entries) {
  const available = entries
    .filter((entry) => entry.success)
    .map((entry) => ({ entry, directories: getRootDirectorySet(entry.analysis) }))
    .filter((item) => item.directories !== null);
  const similarities = [];

  for (let firstIndex = 0; firstIndex < available.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < available.length; secondIndex += 1) {
      const first = available[firstIndex];
      const second = available[secondIndex];
      const common = [...first.directories]
        .filter((name) => second.directories.has(name))
        .sort((left, right) => left.localeCompare(right));
      const unionSize = new Set([...first.directories, ...second.directories]).size;
      const jaccardPercentage = unionSize === 0
        ? null
        : Math.round((common.length / unionSize) * 100);
      similarities.push({
        repositories: [first.entry.analysis.repository?.fullName || `${first.entry.owner}/${first.entry.repo}`,
          second.entry.analysis.repository?.fullName || `${second.entry.owner}/${second.entry.repo}`],
        sharedRootDirectories: common,
        jaccardPercentage,
      });
    }
  }
  return similarities;
}

function buildActivitySummary(entries) {
  return entries.map((entry) => {
    if (!entry.success) {
      return {
        owner: entry.owner,
        repo: entry.repo,
        fullName: `${entry.owner}/${entry.repo}`,
        available: false,
        message: 'Repository analysis is unavailable.',
      };
    }
    const commits = entry.analysis.commits;
    return {
      owner: entry.owner,
      repo: entry.repo,
      fullName: entry.analysis.repository?.fullName || `${entry.owner}/${entry.repo}`,
      available: Boolean(commits),
      retrievedCommitCount: commits?.retrievedCommitCount ?? null,
      latestCommitDate: commits?.latestCommitDate ?? null,
      recentWindowCounts: commits?.recentWindowCounts ?? null,
      sampleLimit: 10,
    };
  });
}

export function buildComparisonInsights(entries) {
  const availableEntries = entries.filter((entry) => entry.success);
  const languageData = availableEntries.map((entry) => ({
    entry,
    values: getLanguageSet(entry.analysis),
  })).filter((item) => item.values !== null);
  const technologyData = availableEntries.map((entry) => ({
    entry,
    values: getTechnologyMap(entry.analysis),
  })).filter((item) =>
    item.values !== null && entryTechnologyAvailability(item.entry.analysis));
  const contributorData = availableEntries.map((entry) => ({
    entry,
    values: getContributorSet(entry.analysis),
  })).filter((item) => item.values !== null);
  const directorySimilarities = buildDirectorySimilarities(entries);
  const allLanguagesAvailable = languageData.length === entries.length;
  const allTechnologiesAvailable = technologyData.length === entries.length &&
    technologyData.every(({ entry }) =>
      entry.analysis.availability?.technologyStack === 'available');
  const commonLanguages = intersection(languageData.map((item) => item.values));
  const commonTechnologies = intersection(
    technologyData.map((item) => new Set(item.values.keys())),
  );
  const commonContributors = intersection(contributorData.map((item) => item.values));
  const uniqueLanguagesByRepository = buildUniqueByRepository(entries, getLanguageSet);
  const uniqueTechnologiesByRepository = buildUniqueByRepository(
    entries.filter((entry) => !entry.success ||
      entryTechnologyAvailability(entry.analysis)),
    (analysis) => {
      const technologies = getTechnologyMap(analysis);
      return technologies ? new Set(technologies.keys()) : null;
    },
  );
  const uniqueContributorsByRepository = buildUniqueByRepository(entries, getContributorSet);
  const primaryLanguages = availableEntries.map((entry) => ({
    fullName: entry.analysis.repository?.fullName || `${entry.owner}/${entry.repo}`,
    language: entry.analysis.repository?.primaryLanguage || null,
  }));
  const primaryLanguageValues = new Set(primaryLanguages.map((item) => item.language).filter(Boolean));
  const activitySummary = buildActivitySummary(entries);
  const mostRecentActivity = activitySummary
    .filter((item) => item.latestCommitDate)
    .sort((left, right) => Date.parse(right.latestCommitDate) - Date.parse(left.latestCommitDate))[0] || null;
  const mostReturnedContributors = availableEntries
    .filter((entry) => Number.isFinite(entry.analysis.contributors?.totalContributorsReturned))
    .sort((left, right) =>
      right.analysis.contributors.totalContributorsReturned -
      left.analysis.contributors.totalContributorsReturned)[0] || null;

  const similarities = [];
  if (commonLanguages.length) {
    similarities.push(
      `${commonLanguages.join(', ')} ${commonLanguages.length === 1 ? 'is' : 'are'} present in every repository with language data${allLanguagesAvailable ? '' : ' (available data only)'}.`,
    );
  }
  if (commonTechnologies.length) {
    similarities.push(
      `${commonTechnologies.join(', ')} ${commonTechnologies.length === 1 ? 'is' : 'are'} detected in every repository with technology data${allTechnologiesAvailable ? '' : ' (available data only)'}.`,
    );
  }
  if (commonContributors.length) {
    similarities.push(
      `${commonContributors.join(', ')} ${commonContributors.length === 1 ? 'appears' : 'appear'} in multiple returned contributor lists; this reflects API samples only.`,
    );
  }
  if (directorySimilarities.some((item) => item.sharedRootDirectories.length)) {
    similarities.push('Some repositories share root-level directory names; see the structural comparison for the exact folders.');
  }
  if (!similarities.length && availableEntries.length > 1) {
    similarities.push('No shared languages or technologies were identified in the available analysis.');
  } else if (availableEntries.length < 2) {
    similarities.push('Not enough successful repository results to determine shared patterns.');
  }

  const keyDifferences = [];
  if (primaryLanguageValues.size > 1) {
    keyDifferences.push(
      `Primary language metadata differs: ${primaryLanguages.map((item) =>
        `${item.fullName} (${item.language || 'unavailable'})`).join('; ')}.`,
    );
  }
  const uniqueTechnologyNames = uniqueTechnologiesByRepository
    .flatMap((item) => item.values.map((technology) => `${technology} (${item.fullName})`));
  if (uniqueTechnologyNames.length) {
    keyDifferences.push(`Technologies detected only in one available repository: ${uniqueTechnologyNames.join(', ')}.`);
  }
  if (!keyDifferences.length && availableEntries.length > 1) {
    keyDifferences.push('No primary-language or technology differences were found in the available analysis.');
  }

  const technicalInsights = [];
  if (commonTechnologies.length && allTechnologiesAvailable) {
    technicalInsights.push(`All selected repositories share detected technologies: ${commonTechnologies.join(', ')}.`);
  } else if (commonTechnologies.length) {
    technicalInsights.push(`Shared technologies among repositories with available evidence: ${commonTechnologies.join(', ')}.`);
  }
  if (mostRecentActivity) {
    technicalInsights.push(
      `${mostRecentActivity.fullName} has the latest date among retrieved recent commits (${new Date(mostRecentActivity.latestCommitDate).toLocaleDateString()}); this is not a lifetime activity comparison.`,
    );
  }
  if (mostReturnedContributors) {
    technicalInsights.push(
      `${mostReturnedContributors.analysis.repository?.fullName || `${mostReturnedContributors.owner}/${mostReturnedContributors.repo}`} returned the most contributor entries (${mostReturnedContributors.analysis.contributors.totalContributorsReturned}); API samples may be incomplete.`,
    );
  }

  return {
    similarities,
    keyDifferences,
    technicalInsights,
    languages: {
      commonAcrossAvailable: commonLanguages,
      uniqueByRepository: uniqueLanguagesByRepository,
      complete: allLanguagesAvailable,
    },
    technologies: {
      commonAcrossAvailable: commonTechnologies,
      uniqueByRepository: uniqueTechnologiesByRepository,
      complete: allTechnologiesAvailable,
    },
    contributors: {
      commonAcrossAvailable: commonContributors,
      uniqueByRepository: uniqueContributorsByRepository,
      complete: contributorData.length === entries.length &&
        contributorData.every(({ entry }) => entry.analysis.contributors.isComplete),
      availableRepositoryCount: contributorData.length,
    },
    rootDirectorySimilarities: directorySimilarities,
    activitySummary,
    mostRecentRetrievedActivity: mostRecentActivity,
    mostReturnedContributors: mostReturnedContributors
      ? {
          fullName: mostReturnedContributors.analysis.repository?.fullName ||
            `${mostReturnedContributors.owner}/${mostReturnedContributors.repo}`,
          returnedCount: mostReturnedContributors.analysis.contributors.totalContributorsReturned,
          sampleScope: mostReturnedContributors.analysis.contributors.sampleScope,
        }
      : null,
    unavailableRepositories: entries
      .filter((entry) => !entry.success)
      .map(({ owner, repo, error }) => ({ owner, repo, ...error })),
  };
}

function entryTechnologyAvailability(analysis) {
  return analysis.availability?.technologyStack !== 'unavailable';
}

function safeRepositoryError(error) {
  const statusCode = Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 && error.statusCode <= 599
    ? error.statusCode
    : 502;
  return {
    statusCode,
    message: statusCode >= 500 && !(error instanceof HttpError)
      ? 'Repository analysis is temporarily unavailable.'
      : error?.message || 'Repository analysis is temporarily unavailable.',
    ...(statusCode === 429 &&
      Number.isInteger(error?.retryAfterSeconds) &&
      error.retryAfterSeconds >= 0
      ? { retryAfterSeconds: error.retryAfterSeconds }
      : {}),
  };
}

export function createComparisonService({
  loadAnalysis = analyzeRepository,
  concurrency = DEFAULT_CONCURRENCY,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  maxCachedAnalyses = MAX_CACHED_ANALYSES,
} = {}) {
  const analysisCache = new Map();

  function getCachedAnalysis(owner, repo) {
    const key = `${owner.toLowerCase()}/${repo.toLowerCase()}`;
    const cached = analysisCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.promise;
    }
    if (cached) analysisCache.delete(key);
    if (analysisCache.size >= maxCachedAnalyses) {
      const oldestKey = analysisCache.keys().next().value;
      if (oldestKey !== undefined) analysisCache.delete(oldestKey);
    }

    const promise = Promise.resolve().then(() => loadAnalysis(owner, repo));
    analysisCache.set(key, { promise, expiresAt: Date.now() + cacheTtlMs });
    promise.catch(() => {
      if (analysisCache.get(key)?.promise === promise) analysisCache.delete(key);
    });
    return promise;
  }

  return {
    async compare(repositories) {
      validateComparisonRepositories(repositories);
      const results = await mapWithConcurrency(
        repositories,
        concurrency,
        async ({ owner, repo }) => {
          try {
            const analysis = await getCachedAnalysis(owner, repo);
            return { owner, repo, success: true, analysis };
          } catch (error) {
            return { owner, repo, success: false, error: safeRepositoryError(error) };
          }
        },
      );
      return {
        repositories: results,
        insights: buildComparisonInsights(results),
      };
    },
    clearCache() {
      analysisCache.clear();
    },
  };
}

const comparisonService = createComparisonService();
export const compareRepositories = (...args) => comparisonService.compare(...args);
export const clearComparisonCache = () => comparisonService.clearCache();
