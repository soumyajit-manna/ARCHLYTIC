import HttpError from '../utils/HttpError.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  let statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
  let message = error.message || 'Internal server error.';
  const isSafeHttpError = error instanceof HttpError;

  if (error.code === 11000) {
    statusCode = 409;
    message = 'An account with this email already exists.';
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body must contain valid JSON.';
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body is too large.';
  } else if (error.name === 'ValidationError') {
    statusCode = 400;
    message = 'Submitted user information is invalid.';
  } else if (
    error.name === 'MongoServerSelectionError' ||
    error.name === 'MongoNetworkError' ||
    error.name === 'MongoNetworkTimeoutError'
  ) {
    statusCode = 503;
    message = 'Authentication service is temporarily unavailable.';
  }

  if (statusCode >= 500) {
    console.error(`[api] ${error.name || 'Error'} while handling ${req.method} ${req.path}`);
  }

  const response = {
    success: false,
    message: statusCode >= 500 && !isSafeHttpError
      ? statusCode === 503
        ? 'Service temporarily unavailable.'
        : 'Internal server error.'
      : message,
  };

  if (statusCode === 429 && Number.isInteger(error.retryAfterSeconds)) {
    response.retryAfterSeconds = error.retryAfterSeconds;
    res.set('Retry-After', String(error.retryAfterSeconds));
  }

  res.status(statusCode).json(response);
}
