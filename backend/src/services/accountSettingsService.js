import mongoose from 'mongoose';
import User from '../models/User.js';
import SavedRepository from '../models/SavedRepository.js';
import AiConversation from '../models/AiConversation.js';
import AiConversationTurn from '../models/AiConversationTurn.js';
import HttpError from '../utils/HttpError.js';
import { isAuthSessionCurrent } from '../utils/auth.js';

function isTransactionUnsupported(error) {
  return error?.code === 20 || error?.errorResponse?.code === 20;
}

async function deleteUserData({
  userId,
  session,
  UserModel,
  SavedRepositoryModel,
  ConversationModel,
  TurnModel,
}) {
  const options = session ? { session } : {};
  await TurnModel.deleteMany({ userId }, options);
  await ConversationModel.deleteMany({ userId }, options);
  await SavedRepositoryModel.deleteMany({ userId }, options);
  const result = await UserModel.deleteOne({ _id: userId }, options);
  if (result.deletedCount !== 1) {
    throw new HttpError(404, 'Account not found.');
  }
}

export function createAccountSettingsService({
  UserModel = User,
  SavedRepositoryModel = SavedRepository,
  ConversationModel = AiConversation,
  TurnModel = AiConversationTurn,
  mongooseInstance = mongoose,
} = {}) {
  return {
    async updateProfile({ user, name }) {
      user.name = name;
      await user.save();
      return user;
    },

    async deleteAccount({ userId, currentPassword, sessionVersion }) {
      const user = await UserModel.findById(userId).select('+password');
      if (!user || !isAuthSessionCurrent(sessionVersion, user.sessionVersion)) {
        throw new HttpError(401, 'Your session has expired. Please sign in again.');
      }
      if (!(await user.comparePassword(currentPassword))) {
        throw new HttpError(401, 'Current password is incorrect.');
      }

      const session = await mongooseInstance.startSession();
      try {
        try {
          await session.withTransaction(
            () => deleteUserData({
              userId,
              session,
              UserModel,
              SavedRepositoryModel,
              ConversationModel,
              TurnModel,
            }),
            {
              readConcern: { level: 'snapshot' },
              writeConcern: { w: 'majority' },
            },
          );
        } catch (error) {
          if (!isTransactionUnsupported(error)) {
            throw error;
          }
          await deleteUserData({
            userId,
            UserModel,
            SavedRepositoryModel,
            ConversationModel,
            TurnModel,
          });
        }
      } catch (error) {
        if (error instanceof HttpError) {
          throw error;
        }
        throw new HttpError(
          503,
          'Account deletion could not be confirmed. Try signing in to check; if the account is still active, retry deletion.',
        );
      } finally {
        await session.endSession();
      }
    },

    async changePassword({ userId, currentPassword, newPassword }) {
      const user = await UserModel.findById(userId).select('+password');
      if (!user) {
        throw new HttpError(401, 'Authentication required.');
      }
      if (!(await user.comparePassword(currentPassword))) {
        throw new HttpError(401, 'Current password is incorrect.');
      }
      if (currentPassword === newPassword) {
        throw new HttpError(400, 'Choose a new password different from your current password.');
      }

      user.password = newPassword;
      user.sessionVersion = (user.sessionVersion || 0) + 1;
      await user.save();
      return user;
    },
  };
}
