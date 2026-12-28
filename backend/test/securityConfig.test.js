import assert from 'node:assert/strict';
import { once } from 'node:events';
import mongoose from 'mongoose';
import test from 'node:test';
import { connectToDatabase } from '../src/config/database.js';
import {
  clearAuthRateLimitState,
  consumeAuthAttempt,
} from '../src/middleware/authRateLimit.js';
import { getAuthCookieOptions } from '../src/utils/auth.js';
import {
  isAllowedClientOrigin,
  resolveClientOrigin,
} from '../src/utils/clientOrigin.js';

test('MongoDB connection retries after an initial failure', async () => {
  const originalConnect = mongoose.connect;
  let attempts = 0;
  let resolveRetry;
  const retryAttempt = new Promise((resolve) => {
    resolveRetry = resolve;
  });
  mongoose.connect = async () => {
    attempts += 1;
    if (attempts === 1) {
      const error = new Error('Temporary connection failure');
      error.name = 'MongoServerSelectionError';
      throw error;
    }
    resolveRetry();
    return mongoose;
  };

  let timeout;
  try {
    assert.equal(await connectToDatabase('mongodb://localhost/repolens'), false);
    await Promise.race([
      retryAttempt,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('MongoDB retry did not run')), 5000);
      }),
    ]);
    assert.equal(attempts, 2);
  } finally {
    clearTimeout(timeout);
    mongoose.connect = originalConnect;
  }
});

test('production client origin must be one explicit HTTPS origin', () => {
  assert.equal(
    resolveClientOrigin({
      nodeEnv: 'production',
      clientUrl: 'https://app.example.com',
    }),
    'https://app.example.com',
  );
  assert.throws(
    () => resolveClientOrigin({ nodeEnv: 'production', clientUrl: '' }),
    /HTTPS origin/,
  );
  assert.throws(
    () => resolveClientOrigin({
      nodeEnv: 'production',
      clientUrl: 'http://app.example.com',
    }),
    /HTTPS origin/,
  );
  assert.throws(
    () => resolveClientOrigin({
      nodeEnv: 'production',
      clientUrl: 'https://app.example.com/path',
    }),
    /without a path/,
  );
});

test('client origin checks allow only the configured production origin', () => {
  assert.equal(isAllowedClientOrigin(
    'https://app.example.com',
    'https://app.example.com',
    'production',
  ), true);
  assert.equal(isAllowedClientOrigin(
    'https://attacker.example',
    'https://app.example.com',
    'production',
  ), false);
  assert.equal(isAllowedClientOrigin(
    'http://localhost:5174',
    'http://localhost:5173',
    'development',
  ), true);
});

test('authentication cookies are HttpOnly and production cookies support secure cross-origin requests', () => {
  const previousEnvironment = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'development';
    assert.deepEqual(getAuthCookieOptions(), {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    });
    process.env.NODE_ENV = 'production';
    assert.deepEqual(getAuthCookieOptions(), {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
    });
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  }
});

test('production API allows the configured origin and rejects others on unsafe requests', async () => {
  const previousEnvironment = {
    nodeEnv: process.env.NODE_ENV,
    clientUrl: process.env.CLIENT_URL,
  };
  process.env.NODE_ENV = 'production';
  process.env.CLIENT_URL = 'https://app.example.com';

  let server;
  try {
    const { default: app } = await import('../src/app.js');
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'https://app.example.com' },
    });
    assert.equal(logout.status, 200);
    assert.equal(logout.headers.get('access-control-allow-origin'), 'https://app.example.com');
    assert.equal(logout.headers.get('access-control-allow-credentials'), 'true');
    assert.match(logout.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=None/i);

    const preflight = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://app.example.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,idempotency-key',
      },
    });
    assert.equal(preflight.status, 204);
    assert.match(
      preflight.headers.get('access-control-allow-headers') || '',
      /idempotency-key/i,
    );

    const analysis = await fetch(`${baseUrl}/api/analysis/octocat/Hello-World`);
    assert.equal(analysis.status, 401);

    const rejected = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'https://attacker.example' },
    });
    assert.equal(rejected.status, 403);
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    if (previousEnvironment.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment.nodeEnv;
    if (previousEnvironment.clientUrl === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = previousEnvironment.clientUrl;
  }
});

test('authentication throttling limits attempts by client and reports a retry time', () => {
  clearAuthRateLimitState();
  const start = 1_000_000;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    assert.equal(consumeAuthAttempt('client-a', start + attempt).allowed, true);
  }
  const limited = consumeAuthAttempt('client-a', start + 10);
  assert.equal(limited.allowed, false);
  assert.ok(limited.retryAfterSeconds > 0);
  assert.equal(consumeAuthAttempt('client-b', start + 10).allowed, true);
  assert.equal(consumeAuthAttempt('client-a', start + 15 * 60 * 1000 + 1).allowed, true);
  clearAuthRateLimitState();
});
