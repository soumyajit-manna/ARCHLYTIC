import { Router } from 'express';
import { body } from 'express-validator';
import {
  getCurrentUser,
  changePassword,
  deleteAccount,
  login,
  logout,
  register,
  updateProfile,
} from '../controllers/authController.js';
import authRateLimit from '../middleware/authRateLimit.js';
import requireAuth from '../middleware/requireAuth.js';
import optionalAuth from '../middleware/optionalAuth.js';
import validateRequest from '../middleware/validateRequest.js';

const router = Router();

const emailRule = () => body('email')
  .isString()
  .withMessage('Email is required.')
  .bail()
  .trim()
  .isEmail()
  .withMessage('Enter a valid email address.')
  .bail()
  .customSanitizer((email) => email.toLowerCase());

router.post(
  '/register',
  authRateLimit,
  [
    body('name')
      .isString()
      .withMessage('Name is required.')
      .bail()
      .trim()
      .isLength({ min: 2, max: 80 })
      .withMessage('Name must be between 2 and 80 characters.'),
    emailRule(),
    body('password')
      .isString()
      .withMessage('Password is required.')
      .bail()
      .isStrongPassword({
        minLength: 8,
        minLowercase: 1,
        minUppercase: 1,
        minNumbers: 1,
        minSymbols: 0,
      })
      .withMessage('Use at least 8 characters with an uppercase letter, a lowercase letter, and a number.')
      .bail()
      .custom((password) => Buffer.byteLength(password, 'utf8') <= 72)
      .withMessage('Password cannot exceed 72 bytes.'),
  ],
  validateRequest,
  register,
);

router.post(
  '/login',
  authRateLimit,
  [
    emailRule(),
    body('password')
      .isString()
      .withMessage('Password is required.')
      .bail()
      .notEmpty()
      .withMessage('Password is required.')
      .bail()
      .custom((password) => Buffer.byteLength(password, 'utf8') <= 72)
      .withMessage('Password cannot exceed 72 bytes.'),
  ],
  validateRequest,
  login,
);

router.post('/logout', optionalAuth, logout);
router.get('/me', requireAuth, getCurrentUser);
router.patch(
  '/profile',
  requireAuth,
  [
    body('name')
      .isString()
      .withMessage('Name is required.')
      .bail()
      .trim()
      .isLength({ min: 2, max: 80 })
      .withMessage('Name must be between 2 and 80 characters.'),
  ],
  validateRequest,
  updateProfile,
);
router.patch(
  '/password',
  requireAuth,
  authRateLimit,
  [
    body('currentPassword')
      .isString()
      .withMessage('Current password is required.')
      .bail()
      .notEmpty()
      .withMessage('Current password is required.')
      .bail()
      .custom((password) => Buffer.byteLength(password, 'utf8') <= 72)
      .withMessage('Current password is invalid.'),
    body('newPassword')
      .isString()
      .withMessage('New password is required.')
      .bail()
      .isStrongPassword({
        minLength: 8,
        minLowercase: 1,
        minUppercase: 1,
        minNumbers: 1,
        minSymbols: 0,
      })
      .withMessage('Use at least 8 characters with an uppercase letter, a lowercase letter, and a number.')
      .bail()
      .custom((password) => Buffer.byteLength(password, 'utf8') <= 72)
      .withMessage('Password cannot exceed 72 bytes.')
      .bail()
      .custom((password, { req }) => password !== req.body.currentPassword)
      .withMessage('Choose a new password different from your current password.'),
  ],
  validateRequest,
  changePassword,
);
router.delete(
  '/account',
  requireAuth,
  authRateLimit,
  [
    body('currentPassword')
      .isString()
      .withMessage('Current password is required.')
      .bail()
      .notEmpty()
      .withMessage('Current password is required.')
      .bail()
      .custom((password) => Buffer.byteLength(password, 'utf8') <= 72)
      .withMessage('Current password is invalid.'),
    body('confirmation')
      .isString()
      .withMessage('Type DELETE to confirm account deletion.')
      .bail()
      .equals('DELETE')
      .withMessage('Type DELETE to confirm account deletion.'),
  ],
  validateRequest,
  deleteAccount,
);

export default router;
