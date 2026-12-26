import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountSettingsService } from '../src/services/accountSettingsService.js';

function createUser({ currentPasswordMatches = true, sessionVersion = 0 } = {}) {
  return {
    name: 'Existing Name',
    email: 'user@example.com',
    password: 'old-hash',
    sessionVersion,
    comparePassword: async () => currentPasswordMatches,
    save: async function save() {
      this.saved = true;
    },
  };
}

function createService(user) {
  return createAccountSettingsService({
    UserModel: {
      findById: () => ({
        select: async () => user,
      }),
    },
  });
}

function createDeletionService({
  sessionError,
  savedRepositoryError,
  currentPasswordMatches = true,
} = {}) {
  const calls = [];
  const user = createUser({ currentPasswordMatches });
  const session = {
    async withTransaction(operation) {
      if (sessionError) throw sessionError;
      await operation();
    },
    async endSession() {
      calls.push({ model: 'session', operation: 'end' });
    },
  };
  const model = (name) => ({
    async deleteMany(filter, options = {}) {
      calls.push({ model: name, operation: 'deleteMany', filter, options });
      if (name === 'saved' && savedRepositoryError) throw savedRepositoryError;
    },
  });
  const service = createAccountSettingsService({
    UserModel: {
      findById: () => ({ select: async () => user }),
      async deleteOne(filter, options = {}) {
        calls.push({ model: 'user', operation: 'deleteOne', filter, options });
        return { deletedCount: 1 };
      },
    },
    SavedRepositoryModel: model('saved'),
    ConversationModel: model('conversation'),
    TurnModel: model('turn'),
    mongooseInstance: { startSession: async () => session },
  });
  return { calls, service, user };
}

test('profile update changes the name without modifying the email', async () => {
  const user = createUser();
  const service = createService(user);

  await service.updateProfile({ user, name: 'Updated Name' });

  assert.equal(user.name, 'Updated Name');
  assert.equal(user.email, 'user@example.com');
  assert.equal(user.saved, true);
});

test('password change verifies the current password and increments session version', async () => {
  const user = createUser({ sessionVersion: 3 });
  const service = createService(user);

  await service.changePassword({
    userId: 'user-id',
    currentPassword: 'Correct1',
    newPassword: 'NewPassword2',
  });

  assert.equal(user.password, 'NewPassword2');
  assert.equal(user.sessionVersion, 4);
  assert.equal(user.saved, true);
});

test('wrong current password does not change the password or sessions', async () => {
  const user = createUser({ currentPasswordMatches: false, sessionVersion: 2 });
  const service = createService(user);

  await assert.rejects(
    service.changePassword({
      userId: 'user-id',
      currentPassword: 'Wrong1',
      newPassword: 'NewPassword2',
    }),
    { statusCode: 401, message: 'Current password is incorrect.' },
  );

  assert.equal(user.password, 'old-hash');
  assert.equal(user.sessionVersion, 2);
  assert.equal(user.saved, undefined);
});

test('password change rejects reusing the current password', async () => {
  const user = createUser();
  const service = createService(user);

  await assert.rejects(
    service.changePassword({
      userId: 'user-id',
      currentPassword: 'SamePassword1',
      newPassword: 'SamePassword1',
    }),
    { statusCode: 400 },
  );

  assert.equal(user.password, 'old-hash');
  assert.equal(user.saved, undefined);
});

test('account deletion removes chat turns, conversations, saved repositories, then the user in one transaction', async () => {
  const { calls, service } = createDeletionService();

  await service.deleteAccount({
    userId: 'user-id',
    sessionVersion: 0,
    currentPassword: 'Correct1',
  });

  assert.deepEqual(
    calls.filter(({ operation }) => operation !== 'end').map(({ model, operation }) => [model, operation]),
    [
      ['turn', 'deleteMany'],
      ['conversation', 'deleteMany'],
      ['saved', 'deleteMany'],
      ['user', 'deleteOne'],
    ],
  );
  assert.ok(calls.slice(0, 4).every(({ filter }) => String(filter.userId || filter._id) === 'user-id'));
  assert.ok(calls.slice(0, 4).every(({ options }) => options.session));
});

test('account deletion falls back safely on standalone MongoDB and deletes the user last', async () => {
  const { calls, service } = createDeletionService({
    sessionError: Object.assign(new Error('Transactions are unsupported.'), { code: 20 }),
  });

  await service.deleteAccount({
    userId: 'user-id',
    sessionVersion: 0,
    currentPassword: 'Correct1',
  });

  const deletionCalls = calls.filter(({ operation }) => ['deleteMany', 'deleteOne'].includes(operation));
  assert.deepEqual(deletionCalls.map(({ model }) => model), ['turn', 'conversation', 'saved', 'user']);
  assert.ok(deletionCalls.every(({ options }) => !options.session));
});

test('account deletion does not delete the user if a dependent-data purge fails', async () => {
  const { calls, service } = createDeletionService({
    sessionError: Object.assign(new Error('Transactions are unsupported.'), { code: 20 }),
    savedRepositoryError: new Error('Database unavailable.'),
  });

  await assert.rejects(
    service.deleteAccount({
      userId: 'user-id',
      sessionVersion: 0,
      currentPassword: 'Correct1',
    }),
    { statusCode: 503, message: /could not be confirmed/ },
  );

  assert.equal(
    calls.some(({ model, operation }) => model === 'user' && operation === 'deleteOne'),
    false,
  );
});

test('account deletion requires the current password and current session version', async () => {
  const { calls, service } = createDeletionService();

  await assert.rejects(
    service.deleteAccount({
      userId: 'user-id',
      sessionVersion: 1,
      currentPassword: 'Correct1',
    }),
    { statusCode: 401 },
  );
  assert.equal(calls.length, 0);
});

test('account deletion never starts a purge when the current password is incorrect', async () => {
  const { calls, service } = createDeletionService({ currentPasswordMatches: false });

  await assert.rejects(
    service.deleteAccount({
      userId: 'user-id',
      sessionVersion: 0,
      currentPassword: 'Wrong1',
    }),
    { statusCode: 401, message: 'Current password is incorrect.' },
  );

  assert.equal(calls.length, 0);
});
