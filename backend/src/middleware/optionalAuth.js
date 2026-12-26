import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { authCookieName, isAuthSessionCurrent, verifyAuthToken } from '../utils/auth.js';

export default async function optionalAuth(req, res, next) {
  const token = req.cookies?.[authCookieName];
  if (!token) {
    next();
    return;
  }

  try {
    const payload = verifyAuthToken(token);
    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof payload.sub !== 'string' ||
      mongoose.connection.readyState !== 1
    ) {
      next();
      return;
    }
    const user = await User.findById(payload.sub);
    if (user && isAuthSessionCurrent(payload.ver, user.sessionVersion)) {
      req.user = user;
    }
  } catch (error) {
    if (!(error instanceof jwt.JsonWebTokenError)) {
      next(error);
      return;
    }
  }
  next();
}
