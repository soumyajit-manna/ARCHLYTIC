const LOCAL_CLIENT_ORIGIN = 'http://localhost:5173';

export function resolveClientOrigin({
  nodeEnv = process.env.NODE_ENV,
  clientUrl = process.env.CLIENT_URL,
} = {}) {
  const isProduction = nodeEnv === 'production';
  const configuredOrigin = clientUrl?.trim() || (isProduction ? '' : LOCAL_CLIENT_ORIGIN);
  if (!isProduction) return configuredOrigin;

  let url;
  try {
    url = new URL(configuredOrigin);
  } catch {
    throw new Error('Set CLIENT_URL to the HTTPS origin of the production frontend.');
  }

  if (
    url.protocol !== 'https:' ||
    url.origin !== configuredOrigin ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error('CLIENT_URL must be a production HTTPS origin without a path or trailing slash.');
  }
  return url.origin;
}

export function isLocalDevelopmentOrigin(origin) {
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' &&
      url.origin === origin &&
      ['localhost', '127.0.0.1'].includes(url.hostname);
  } catch {
    return false;
  }
}

export function isAllowedClientOrigin(origin, configuredOrigin, nodeEnv) {
  return origin === configuredOrigin ||
    (nodeEnv !== 'production' && Boolean(origin) && isLocalDevelopmentOrigin(origin));
}
