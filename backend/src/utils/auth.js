import jwt from 'jsonwebtoken';
import HttpError from './HttpError.js';

export const authCookieName = 'repolens_token';
export const jwtIssuer = 'repolens';
export const jwtAudience = 'repolens';

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new HttpError(
      503,
      'Authentication is not configured. Set a JWT_SECRET of at least 32 characters.',
    );
  }

  return secret;
}

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/',
  };
}

export function createAuthToken(userId, sessionVersion = 0) {
  return jwt.sign(
    { sub: userId.toString(), ver: sessionVersion },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      audience: jwtAudience,
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      issuer: jwtIssuer,
    },
  );
}

export function setAuthCookie(res, userId, sessionVersion = 0) {
  const token = createAuthToken(userId, sessionVersion);
  const payload = jwt.decode(token);

  res.cookie(authCookieName, token, {
    ...getAuthCookieOptions(),
    maxAge: Math.max(payload.exp * 1000 - Date.now(), 0),
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(authCookieName, getAuthCookieOptions());
}

export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret(), {
    algorithms: ['HS256'],
    audience: jwtAudience,
    issuer: jwtIssuer,
  });
}

export function isAuthSessionCurrent(tokenVersion, userVersion) {
  const expectedTokenVersion = tokenVersion ?? 0;
  const currentUserVersion = userVersion ?? 0;
  return (
    Number.isInteger(expectedTokenVersion) &&
    Number.isInteger(currentUserVersion) &&
    expectedTokenVersion === currentUserVersion
  );
}
