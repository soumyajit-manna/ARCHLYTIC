export const MAX_DASHBOARD_NOTIFICATIONS = 25;

export function dashboardNotificationReducer(notifications, action) {
  switch (action.type) {
    case 'hydrate':
      return action.notifications;
    case 'append':
      return [...notifications, ...action.notifications];
    case 'add':
      return [action.notification, ...notifications].slice(0, MAX_DASHBOARD_NOTIFICATIONS);
    case 'read':
      return notifications.map((notification) => (
        notification.id === action.id ? { ...notification, read: true } : notification
      ));
    case 'read-all':
      return notifications.map((notification) => (
        notification.read ? notification : { ...notification, read: true }
      ));
    case 'clear':
      return [];
    default:
      return notifications;
  }
}
