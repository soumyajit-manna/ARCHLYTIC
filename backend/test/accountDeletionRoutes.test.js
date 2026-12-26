import assert from 'node:assert/strict';
import test from 'node:test';
import app from '../src/app.js';

test('account deletion route exists and requires an authenticated session', async () => {
  const server = app.listen(0);
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/auth/account`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: 'Correct1', confirmation: 'DELETE' }),
    });

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), {
      success: false,
      message: 'Authentication required.',
    });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
