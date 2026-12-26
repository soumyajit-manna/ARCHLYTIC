import assert from 'node:assert/strict';
import test from 'node:test';
import { createAnalysisHistoryService } from '../src/services/analysisHistoryService.js';

function createMemoryModel() {
  const records = [];

  function matches(record, filter) {
    if (filter.userId && String(record.userId) !== String(filter.userId)) return false;
    if (filter.requestId && record.requestId !== filter.requestId) return false;
    if (filter._id && String(record._id) !== String(filter._id)) return false;
    if (filter.status && record.status !== filter.status) return false;
    if (filter.primaryLanguageKey &&
        record.primaryLanguageKey !== filter.primaryLanguageKey) return false;
    if (filter.fullNameKey?.$regex) {
      const pattern = new RegExp(filter.fullNameKey.$regex, filter.fullNameKey.$options);
      if (!pattern.test(record.fullNameKey)) return false;
    }
    return true;
  }

  function queryFor(record) {
    return {
      sort() { return this; },
      select() { return this; },
      lean: async () => record ? { ...record } : null,
    };
  }

  function compareValues(left, right, key, direction) {
    const leftValue = key === 'analyzedAt' ? new Date(left[key]).getTime() : left[key];
    const rightValue = key === 'analyzedAt' ? new Date(right[key]).getTime() : right[key];
    const comparison = leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
    return comparison * direction;
  }

  return {
    records,
    findOneAndUpdate(filter, update) {
      let record = records.find((item) => matches(item, filter));
      if (!record) {
        record = {
          _id: `${String(records.length + 1).padStart(24, '0')}`,
          ...update.$setOnInsert,
        };
        records.push(record);
      }
      return queryFor(record);
    },
    findOne(filter) {
      let result = records.filter((record) => matches(record, filter));
      return {
        sort(order) {
          const [key, direction] = Object.entries(order)[0];
          result = [...result].sort((left, right) =>
            compareValues(left, right, key, direction));
          return this;
        },
        select() { return this; },
        lean: async () => result[0] ? { ...result[0] } : null,
      };
    },
    find(filter) {
      let result = records.filter((record) => matches(record, filter));
      return {
        sort(order) {
          const [key, direction] = Object.entries(order)[0];
          result = [...result].sort((left, right) =>
            compareValues(left, right, key, direction));
          return this;
        },
        skip(count) {
          result = result.slice(count);
          return this;
        },
        limit(count) {
          result = result.slice(0, count);
          return this;
        },
        select() { return this; },
        lean: async () => result.map((record) => ({ ...record })),
      };
    },
    async countDocuments(filter) {
      return records.filter((record) => matches(record, filter)).length;
    },
    async distinct(field, filter) {
      return [...new Set(
        records.filter((record) => matches(record, filter)).map((record) => record[field]),
      )];
    },
    async deleteOne(filter) {
      const index = records.findIndex((record) => matches(record, filter));
      if (index === -1) return { deletedCount: 0 };
      records.splice(index, 1);
      return { deletedCount: 1 };
    },
    async deleteMany(filter) {
      let deletedCount = 0;
      for (let index = records.length - 1; index >= 0; index -= 1) {
        if (matches(records[index], filter)) {
          records.splice(index, 1);
          deletedCount += 1;
        }
      }
      return { deletedCount };
    },
  };
}

function completedInput(userId, requestId, owner = 'alpha', repository = 'one') {
  return {
    userId,
    requestId,
    owner,
    repository,
    repositoryUrl: `https://github.com/${owner}/${repository}`,
    description: 'A repository description.',
    visibility: 'public',
    primaryLanguage: 'JavaScript',
    statistics: {
      stars: 12,
      forks: 3,
      watchers: 4,
      openIssues: 1,
      size: 200,
      defaultBranch: 'main',
      createdAt: '2025-01-01T00:00:00.000Z',
      pushedAt: '2026-01-01T00:00:00.000Z',
      licenseName: 'MIT',
      licenseSpdxId: 'MIT',
    },
    status: 'completed',
    analysis: {
      repository: { fullName: `${owner}/${repository}`, primaryLanguage: 'JavaScript' },
      languages: { languageCount: 1 },
    },
    analyzedAt: '2026-01-02T00:00:00.000Z',
  };
}

test('records completed and failed history with request-id idempotency', async () => {
  const model = createMemoryModel();
  const service = createAnalysisHistoryService({ AnalysisHistoryModel: model });

  const completed = await service.record(completedInput('user-one', 'request-1'));
  const duplicate = await service.record({
    ...completedInput('user-one', 'request-1'),
    description: 'A changed description.',
  });
  const failed = await service.record({
    userId: 'user-one',
    requestId: 'request-2',
    owner: 'alpha',
    repository: 'two',
    repositoryUrl: 'https://github.com/alpha/two',
    status: 'failed',
    failure: {
      message: 'GitHub API request timed out.',
      statusCode: 504,
      unavailableSections: [{ section: 'languages', statusCode: 504 }],
    },
    analyzedAt: '2026-01-03T00:00:00.000Z',
  });

  assert.equal(model.records.length, 2);
  assert.equal(completed.id, duplicate.id);
  assert.equal(duplicate.description, 'A repository description.');
  assert.equal(completed.status, 'completed');
  assert.equal(completed.analysis.languages.languageCount, 1);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.analysis, null);
  assert.equal(failed.failure.message, 'GitHub API request timed out.');
});

test('lists user-specific history with search, filters, sorting, pagination, and summary', async () => {
  const model = createMemoryModel();
  const service = createAnalysisHistoryService({ AnalysisHistoryModel: model });

  await service.record({
    ...completedInput('user-one', 'one', 'alpha', 'old'),
    analyzedAt: '2026-01-01T00:00:00.000Z',
  });
  await service.record({
    ...completedInput('user-one', 'two', 'alpha', 'new'),
    analyzedAt: '2026-01-02T00:00:00.000Z',
  });
  await service.record({
    ...completedInput('user-one', 'three', 'beta', 'python'),
    primaryLanguage: 'Python',
    analyzedAt: '2026-01-03T00:00:00.000Z',
  });
  await service.record({
    userId: 'user-two',
    requestId: 'other',
    owner: 'other',
    repository: 'repo',
    repositoryUrl: 'https://github.com/other/repo',
    status: 'failed',
    failure: { message: 'Unavailable.' },
  });

  const newest = await service.list({
    userId: 'user-one',
    search: 'alpha',
    language: 'javascript',
    status: 'completed',
    sort: 'newest',
    offset: 0,
    limit: 1,
  });
  assert.equal(newest.history.length, 1);
  assert.equal(newest.history[0].repository, 'new');
  assert.equal(newest.pagination.nextOffset, 1);
  assert.equal(newest.pagination.hasMore, true);
  assert.equal(newest.summary.totalAnalyses, 3);
  assert.equal(newest.summary.uniqueRepositories, 3);
  assert.equal(newest.summary.mostRecentRepository.repository, 'python');

  const oldest = await service.list({
    userId: 'user-one',
    sort: 'oldest',
    offset: 0,
    limit: 50,
  });
  assert.deepEqual(oldest.history.map((item) => item.repository), ['old', 'new', 'python']);
});

test('details and deletion are scoped to the authenticated user', async () => {
  const model = createMemoryModel();
  const service = createAnalysisHistoryService({ AnalysisHistoryModel: model });
  const created = await service.record(completedInput('user-one', 'one'));

  await assert.rejects(
    () => service.getDetails({ userId: 'user-two', id: created.id }),
    /not found/,
  );
  await assert.rejects(
    () => service.getDetails({ userId: 'user-one', id: 'invalid-id' }),
    /invalid/,
  );

  const details = await service.getDetails({ userId: 'user-one', id: created.id });
  assert.equal(details.analysis.repository.fullName, 'alpha/one');

  await assert.rejects(
    () => service.deleteOne({ userId: 'user-two', id: created.id }),
    /not found/,
  );
  assert.equal(model.records.length, 1);

  await service.record(completedInput('user-two', 'other'));
  const deletedAll = await service.deleteAll({ userId: 'user-one' });
  assert.equal(deletedAll.deletedCount, 1);
  assert.equal(model.records.length, 1);
  assert.equal(model.records[0].userId, 'user-two');
});
