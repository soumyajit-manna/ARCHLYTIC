import SavedRepository from '../models/SavedRepository.js';
import { getRepositoryOverview } from './githubService.js';

const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 50;

function savedRepositoryFilter(userId, owner, repository) {
  return {
    userId,
    ownerKey: owner.toLowerCase(),
    repositoryKey: repository.toLowerCase(),
  };
}

function toPublicSavedRepository(savedRepository) {
  return {
    owner: savedRepository.owner,
    repository: savedRepository.repository,
    savedAt: savedRepository.savedAt,
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function createSavedRepositoryService({
  SavedRepositoryModel = SavedRepository,
  verifyRepository = getRepositoryOverview,
} = {}) {
  return {
    async list({
      userId,
      search = '',
      sort = 'recent',
      offset = 0,
      limit = DEFAULT_PAGE_SIZE,
    }) {
      const pageSize = Math.min(
        Math.max(Number(limit) || DEFAULT_PAGE_SIZE, 1),
        MAX_PAGE_SIZE,
      );
      const pageOffset = Math.max(Number(offset) || 0, 0);
      const filter = { userId };
      const normalizedSearch = search.trim();
      if (normalizedSearch) {
        const pattern = new RegExp(escapeRegex(normalizedSearch), 'i');
        filter.$or = [
          { owner: pattern },
          { repository: pattern },
        ];
      }
      const sortOrder = sort === 'oldest'
        ? { savedAt: 1, _id: 1 }
        : sort === 'name'
          ? { ownerKey: 1, repositoryKey: 1, _id: 1 }
          : { savedAt: -1, _id: -1 };
      const savedRepositories = await SavedRepositoryModel.find(filter)
        .sort(sortOrder)
        .skip(pageOffset)
        .limit(pageSize + 1)
        .select('owner repository savedAt')
        .lean();
      const hasMore = savedRepositories.length > pageSize;
      return {
        repositories: savedRepositories
          .slice(0, pageSize)
          .map(toPublicSavedRepository),
        nextOffset: hasMore ? pageOffset + pageSize : null,
      };
    },

    async getStatus({ userId, owner, repository }) {
      const savedRepository = await SavedRepositoryModel.findOne(
        savedRepositoryFilter(userId, owner, repository),
      )
        .select('savedAt')
        .lean();
      return {
        saved: Boolean(savedRepository),
        savedAt: savedRepository?.savedAt || null,
      };
    },

    async save({ userId, owner, repository }) {
      const filter = savedRepositoryFilter(userId, owner, repository);
      const existing = await SavedRepositoryModel.findOne(filter).lean();
      if (existing) {
        return toPublicSavedRepository(existing);
      }

      await verifyRepository(owner, repository);
      try {
        const savedRepository = await SavedRepositoryModel.findOneAndUpdate(
          filter,
          {
            $setOnInsert: {
              userId,
              owner,
              repository,
              ownerKey: owner.toLowerCase(),
              repositoryKey: repository.toLowerCase(),
              savedAt: new Date(),
            },
          },
          {
            new: true,
            upsert: true,
            runValidators: true,
            setDefaultsOnInsert: true,
          },
        ).lean();
        return toPublicSavedRepository(savedRepository);
      } catch (error) {
        if (error?.code !== 11000) {
          throw error;
        }
        const duplicate = await SavedRepositoryModel.findOne(filter).lean();
        if (!duplicate) {
          throw error;
        }
        return toPublicSavedRepository(duplicate);
      }
    },

    async remove({ userId, owner, repository }) {
      const result = await SavedRepositoryModel.deleteOne(
        savedRepositoryFilter(userId, owner, repository),
      );
      return { removed: result.deletedCount > 0 };
    },
  };
}
