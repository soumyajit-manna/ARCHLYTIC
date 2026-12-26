import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';
import {
  authCookieName,
  isAuthSessionCurrent,
  verifyAuthToken,
} from '../utils/auth.js';

export default async function requireAuth(req, res, next) {
  const token = req.cookies?.[authCookieName];
  if (!token) {
    next(new HttpError(401, 'Authentication required.'));
    return;
  }

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      next(new HttpError(401, 'Invalid or expired authentication session.'));
      return;
    }

    next(error);
    return;
  }

  if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string') {
    next(new HttpError(401, 'Invalid or expired authentication session.'));
    return;
  }

  if (mongoose.connection.readyState !== 1) {
    next(new HttpError(503, 'Authentication service is temporarily unavailable.'));
    return;
  }

  try {
    const user = await User.findById(payload.sub);
    if (!user) {
      next(new HttpError(401, 'Invalid or expired authentication session.'));
      return;
    }
    if (!isAuthSessionCurrent(payload.ver, user.sessionVersion)) {
      next(new HttpError(401, 'This session has expired. Please sign in again.'));
      return;
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}
