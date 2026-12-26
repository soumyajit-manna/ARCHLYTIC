import mongoose from 'mongoose';
import AnalysisHistory from '../models/AnalysisHistory.js';
import HttpError from '../utils/HttpError.js';
import {
  isValidGitHubOwner,
  isValidGitHubRepository,
  parseGitHubRepositoryUrl,
} from '../utils/githubRepository.js';

const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 50;
const MAX_SEARCH_LENGTH = 100;
const MAX_LANGUAGE_LENGTH = 50;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeRequestId(requestId) {
  if (typeof requestId !== 'string' || !requestId.trim()) {
    throw new HttpError(400, 'An analysis request ID is required.');
  }
  const normalized = requestId.trim();
  if (normalized.length > 120) {
    throw new HttpError(400, 'The analysis request ID is invalid.');
  }
  return normalized;
}

function normalizeRepository(owner, repository) {
  if (!isValidGitHubOwner(owner) || !isValidGitHubRepository(repository)) {
    throw new HttpError(400, 'The repository owner or name is invalid.');
  }
  return { owner, repository };
}

function normalizeRepositoryUrl(repositoryUrl, owner, repository) {
  const parsed = parseGitHubRepositoryUrl(repositoryUrl);
  if (
    parsed.owner.toLowerCase() !== owner.toLowerCase() ||
    parsed.repository.toLowerCase() !== repository.toLowerCase()
  ) {
    throw new HttpError(400, 'The repository URL does not match the repository identity.');
  }
  return parsed.normalizedUrl;
}

function normalizeStatus(status) {
  if (!['completed', 'failed'].includes(status)) {
    throw new HttpError(400, 'The analysis history status is invalid.');
  }
  return status;
}

function normalizeLanguage(primaryLanguage) {
  if (typeof primaryLanguage !== 'string' || !primaryLanguage.trim()) {
    return { primaryLanguage: null, primaryLanguageKey: null };
  }
  const normalized = primaryLanguage.trim().slice(0, 100);
  return {
    primaryLanguage: normalized,
    primaryLanguageKey: normalized.toLowerCase(),
  };
}

function normalizeStatistics(statistics = {}) {
  const value = statistics && typeof statistics === 'object' ? statistics : {};
  return {
    stars: Number.isFinite(value.stars) && value.stars >= 0 ? value.stars : null,
    forks: Number.isFinite(value.forks) && value.forks >= 0 ? value.forks : null,
    watchers: Number.isFinite(value.watchers) && value.watchers >= 0 ? value.watchers : null,
    openIssues: Number.isFinite(value.openIssues) && value.openIssues >= 0
      ? value.openIssues
      : null,
    size: Number.isFinite(value.size) && value.size >= 0 ? value.size : null,
    defaultBranch: typeof value.defaultBranch === 'string'
      ? value.defaultBranch.slice(0, 100)
      : null,
    createdAt: value.createdAt ? new Date(value.createdAt) : null,
    pushedAt: value.pushedAt ? new Date(value.pushedAt) : null,
    licenseName: typeof value.licenseName === 'string'
      ? value.licenseName.slice(0, 100)
      : null,
    licenseSpdxId: typeof value.licenseSpdxId === 'string'
      ? value.licenseSpdxId.slice(0, 100)
      : null,
  };
}

function normalizeFailure(failure) {
  if (!failure || typeof failure !== 'object' || typeof failure.message !== 'string') {
    throw new HttpError(400, 'Failed analysis history requires failure details.');
  }
  return {
    message: failure.message.trim().slice(0, 500),
    statusCode: Number.isInteger(failure.statusCode) &&
      failure.statusCode >= 400 &&
      failure.statusCode <= 599
      ? failure.statusCode
      : 500,
    retryAfterSeconds: Number.isInteger(failure.retryAfterSeconds) &&
      failure.retryAfterSeconds >= 0
      ? failure.retryAfterSeconds
      : null,
    unavailableSections: Array.isArray(failure.unavailableSections)
      ? failure.unavailableSections.slice(0, 20).map((section) => ({
          section: typeof section?.section === 'string'
            ? section.section.slice(0, 50)
            : 'analysis',
          message: typeof section?.message === 'string'
            ? section.message.slice(0, 500)
            : undefined,
          statusCode: Number.isInteger(section?.statusCode) &&
            section.statusCode >= 400 &&
            section.statusCode <= 599
            ? section.statusCode
            : undefined,
          retryAfterSeconds: Number.isInteger(section?.retryAfterSeconds) &&
            section.retryAfterSeconds >= 0
            ? section.retryAfterSeconds
            : undefined,
        }))
      : [],
  };
}

function normalizeAnalyzedAt(analyzedAt) {
  const date = analyzedAt ? new Date(analyzedAt) : new Date();
  if (Number.isNaN(date.getTime())) {
    throw new HttpError(400, 'The analysis date is invalid.');
  }
  return date;
}

function toPublicListItem(record) {
  if (!record) return null;
  return {
    id: record._id.toString(),
    owner: record.owner,
    repository: record.repository,
    fullName: record.fullName,
    repositoryUrl: record.repositoryUrl,
    description: record.description,
    visibility: record.visibility,
    primaryLanguage: record.primaryLanguage,
    statistics: record.statistics,
    status: record.status,
    analyzedAt: record.analyzedAt,
    failure: record.status === 'failed'
      ? {
          message: record.failure?.message,
          statusCode: record.failure?.statusCode,
          retryAfterSeconds: record.failure?.retryAfterSeconds,
        }
      : undefined,
  };
}

function toPublicDetails(record) {
  const item = toPublicListItem(record);
  if (!item) return null;
  return {
    ...item,
    analysis: record.status === 'completed' ? record.analysis : null,
    failure: record.status === 'failed'
      ? {
          ...item.failure,
          unavailableSections: record.failure?.unavailableSections || [],
        }
      : undefined,
    metadata: record.metadata,
  };
}

function buildRecord({
  userId,
  requestId,
  owner,
  repository,
  repositoryUrl,
  description,
  visibility,
  primaryLanguage,
  statistics,
  status,
  analysis,
  failure,
  analyzedAt,
}) {
  const normalizedRepository = normalizeRepository(owner, repository);
  const normalizedUrl = normalizeRepositoryUrl(
    repositoryUrl,
    normalizedRepository.owner,
    normalizedRepository.repository,
  );
  const normalizedStatus = normalizeStatus(status);
  const language = normalizeLanguage(primaryLanguage);
  const ownerKey = normalizedRepository.owner.toLowerCase();
  const repositoryKey = normalizedRepository.repository.toLowerCase();

  if (normalizedStatus === 'completed' && !analysis) {
    throw new HttpError(400, 'Completed analysis history requires an analysis snapshot.');
  }
  if (normalizedStatus === 'failed' && !failure) {
    throw new HttpError(400, 'Failed analysis history requires failure details.');
  }

  return {
    userId,
    requestId: normalizeRequestId(requestId),
    owner: normalizedRepository.owner,
    repository: normalizedRepository.repository,
    ownerKey,
    repositoryKey,
    repositoryKeyComposite: `${ownerKey}/${repositoryKey}`,
    fullName: `${normalizedRepository.owner}/${normalizedRepository.repository}`,
    fullNameKey: `${ownerKey}/${repositoryKey}`,
    repositoryUrl: normalizedUrl,
    description: typeof description === 'string'
      ? description.trim().slice(0, 2000)
      : null,
    visibility: ['public', 'private', 'unknown'].includes(visibility)
      ? visibility
      : 'unknown',
    primaryLanguage: language.primaryLanguage,
    primaryLanguageKey: language.primaryLanguageKey,
    statistics: normalizeStatistics(statistics),
    status: normalizedStatus,
    analysis: normalizedStatus === 'completed' ? analysis : null,
    failure: normalizedStatus === 'failed' ? normalizeFailure(failure) : null,
    metadata: {
      analysisVersion: 1,
      source: 'repository-analysis',
    },
    analyzedAt: normalizeAnalyzedAt(analyzedAt),
  };
}

export function createAnalysisHistoryService({
  AnalysisHistoryModel = AnalysisHistory,
} = {}) {
  return {
    async record(input) {
      const record = buildRecord(input);
      try {
        const saved = await AnalysisHistoryModel.findOneAndUpdate(
          { userId: record.userId, requestId: record.requestId },
          { $setOnInsert: record },
          {
            upsert: true,
            returnDocument: 'after',
            setDefaultsOnInsert: true,
          },
        ).lean();
        return toPublicDetails(saved);
      } catch (error) {
        if (error?.code !== 11000) throw error;
        const existing = await AnalysisHistoryModel.findOne({
          userId: record.userId,
          requestId: record.requestId,
        }).lean();
        return toPublicDetails(existing);
      }
    },

    async list({
      userId,
      search = '',
      language = '',
      status = '',
      sort = 'newest',
      offset = 0,
      limit = DEFAULT_PAGE_SIZE,
    }) {
      const normalizedSearch = typeof search === 'string'
        ? search.trim().slice(0, MAX_SEARCH_LENGTH)
        : '';
      const normalizedLanguage = typeof language === 'string'
        ? language.trim().slice(0, MAX_LANGUAGE_LENGTH)
        : '';
      const pageOffset = Math.max(Number(offset) || 0, 0);
      const pageSize = Math.min(
        Math.max(Number(limit) || DEFAULT_PAGE_SIZE, 1),
        MAX_PAGE_SIZE,
      );
      const filter = { userId };
      if (normalizedSearch) {
        filter.fullNameKey = {
          $regex: escapeRegex(normalizedSearch.toLowerCase()),
          $options: 'i',
        };
      }
      if (normalizedLanguage) {
        filter.primaryLanguageKey = normalizedLanguage.toLowerCase();
      }
      if (status === 'completed' || status === 'failed') {
        filter.status = status;
      }

      const sortOrder = sort === 'oldest'
        ? { analyzedAt: 1, _id: 1 }
        : { analyzedAt: -1, _id: -1 };
      const [records, totalAnalyses, repositoryKeys, mostRecent] = await Promise.all([
        AnalysisHistoryModel.find(filter)
          .sort(sortOrder)
          .skip(pageOffset)
          .limit(pageSize + 1)
          .select(
            'owner repository fullName repositoryUrl description visibility primaryLanguage statistics status analyzedAt failure',
          )
          .lean(),
        AnalysisHistoryModel.countDocuments({ userId }),
        AnalysisHistoryModel.distinct('repositoryKeyComposite', { userId }),
        AnalysisHistoryModel.findOne({ userId })
          .sort({ analyzedAt: -1, _id: -1 })
          .select(
            'owner repository fullName repositoryUrl description visibility primaryLanguage statistics status analyzedAt failure',
          )
          .lean(),
      ]);
      const hasMore = records.length > pageSize;
      const visibleRecords = records.slice(0, pageSize);
      return {
        history: visibleRecords.map(toPublicListItem),
        summary: {
          totalAnalyses,
          uniqueRepositories: repositoryKeys.length,
          mostRecentRepository: toPublicListItem(mostRecent),
        },
        pagination: {
          offset: pageOffset,
          limit: pageSize,
          nextOffset: hasMore ? pageOffset + pageSize : null,
          hasMore,
        },
      };
    },

    async getDetails({ userId, id }) {
      if (!mongoose.isValidObjectId(id)) {
        throw new HttpError(400, 'The analysis history ID is invalid.');
      }
      const record = await AnalysisHistoryModel.findOne({ _id: id, userId }).lean();
      if (!record) {
        throw new HttpError(404, 'Analysis history record not found.');
      }
      return toPublicDetails(record);
    },

    async deleteOne({ userId, id }) {
      if (!mongoose.isValidObjectId(id)) {
        throw new HttpError(400, 'The analysis history ID is invalid.');
      }
      const result = await AnalysisHistoryModel.deleteOne({ _id: id, userId });
      if (result.deletedCount === 0) {
        throw new HttpError(404, 'Analysis history record not found.');
      }
      return { deleted: true };
    },

    async deleteAll({ userId }) {
      const result = await AnalysisHistoryModel.deleteMany({ userId });
      return { deletedCount: result.deletedCount || 0 };
    },
  };
}
