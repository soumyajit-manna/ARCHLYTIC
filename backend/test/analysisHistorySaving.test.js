import assert from 'node:assert/strict';
import test from 'node:test';
import { createAnalysisController } from '../src/controllers/analysisController.js';
import HttpError from '../src/utils/HttpError.js';

function createRequest({ requestId = 'request-one' } = {}) {
  return {
    params: { owner: 'alpha', repo: 'one' },
    user: { _id: '507f1f77bcf86cd799439011' },
    get(name) {
      return name === 'x-analysis-request-id' ? requestId : undefined;
    },
  };
}

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('complete analysis records a completed snapshot for the request ID', async () => {
  const records = [];
  const controller = createAnalysisController({
    loadAnalysis: async () => ({
      repository: {
        fullName: 'alpha/one',
        description: 'Description.',
        htmlUrl: 'https://github.com/alpha/one',
        visibility: 'public',
        primaryLanguage: 'JavaScript',
        stars: 8,
        forks: 2,
        watchers: 3,
        openIssues: 1,
        size: 100,
        defaultBranch: 'main',
        createdAt: '2025-01-01T00:00:00.000Z',
        pushedAt: '2026-01-01T00:00:00.000Z',
        license: { name: 'MIT', spdxId: 'MIT' },
      },
      unavailableSections: [],
      languages: { languageCount: 1 },
    }),
    historyService: {
      async record(input) {
        records.push(input);
      },
    },
  });

  test('complete analysis stores canonical redirected repository identity', async () => {
    const records = [];
    const controller = createAnalysisController({
      loadAnalysis: async () => ({
        repository: {
          fullName: 'react/react',
          name: 'react',
          owner: { username: 'react' },
          htmlUrl: 'https://github.com/react/react',
          visibility: 'public',
          primaryLanguage: 'JavaScript',
        },
        unavailableSections: [],
      }),
      historyService: {
        async record(input) {
          records.push(input);
        },
      },
    });
    const request = createRequest();
    request.params = { owner: 'facebook', repo: 'react' };
    const response = createResponse();

    await controller.completeAnalysis(request, response);

    assert.equal(records[0].owner, 'react');
    assert.equal(records[0].repository, 'react');
    assert.equal(records[0].repositoryUrl, 'https://github.com/react/react');
  });
  const response = createResponse();

  await controller.completeAnalysis(createRequest(), response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(records.length, 1);
  assert.equal(records[0].requestId, 'request-one');
  assert.equal(records[0].status, 'completed');
  assert.equal(records[0].analysis.languages.languageCount, 1);
  assert.equal(records[0].statistics.stars, 8);
});

test('partial analysis is saved as failed history, not a successful snapshot', async () => {
  const records = [];
  const controller = createAnalysisController({
    loadAnalysis: async () => ({
      repository: {
        fullName: 'alpha/one',
        htmlUrl: 'https://github.com/alpha/one',
        visibility: 'public',
      },
      unavailableSections: [{
        section: 'languages',
        message: 'Language data unavailable.',
        statusCode: 502,
      }],
      languages: null,
    }),
    historyService: {
      async record(input) {
        records.push(input);
      },
    },
  });
  const response = createResponse();

  await controller.completeAnalysis(createRequest(), response);

  assert.equal(response.statusCode, 200);
  assert.equal(records[0].status, 'failed');
  assert.equal(records[0].analysis, null);
  assert.equal(records[0].failure.unavailableSections[0].section, 'languages');
});

test('fatal analysis errors save failed history and preserve the original error', async () => {
  const records = [];
  const originalError = new HttpError(504, 'GitHub API request timed out.', {
    retryAfterSeconds: 12,
  });
  const controller = createAnalysisController({
    loadAnalysis: async () => {
      throw originalError;
    },
    historyService: {
      async record(input) {
        records.push(input);
      },
    },
  });

  await assert.rejects(
    () => controller.completeAnalysis(createRequest(), createResponse()),
    (error) => error === originalError,
  );

  assert.equal(records.length, 1);
  assert.equal(records[0].status, 'failed');
  assert.equal(records[0].failure.statusCode, 504);
  assert.equal(records[0].failure.retryAfterSeconds, 12);
});

test('auxiliary analysis requests can explicitly skip history saving', async () => {
  const records = [];
  const controller = createAnalysisController({
    loadAnalysis: async () => ({
      repository: {
        fullName: 'alpha/one',
        htmlUrl: 'https://github.com/alpha/one',
        visibility: 'public',
      },
      unavailableSections: [],
    }),
    historyService: {
      async record(input) {
        records.push(input);
      },
    },
  });
  const request = createRequest();
  request.get = (name) =>
    name === 'x-analysis-skip-history'
      ? 'true'
      : name === 'x-analysis-request-id'
        ? 'request-one'
        : undefined;
  const response = createResponse();

  await controller.completeAnalysis(request, response);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(records, []);
});
