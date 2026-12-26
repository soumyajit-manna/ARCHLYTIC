import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { dashboardNotificationReducer } from '../utils/dashboardNotifications.js';
import {
  clearNotifications as clearPersistentNotifications,
  listNotifications,
  markAllNotificationsRead as markAllPersistentNotificationsRead,
  markNotificationRead as markPersistentNotificationRead,
} from '../services/notifications.js';

const DashboardNotificationContext = createContext(null);

export function DashboardNotificationProvider({ children }) {
  const [notifications, dispatch] = useReducer(dashboardNotificationReducer, []);
  const [unreadCount, setUnreadCount] = useState(0);
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMoreNotifications, setHasMoreNotifications] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const sequence = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    listNotifications({ limit: 20, offset: 0, signal: controller.signal })
      .then((page) => {
        if (!controller.signal.aborted) {
          dispatch({ type: 'hydrate', notifications: page.notifications });
          setUnreadCount(page.unreadCount);
          setNextOffset(page.nextOffset);
          setHasMoreNotifications(page.hasMore);
        }
      })
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED' && !controller.signal.aborted) {
          // Keep the provider usable for real-time in-session events.
        }
      });
    return () => controller.abort();
  }, []);

  const addNotification = useCallback((details) => {
    const notification = {
      ...details,
      id: `${Date.now()}-${sequence.current++}`,
      createdAt: new Date().toISOString(),
      read: false,
    };
    dispatch({ type: 'add', notification });
    setUnreadCount((count) => count + 1);
  }, []);

  const markNotificationRead = useCallback((id) => {
    const notification = notifications.find((item) => item.id === id);
    if (notification && !notification.read) {
      setUnreadCount((count) => Math.max(0, count - 1));
    }
    dispatch({ type: 'read', id });
    void markPersistentNotificationRead(id).catch(() => {});
  }, [notifications]);

  const markAllNotificationsRead = useCallback(() => {
    dispatch({ type: 'read-all' });
    setUnreadCount(0);
    void markAllPersistentNotificationsRead().catch(() => {});
  }, []);

  const clearNotifications = useCallback(() => {
    dispatch({ type: 'clear' });
    setUnreadCount(0);
    setNextOffset(0);
    setHasMoreNotifications(false);
    void clearPersistentNotifications().catch(() => {});
  }, []);

  const loadMoreNotifications = useCallback(async () => {
    if (notificationsLoading || !hasMoreNotifications) return;
    setNotificationsLoading(true);
    try {
      const page = await listNotifications({ limit: 20, offset: nextOffset });
      dispatch({ type: 'append', notifications: page.notifications });
      setNextOffset(page.nextOffset);
      setHasMoreNotifications(page.hasMore);
      setUnreadCount(page.unreadCount);
    } finally {
      setNotificationsLoading(false);
    }
  }, [hasMoreNotifications, notificationsLoading, nextOffset]);

  const value = useMemo(() => ({
    notifications,
    unreadCount,
    hasMoreNotifications,
    notificationsLoading,
    loadMoreNotifications,
    addNotification,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
  }), [
    addNotification,
    clearNotifications,
    markAllNotificationsRead,
    markNotificationRead,
    notifications,
    unreadCount,
    hasMoreNotifications,
    notificationsLoading,
    loadMoreNotifications,
  ]);

  return (
    <DashboardNotificationContext.Provider value={value}>
      {children}
    </DashboardNotificationContext.Provider>
  );
}

export function useDashboardNotifications() {
  const context = useContext(DashboardNotificationContext);
  if (!context) {
    throw new Error('useDashboardNotifications must be used within DashboardNotificationProvider.');
  }
  return context;
}
