import assert from 'node:assert/strict';
import test from 'node:test';
import {
  loginWithRetry,
  logoutWithRetry,
  registerWithRetry,
} from '../src/services/authRequests.js';

test('login retries once after a transient transport error', async () => {
  let attempts = 0;
  const response = { data: { user: { id: 'user-1' } } };
  const api = {
    async post() {
      attempts += 1;
      if (attempts === 1) {
        throw Object.assign(new Error('Network error'), { code: 'ERR_NETWORK' });
      }
      return response;
    },
  };

  assert.equal(await loginWithRetry(api, { email: 'user@example.com' }), response);
  assert.equal(attempts, 2);
});

test('login does not retry an HTTP response error', async () => {
  const failure = Object.assign(new Error('Invalid credentials'), {
    response: { status: 401 },
  });
  let attempts = 0;
  const api = {
    async post() {
      attempts += 1;
      throw failure;
    },
  };

  await assert.rejects(loginWithRetry(api, { email: 'user@example.com' }), failure);
  assert.equal(attempts, 1);
});

test('login surfaces a transport error when the retry also fails', async () => {
  const failure = Object.assign(new Error('Network error'), { code: 'ETIMEDOUT' });
  let attempts = 0;
  const api = {
    async post() {
      attempts += 1;
      throw failure;
    },
  };

  await assert.rejects(loginWithRetry(api, { email: 'user@example.com' }), failure);
  assert.equal(attempts, 2);
});

test('logout retries a transient transport error with the same idempotency key', async () => {
  let attempts = 0;
  const requestConfigs = [];
  const requestBodies = [];
  const api = {
    async post(_path, body, config) {
      attempts += 1;
      requestConfigs.push(config);
      requestBodies.push(body);
      if (attempts === 1) {
        throw Object.assign(new Error('Network error'), { code: 'ERR_NETWORK' });
      }
      return { data: { success: true } };
    },
  };

  await logoutWithRetry(api);

  assert.equal(attempts, 2);
  assert.deepEqual(requestBodies, [{}, {}]);
  assert.equal(
    requestConfigs[0].headers['Idempotency-Key'],
    requestConfigs[1].headers['Idempotency-Key'],
  );
});

test('logout does not retry an HTTP response error', async () => {
  const failure = Object.assign(new Error('Service unavailable'), {
    response: { status: 503 },
  });
  let attempts = 0;
  const api = {
    async post() {
      attempts += 1;
      throw failure;
    },
  };

  await assert.rejects(logoutWithRetry(api), failure);
  assert.equal(attempts, 1);
});

test('registration retries with the same idempotency key after a transport error', async () => {
  let attempts = 0;
  const requestConfigs = [];
  const api = {
    async post(_path, _body, config) {
      attempts += 1;
      requestConfigs.push(config);
      if (attempts === 1) {
        throw Object.assign(new Error('Network error'), { code: 'ERR_NETWORK' });
      }
      return { data: { success: true } };
    },
  };

  await registerWithRetry(api, { email: 'user@example.com' });

  assert.equal(attempts, 2);
  assert.equal(
    requestConfigs[0].headers['Idempotency-Key'],
    requestConfigs[1].headers['Idempotency-Key'],
  );
});
