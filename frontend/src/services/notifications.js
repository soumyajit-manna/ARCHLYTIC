import api from './api.js';

export async function listNotifications({ limit = 20, offset = 0, signal } = {}) {
  const response = await api.get('/notifications', {
    params: { limit, offset },
    signal,
  });
  return response.data.data;
}

export async function markNotificationRead(id) {
  await api.patch(`/notifications/${encodeURIComponent(id)}`);
}

export async function markAllNotificationsRead() {
  await api.patch('/notifications/read-all');
}

export async function clearNotifications() {
  await api.delete('/notifications');
}
