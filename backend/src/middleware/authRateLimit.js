import HttpError from '../utils/HttpError.js';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const MAX_TRACKED_CLIENTS = 5000;
const attemptsByClient = new Map();

export function consumeAuthAttempt(clientId, now = Date.now()) {
  const key = clientId || 'unknown';
  const recentAttempts = (attemptsByClient.get(key) || [])
    .filter((timestamp) => timestamp > now - WINDOW_MS);

  if (recentAttempts.length >= MAX_ATTEMPTS) {
    attemptsByClient.set(key, recentAttempts);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((recentAttempts[0] + WINDOW_MS - now) / 1000),
      ),
    };
  }

  recentAttempts.push(now);
  attemptsByClient.set(key, recentAttempts);
  if (attemptsByClient.size > MAX_TRACKED_CLIENTS) {
    for (const [client, timestamps] of attemptsByClient) {
      if (!timestamps.some((timestamp) => timestamp > now - WINDOW_MS)) {
        attemptsByClient.delete(client);
      }
      if (attemptsByClient.size <= MAX_TRACKED_CLIENTS) break;
    }
    if (attemptsByClient.size > MAX_TRACKED_CLIENTS) {
      const oldestClient = attemptsByClient.keys().next().value;
      if (oldestClient !== undefined) attemptsByClient.delete(oldestClient);
    }
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function clearAuthRateLimitState() {
  attemptsByClient.clear();
}

export default function authRateLimit(req, res, next) {
  const result = consumeAuthAttempt(req.ip || req.socket.remoteAddress);
  if (!result.allowed) {
    next(new HttpError(
      429,
      'Too many authentication attempts. Please wait before trying again.',
      { retryAfterSeconds: result.retryAfterSeconds },
    ));
    return;
  }
  next();
}
