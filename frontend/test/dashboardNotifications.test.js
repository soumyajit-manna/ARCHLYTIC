import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dashboardNotificationReducer,
  MAX_DASHBOARD_NOTIFICATIONS,
} from '../src/utils/dashboardNotifications.js';

test('adds newest notifications first and caps session history', () => {
  let notifications = [];
  for (let index = 0; index < MAX_DASHBOARD_NOTIFICATIONS + 1; index += 1) {
    notifications = dashboardNotificationReducer(notifications, {
      type: 'add',
      notification: { id: `notification-${index}`, read: false },
    });
  }

  assert.equal(notifications.length, MAX_DASHBOARD_NOTIFICATIONS);
  assert.equal(notifications[0].id, `notification-${MAX_DASHBOARD_NOTIFICATIONS}`);
  assert.equal(notifications.at(-1).id, 'notification-1');
});

test('marks one or all notifications read and clears the session list', () => {
  const notifications = [
    { id: 'saved', read: false },
    { id: 'assistant', read: false },
  ];
  const oneRead = dashboardNotificationReducer(notifications, { type: 'read', id: 'saved' });

  assert.deepEqual(oneRead, [
    { id: 'saved', read: true },
    { id: 'assistant', read: false },
  ]);
  assert.ok(dashboardNotificationReducer(oneRead, { type: 'read-all' }).every(({ read }) => read));
  assert.deepEqual(dashboardNotificationReducer(oneRead, { type: 'clear' }), []);
});
