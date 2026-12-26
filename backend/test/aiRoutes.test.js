import assert from 'node:assert/strict';
import test from 'node:test';
import app from '../src/app.js';

test('AI endpoints reject requests without an authenticated session', async () => {
  const server = app.listen(0);
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const { port } = server.address();
    const requests = [
      { method: 'POST', path: '/api/ai/chat', body: { owner: 'octocat', repo: 'Hello-World' } },
      { method: 'POST', path: '/api/ai/explain-file', body: { owner: 'octocat', repo: 'Hello-World' } },
      { method: 'GET', path: '/api/ai/files?owner=octocat&repo=Hello-World' },
      { method: 'GET', path: '/api/ai/conversations?owner=octocat&repo=Hello-World' },
      { method: 'GET', path: '/api/ai/conversations/507f1f77bcf86cd799439011?owner=octocat&repo=Hello-World' },
      { method: 'DELETE', path: '/api/ai/conversations/507f1f77bcf86cd799439011' },
    ];
    for (const request of requests) {
      const response = await fetch(`http://127.0.0.1:${port}${request.path}`, {
        method: request.method,
        ...(request.body
          ? {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(request.body),
            }
          : {}),
      });
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), {
        success: false,
        message: 'Authentication required.',
      });
    }
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
