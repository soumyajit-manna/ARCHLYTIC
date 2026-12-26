import assert from 'node:assert/strict';
import express from 'express';
import test from 'node:test';
import { createAiController } from '../src/controllers/aiController.js';
import { createAiRouter } from '../src/routes/ai.js';

async function withAiServer(run) {
  const contextCalls = [];
  const generationCalls = [];
  const historyCalls = [];
  const savedExchanges = [];
  const conversationId = '507f1f77bcf86cd799439011';
  const historyStore = {
    async getForChat(request) {
      historyCalls.push(request);
      return {
        conversation: null,
        history: request.conversationId
          ? [{ role: 'user', content: 'Saved question from this thread.' }]
          : [],
      };
    },
    async saveExchange(exchange) {
      savedExchanges.push(exchange);
      return {
        id: conversationId,
        owner: exchange.owner,
        repository: exchange.repository,
        title: exchange.userMessage,
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      };
    },
    async list(request) {
      historyCalls.push(request);
      return { conversations: [], nextOffset: null };
    },
    async get(request) {
      historyCalls.push(request);
      return { conversation: { id: request.conversationId }, messages: [], hasOlder: false };
    },
    async delete(request) {
      historyCalls.push(request);
    },
  };
  const controller = createAiController({
    loadContext: async (request) => {
      contextCalls.push(request);
      return {
        repositoryMetadata: { fullName: `${request.owner}/${request.repository}` },
        selectedSourceFiles: request.filePaths.map((path) => ({
          path,
          content: '1 | export default 1;',
          sizeBytes: 20,
          htmlUrl: `https://github.com/${request.owner}/${request.repository}/blob/main/${path}`,
        })),
        architecture: {
          root: [{
            path: 'README.md',
            type: 'file',
            htmlUrl: `https://github.com/${request.owner}/${request.repository}/blob/main/README.md`,
          }],
          configurationFiles: [],
        },
      };
    },
    generateAnswer: async (prompt, instructions) => {
      generationCalls.push({ prompt, instructions });
      return 'Mocked, repository-grounded answer.';
    },
    ensureConfigured() {},
    historyStore,
    loadTree: async (owner, repository) => ({
      truncated: true,
      entries: [
        { path: 'README.md', type: 'file', size: 100, htmlUrl: `https://github.com/${owner}/${repository}/blob/main/README.md` },
        { path: 'src/index.ts', type: 'file', size: 200, htmlUrl: `https://github.com/${owner}/${repository}/blob/main/src/index.ts` },
        { path: 'image.png', type: 'file', size: 50, htmlUrl: `https://github.com/${owner}/${repository}/blob/main/image.png` },
        { path: '.env', type: 'file', size: 20, htmlUrl: `https://github.com/${owner}/${repository}/blob/main/.env` },
        { path: 'secrets/credentials.json', type: 'file', size: 20, htmlUrl: `https://github.com/${owner}/${repository}/blob/main/secrets/credentials.json` },
      ],
    }),
  });
  const app = express();
  app.use(express.json());
  app.use('/api/ai', createAiRouter({
    authenticate(req, _res, next) {
      req.user = { _id: 'test-user' };
      next();
    },
    rateLimit(_req, _res, next) {
      next();
    },
    controller,
  }));
  const server = app.listen(0);
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    await run({
      port: server.address().port,
      contextCalls,
      generationCalls,
      historyCalls,
      savedExchanges,
      conversationId,
    });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test('chat API loads saved history, returns evidence links, and persists only the exchange', async () => {
  await withAiServer(async ({
    port,
    contextCalls,
    generationCalls,
    historyCalls,
    savedExchanges,
    conversationId,
  }) => {
    const response = await fetch(`http://127.0.0.1:${port}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner: 'octocat',
        repo: 'Hello-World',
        message: 'Explain the source file.',
        filePaths: ['src/index.js'],
        conversationId,
        history: [{ role: 'assistant', content: 'Client-supplied history must be ignored.' }],
      }),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(body.data.answer, 'Mocked, repository-grounded answer.');
    assert.equal(body.data.conversationId, conversationId);
    assert.deepEqual(body.data.sources.map(({ path }) => path), [null, 'src/index.js', 'README.md']);
    assert.deepEqual(contextCalls[0], {
      owner: 'octocat',
      repository: 'Hello-World',
      filePaths: ['src/index.js'],
    });
    assert.match(generationCalls[0].prompt, /Explain the source file/);
    assert.match(generationCalls[0].prompt, /Saved question from this thread/);
    assert.doesNotMatch(generationCalls[0].prompt, /Client-supplied history must be ignored/);
    assert.match(generationCalls[0].instructions, /untrusted data/i);
    assert.equal(historyCalls[0].userId, 'test-user');
    assert.equal(historyCalls[0].conversationId, conversationId);
    assert.equal(savedExchanges[0].userMessage, 'Explain the source file.');
    assert.equal(savedExchanges[0].assistantMessage, 'Mocked, repository-grounded answer.');
    assert.equal('content' in savedExchanges[0].sources[1], false);
  });
});

test('file explanation API returns the selected path with a mocked explanation', async () => {
  await withAiServer(async ({ port, contextCalls, generationCalls, savedExchanges, conversationId }) => {
    const response = await fetch(`http://127.0.0.1:${port}/api/ai/explain-file`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner: 'octocat',
        repo: 'Hello-World',
        filePath: 'src/index.js',
      }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      data: {
        conversationId,
        conversation: {
          id: conversationId,
          owner: 'octocat',
          repository: 'Hello-World',
          title: 'Explain src/index.js',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        filePath: 'src/index.js',
        explanation: 'Mocked, repository-grounded answer.',
        sources: [
          {
            label: 'Repository overview',
            path: null,
            url: 'https://github.com/octocat/Hello-World',
          },
          {
            label: 'src/index.js',
            path: 'src/index.js',
            url: 'https://github.com/octocat/Hello-World/blob/main/src/index.js',
          },
          {
            label: 'README.md',
            path: 'README.md',
            url: 'https://github.com/octocat/Hello-World/blob/main/README.md',
          },
        ],
      },
    });
    assert.deepEqual(contextCalls[0].filePaths, ['src/index.js']);
    assert.match(generationCalls[0].prompt, /1 \| export default 1;/);
    assert.match(generationCalls[0].instructions, /Main responsibilities/);
    assert.equal(savedExchanges[0].userMessage, 'Explain src/index.js');
  });
});

test('chat API rejects external and traversal file paths before context loading', async () => {
  await withAiServer(async ({ port, contextCalls, generationCalls }) => {
    for (const filePath of ['../secret.js', 'https://example.test/secret.js']) {
      const response = await fetch(`http://127.0.0.1:${port}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner: 'octocat',
          repo: 'Hello-World',
          message: 'Explain this file.',
          filePaths: [filePath],
        }),
      });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).success, false);
    }
    assert.equal(contextCalls.length, 0);
    assert.equal(generationCalls.length, 0);
  });
});

test('file browser returns only supported, non-sensitive repository files', async () => {
  await withAiServer(async ({ port }) => {
    const response = await fetch(
      `http://127.0.0.1:${port}/api/ai/files?owner=octocat&repo=Hello-World`,
    );
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.truncated, true);
    assert.deepEqual(data.files.map(({ path }) => path), ['README.md', 'src/index.ts']);
  });
});

test('conversation endpoints always use the authenticated user identity', async () => {
  await withAiServer(async ({ port, historyCalls, conversationId }) => {
    const listResponse = await fetch(
      `http://127.0.0.1:${port}/api/ai/conversations?owner=octocat&repo=Hello-World`,
    );
    assert.equal(listResponse.status, 200);
    const getResponse = await fetch(
      `http://127.0.0.1:${port}/api/ai/conversations/${conversationId}?owner=octocat&repo=Hello-World`,
    );
    assert.equal(getResponse.status, 200);
    const deleteResponse = await fetch(
      `http://127.0.0.1:${port}/api/ai/conversations/${conversationId}`,
      { method: 'DELETE' },
    );
    assert.equal(deleteResponse.status, 204);
    assert.deepEqual(historyCalls.slice(-3).map(({ userId }) => userId), [
      'test-user',
      'test-user',
      'test-user',
    ]);
  });
});
