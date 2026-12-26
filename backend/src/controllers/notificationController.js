import Notification from '../models/Notification.js';

export async function listNotifications(req, res) {
  const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 50);
  const offset = Math.max(Number(req.query.offset || 0), 0);
  const [notificationsWithExtra, unreadCount] = await Promise.all([
    Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1, _id: -1 })
      .skip(offset)
      .limit(limit + 1)
      .lean(),
    Notification.countDocuments({ userId: req.user._id, read: false }),
  ]);
  const hasMore = notificationsWithExtra.length > limit;
  const notifications = notificationsWithExtra.slice(0, limit);

  res.status(200).json({
    success: true,
    data: {
      notifications: notifications.map((notification) => ({
        id: notification._id.toString(),
        kind: notification.type,
        title: notification.title,
        message: notification.message,
        href: notification.href || undefined,
        createdAt: notification.createdAt,
        read: notification.read,
      })),
      unreadCount,
      nextOffset: offset + notifications.length,
      hasMore,
    },
  });
}

export async function markNotificationRead(req, res) {
  await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { read: true },
  );
  res.status(200).json({ success: true });
}

export async function markAllNotificationsRead(req, res) {
  await Notification.updateMany({ userId: req.user._id, read: false }, { read: true });
  res.status(200).json({ success: true });
}

export async function clearNotifications(req, res) {
  await Notification.deleteMany({ userId: req.user._id });
  res.status(200).json({ success: true });
}
