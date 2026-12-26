import HttpError from '../utils/HttpError.js';

const WINDOW_MS = 5 * 60 * 1000;
const MAX_REQUESTS = 8;
const MAX_TRACKED_USERS = 5000;
const requestsByUser = new Map();

export function consumeAiRequest(userId, now = Date.now()) {
  const recentRequests = (requestsByUser.get(userId) || [])
    .filter((timestamp) => timestamp > now - WINDOW_MS);

  if (recentRequests.length >= MAX_REQUESTS) {
    requestsByUser.set(userId, recentRequests);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((recentRequests[0] + WINDOW_MS - now) / 1000),
      ),
    };
  }

  recentRequests.push(now);
  requestsByUser.set(userId, recentRequests);
  if (requestsByUser.size > MAX_TRACKED_USERS) {
    for (const [trackedUser, timestamps] of requestsByUser) {
      if (!timestamps.some((timestamp) => timestamp > now - WINDOW_MS)) {
        requestsByUser.delete(trackedUser);
      }
      if (requestsByUser.size <= MAX_TRACKED_USERS) break;
    }
    if (requestsByUser.size > MAX_TRACKED_USERS) {
      const oldestUser = requestsByUser.keys().next().value;
      if (oldestUser !== undefined) requestsByUser.delete(oldestUser);
    }
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function clearAiRateLimitState() {
  requestsByUser.clear();
}

export function clearAiRequestState(userId) {
  requestsByUser.delete(userId?.toString());
}

export default function aiRateLimit(req, res, next) {
  const userId = req.user?._id?.toString();
  if (!userId) {
    next(new HttpError(401, 'Authentication required.'));
    return;
  }

  const result = consumeAiRequest(userId);
  if (!result.allowed) {
    next(new HttpError(
      429,
      'AI request limit reached. Please wait before sending another request.',
      { retryAfterSeconds: result.retryAfterSeconds },
    ));
    return;
  }
  next();
}
