import mongoose from 'mongoose';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';
import {
  clearAuthCookie,
  getJwtSecret,
  setAuthCookie,
} from '../utils/auth.js';
import { createAccountSettingsService } from '../services/accountSettingsService.js';
import { clearAiRequestState } from '../middleware/aiRateLimit.js';
import Notification from '../models/Notification.js';

const accountSettingsService = createAccountSettingsService();

function ensureDatabaseConnection() {
  if (mongoose.connection.readyState !== 1) {
    throw new HttpError(503, 'Authentication service is temporarily unavailable.');
  }
}

function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatar: user.avatar || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function register(req, res) {
  getJwtSecret();
  ensureDatabaseConnection();

  const { name, email, password } = req.body;
  await User.init();
  if (await User.exists({ email })) {
    throw new HttpError(409, 'An account with this email already exists.');
  }

  const user = await User.create({ name, email, password });
  setAuthCookie(res, user.id, user.sessionVersion);

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    user: toPublicUser(user),
  });
}

export async function login(req, res) {
  getJwtSecret();
  ensureDatabaseConnection();

  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    throw new HttpError(401, 'Invalid email or password.');
  }

  setAuthCookie(res, user.id, user.sessionVersion);

  res.status(200).json({
    success: true,
    message: 'Signed in successfully.',
    user: toPublicUser(user),
  });
}

export async function logout(req, res) {
  if (req.user && mongoose.isValidObjectId(req.user._id)) {
    await Notification.create({
      userId: req.user._id,
      type: 'session',
      title: 'Session ended',
      message: 'You signed out of your RepoLens account.',
    });
  }
  clearAuthCookie(res);
  res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
}

export function getCurrentUser(req, res) {
  res.status(200).json({
    success: true,
    user: toPublicUser(req.user),
  });
}

export async function updateProfile(req, res) {
  const user = await accountSettingsService.updateProfile({
    user: req.user,
    name: req.body.name,
  });
  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    user: toPublicUser(user),
  });
}

export async function changePassword(req, res) {
  const user = await accountSettingsService.changePassword({
    userId: req.user.id,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
  });
  setAuthCookie(res, user.id, user.sessionVersion);
  res.status(200).json({
    success: true,
    message: 'Password changed successfully. Other sessions have been signed out.',
    user: toPublicUser(user),
  });
}

export async function deleteAccount(req, res) {
  await accountSettingsService.deleteAccount({
    userId: req.user.id,
    sessionVersion: req.user.sessionVersion,
    currentPassword: req.body.currentPassword,
  });
  clearAiRequestState(req.user.id);
  clearAuthCookie(res);
  res.status(200).json({
    success: true,
    message: 'Your account and all associated data have been permanently deleted.',
  });
}
