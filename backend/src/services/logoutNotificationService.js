const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export function createLogoutNotificationService(Notification) {
  return async function createLogoutNotification({ userId, requestId }) {
    const notification = {
      userId,
      type: 'session',
      title: 'Session ended',
      message: 'You signed out of your RepoLens account.',
    };

    if (!REQUEST_ID_PATTERN.test(requestId || '')) {
      await Notification.create(notification);
      return;
    }

    const filter = { userId, idempotencyKey: `${userId}:${requestId}` };
    try {
      await Notification.updateOne(filter, {
        $setOnInsert: {
          ...notification,
          idempotencyKey: filter.idempotencyKey,
        },
      }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000 || !(await Notification.exists(filter))) {
        throw error;
      }
    }
  };
}
