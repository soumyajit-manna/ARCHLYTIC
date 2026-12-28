import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountRegistrationService } from '../src/services/accountRegistrationService.js';

function createMemoryUserModel({ failAfterInsert = false } = {}) {
  const users = [];
  let shouldFailAfterInsert = failAfterInsert;

  return {
    users,
    async init() {},
    findOne(filter) {
      return {
        select: async () => users.find(
          (user) => user.registrationRequestId === filter.registrationRequestId,
        ) || null,
      };
    },
    async exists({ email }) {
      return users.some((user) => user.email === email);
    },
    async create(details) {
      const user = {
        ...details,
        id: String(users.length + 1),
        sessionVersion: 0,
        async comparePassword(password) {
          return password === this.password;
        },
      };
      users.push(user);

      if (shouldFailAfterInsert) {
        shouldFailAfterInsert = false;
        throw Object.assign(new Error('Duplicate key'), { code: 11000 });
      }
      return user;
    },
  };
}

const account = {
  name: 'Test User',
  email: 'test@example.com',
  password: 'ValidPass123',
  requestId: '71e6d5df-2acd-46db-a6e5-51dfde95e954',
};

test('registration retry returns the original account instead of creating a duplicate', async () => {
  const UserModel = createMemoryUserModel();
  const createAccount = createAccountRegistrationService(UserModel);

  const created = await createAccount(account);
  const replayed = await createAccount(account);

  assert.equal(replayed, created);
  assert.equal(UserModel.users.length, 1);
});

test('registration retry recovers when account creation succeeded before its response was lost', async () => {
  const UserModel = createMemoryUserModel({ failAfterInsert: true });
  const createAccount = createAccountRegistrationService(UserModel);

  const recovered = await createAccount(account);

  assert.equal(recovered.registrationRequestId, account.requestId);
  assert.equal(UserModel.users.length, 1);
});

test('registration retry rejects a reused request ID with different credentials', async () => {
  const UserModel = createMemoryUserModel();
  const createAccount = createAccountRegistrationService(UserModel);

  await createAccount(account);
  await assert.rejects(
    createAccount({ ...account, password: 'DifferentPass123' }),
    { statusCode: 409 },
  );
  assert.equal(UserModel.users.length, 1);
});
