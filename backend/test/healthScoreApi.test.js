import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

test('health-score API is mounted behind repository authentication', async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  let server;
  try {
    const { default: app } = await import('../src/app.js');
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');

    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/analysis/octocat/Hello-World/health-score`,
    );

    assert.equal(response.status, 401);
    assert.equal((await response.json()).success, false);
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});
