import assert from 'node:assert/strict';
import express from 'express';
import test from 'node:test';
import { createSavedRepositoriesRouter } from '../src/routes/savedRepositories.js';
import { createSavedRepositoryService } from '../src/services/savedRepositoryService.js';

function createMemoryModel() {
  const records = [];

  function matches(record, filter) {
    if (String(record.userId) !== String(filter.userId)) return false;
    if (filter.ownerKey && record.ownerKey !== filter.ownerKey) return false;
    if (filter.repositoryKey && record.repositoryKey !== filter.repositoryKey) return false;
    if (filter.$or && !filter.$or.some((condition) => (
      Object.entries(condition).some(([key, pattern]) => pattern.test(record[key]))
    ))) return false;
    return true;
  }

  function queryFor(record) {
    return {
      select() { return this; },
      lean: async () => record ? { ...record } : null,
    };
  }

  return {
    records,
    findOne: (filter) => queryFor(records.find((record) => matches(record, filter))),
    find(filter) {
      let result = records.filter((record) => matches(record, filter));
      return {
        sort(order) {
          const [key, direction] = Object.entries(order)[0];
          result = [...result].sort((left, right) => (
            String(left[key]).localeCompare(String(right[key])) * direction
          ));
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
    findOneAndUpdate(filter, update) {
      return {
        lean: async () => {
          let record = records.find((item) => matches(item, filter));
          if (!record) {
            record = {
              ...filter,
              ...update.$setOnInsert,
            };
            records.push(record);
          }
          return { ...record };
        },
      };
    },
    async deleteOne(filter) {
      const index = records.findIndex((record) => matches(record, filter));
      if (index === -1) return { deletedCount: 0 };
      records.splice(index, 1);
      return { deletedCount: 1 };
    },
  };
}

test('save verifies public repositories, is idempotent, and matches names case-insensitively', async () => {
  const SavedRepositoryModel = createMemoryModel();
  const verified = [];
  const service = createSavedRepositoryService({
    SavedRepositoryModel,
    verifyRepository: async (...repository) => verified.push(repository),
  });

  const first = await service.save({
    userId: 'user-one',
    owner: 'OctoCat',
    repository: 'Hello-World',
  });
  const duplicate = await service.save({
    userId: 'user-one',
    owner: 'octocat',
    repository: 'hello-world',
  });

  assert.equal(SavedRepositoryModel.records.length, 1);
  assert.deepEqual(verified, [['OctoCat', 'Hello-World']]);
  assert.equal(duplicate.owner, first.owner);
  assert.equal(duplicate.repository, first.repository);
});

test('saved repository status and removal are scoped to the authenticated user', async () => {
  const SavedRepositoryModel = createMemoryModel();
  const service = createSavedRepositoryService({
    SavedRepositoryModel,
    verifyRepository: async () => {},
  });
  await service.save({ userId: 'user-one', owner: 'octocat', repository: 'hello-world' });

  assert.deepEqual(
    await service.getStatus({ userId: 'user-two', owner: 'octocat', repository: 'hello-world' }),
    { saved: false, savedAt: null },
  );
  assert.deepEqual(
    await service.remove({ userId: 'user-two', owner: 'octocat', repository: 'hello-world' }),
    { removed: false },
  );
  assert.equal(SavedRepositoryModel.records.length, 1);
  assert.deepEqual(
    await service.remove({ userId: 'user-one', owner: 'octocat', repository: 'hello-world' }),
    { removed: true },
  );
});

test('failed public repository verification does not create a saved record', async () => {
  const SavedRepositoryModel = createMemoryModel();
  const service = createSavedRepositoryService({
    SavedRepositoryModel,
    verifyRepository: async () => {
      throw new Error('Repository not publicly accessible.');
    },
  });

  await assert.rejects(
    service.save({ userId: 'user-one', owner: 'octocat', repository: 'private-repo' }),
    /not publicly accessible/,
  );
  assert.equal(SavedRepositoryModel.records.length, 0);
});

test('saved repository API requires authentication and validates paginated list input', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/saved-repositories', createSavedRepositoriesRouter({
    authenticate(req, res, next) {
      if (req.headers.authorization !== 'Bearer test') {
        res.status(401).json({ success: false, message: 'Authentication required.' });
        return;
      }
      req.user = { _id: 'user-one' };
      next();
    },
    controller: {
      async list(req, res) {
        res.status(200).json({
          success: true,
          data: { userId: req.user._id, search: req.query.search },
        });
      },
      async getStatus(req, res) { res.status(200).json({ success: true }); },
      async save(req, res) { res.status(200).json({ success: true }); },
      async remove(req, res) { res.status(200).json({ success: true }); },
    },
  }));
  const server = app.listen(0);
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const url = `http://127.0.0.1:${server.address().port}/api/saved-repositories`;
    const unauthenticated = await fetch(url);
    assert.equal(unauthenticated.status, 401);

    const invalid = await fetch(`${url}?sort=unsupported`, {
      headers: { Authorization: 'Bearer test' },
    });
    assert.equal(invalid.status, 400);

    const valid = await fetch(`${url}?search=octocat&sort=name&limit=12`, {
      headers: { Authorization: 'Bearer test' },
    });
    assert.equal(valid.status, 200);
    assert.deepEqual((await valid.json()).data, { userId: 'user-one', search: 'octocat' });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
