const RETRYABLE_TRANSPORT_ERRORS = new Set([
  'ECONNABORTED',
  'ETIMEDOUT',
  'ERR_NETWORK',
]);
const AUTH_RETRY_DELAY_MS = 500;

async function postWithTransientRetry(request) {
  try {
    return await request();
  } catch (error) {
    if (error.response || !RETRYABLE_TRANSPORT_ERRORS.has(error.code)) {
      throw error;
    }
  }

  await new Promise((resolve) => setTimeout(resolve, AUTH_RETRY_DELAY_MS));
  return request();
}

function createRequestId() {
  return globalThis.crypto?.randomUUID?.() ||
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function loginWithRetry(api, credentials) {
  return postWithTransientRetry(() => api.post('/auth/login', credentials));
}

export function registerWithRetry(api, details) {
  const config = { headers: { 'Idempotency-Key': createRequestId() } };
  return postWithTransientRetry(() => api.post('/auth/register', details, config));
}

export function logoutWithRetry(api) {
  const config = { headers: { 'Idempotency-Key': createRequestId() } };
  return postWithTransientRetry(() => api.post('/auth/logout', {}, config));
}
