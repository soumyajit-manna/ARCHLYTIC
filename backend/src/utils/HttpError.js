export default class HttpError extends Error {
  constructor(statusCode, message, metadata = {}) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.retryAfterSeconds = metadata.retryAfterSeconds;
  }
}
