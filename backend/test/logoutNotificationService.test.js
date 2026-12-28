import assert from 'node:assert/strict';
import test from 'node:test';
import { createLogoutNotificationService } from '../src/services/logoutNotificationService.js';

function createMemoryNotificationModel() {
  const records = new Map();
  return {
    records,
    async create(notification) {
      records.set(String(records.size), notification);
    },
    async updateOne(filter, update) {
      if (!records.has(filter.idempotencyKey)) {
        records.set(filter.idempotencyKey, update.$setOnInsert);
      }
    },
    async exists(filter) {
      return records.has(filter.idempotencyKey);
    },
  };
}

test('logout notifications are deduplicated for the same user and request ID', async () => {
  const Notification = createMemoryNotificationModel();
  const createLogoutNotification = createLogoutNotificationService(Notification);
  const request = {
    userId: 'user-1',
    requestId: '71e6d5df-2acd-46db-a6e5-51dfde95e954',
  };

  await createLogoutNotification(request);
  await createLogoutNotification(request);

  assert.equal(Notification.records.size, 1);
});

test('logout notification request IDs are scoped to the user', async () => {
  const Notification = createMemoryNotificationModel();
  const createLogoutNotification = createLogoutNotificationService(Notification);
  const requestId = '71e6d5df-2acd-46db-a6e5-51dfde95e954';

  await createLogoutNotification({ userId: 'user-1', requestId });
  await createLogoutNotification({ userId: 'user-2', requestId });

  assert.equal(Notification.records.size, 2);
});

test('logout without a valid request ID preserves notification behavior', async () => {
  const Notification = createMemoryNotificationModel();
  const createLogoutNotification = createLogoutNotificationService(Notification);

  await createLogoutNotification({ userId: 'user-1', requestId: '' });

  assert.equal(Notification.records.size, 1);
  assert.equal([...Notification.records.values()][0].title, 'Session ended');
});
