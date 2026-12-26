import assert from 'node:assert/strict';
import express from 'express';
import test from 'node:test';
import { createAnalysisHistoryRouter } from '../src/routes/analysisHistory.js';

test('analysis history API requires authentication and validates IDs and filters', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/analysis-history', createAnalysisHistoryRouter({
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
          data: {
            userId: req.user._id,
            search: req.query.search,
            language: req.query.language,
            status: req.query.status,
            sort: req.query.sort,
          },
        });
      },
      async getDetails(req, res) {
        res.status(200).json({ success: true, data: { id: req.params.id } });
      },
      async deleteOne(req, res) {
        res.status(200).json({ success: true, data: { deleted: true } });
      },
      async deleteAll(req, res) {
        res.status(200).json({ success: true, data: { deletedCount: 2 } });
      },
    },
  }));

  const server = app.listen(0);
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/analysis-history`;

    const unauthenticated = await fetch(baseUrl);
    assert.equal(unauthenticated.status, 401);

    const invalidFilter = await fetch(`${baseUrl}?status=unknown`, {
      headers: { Authorization: 'Bearer test' },
    });
    assert.equal(invalidFilter.status, 400);

    const valid = await fetch(
      `${baseUrl}?search=react&language=JavaScript&status=completed&sort=oldest`,
      { headers: { Authorization: 'Bearer test' } },
    );
    assert.equal(valid.status, 200);
    assert.deepEqual((await valid.json()).data, {
      userId: 'user-one',
      search: 'react',
      language: 'JavaScript',
      status: 'completed',
      sort: 'oldest',
    });

    const invalidId = await fetch(`${baseUrl}/invalid`, {
      headers: { Authorization: 'Bearer test' },
    });
    assert.equal(invalidId.status, 400);

    const validId = '507f1f77bcf86cd799439011';
    const details = await fetch(`${baseUrl}/${validId}`, {
      headers: { Authorization: 'Bearer test' },
    });
    assert.equal(details.status, 200);
    assert.deepEqual((await details.json()).data, { id: validId });

    const deleteAll = await fetch(baseUrl, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer test' },
    });
    assert.equal(deleteAll.status, 200);
    assert.deepEqual((await deleteAll.json()).data, { deletedCount: 2 });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
