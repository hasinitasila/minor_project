import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import { useToast } from '../components/ui/Toast';
import { api } from '../lib/api';

const NoticeContext = createContext({
  unreadCount: 0,
  fetchUnreadCount: () => {},
  decrementUnreadCount: () => {},
  emergencyBanner: null,
  dismissEmergencyBanner: () => {},
});

export const NoticeProvider = ({ children }) => {
  const { user, token } = useAuth();
  const { socket, isConnected } = useSocket();
  const toast = useToast();

  const [unreadCount, setUnreadCount] = useState(0);
  const [emergencyBanner, setEmergencyBanner] = useState(null);
  const [dismissedEmergencyIds, setDismissedEmergencyIds] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('dismissed_emergencies') || '[]');
    } catch {
      return [];
    }
  });

  const fetchUnreadCount = useCallback(async () => {
    if (!token || !user || (user.role !== 'resident' && user.role !== 'guard')) {
      setUnreadCount(0);
      return;
    }

    try {
      const data = await api.get('/api/notices/unread-count');
      setUnreadCount(data.unread_count || 0);
    } catch (err) {
      console.error('[NoticeContext] Error fetching unread count:', err);
    }
  }, [token, user]);

  // Check for active unread emergency notices on initial load
  const checkInitialEmergency = useCallback(async () => {
    if (!token || !user) return;
    try {
      const data = await api.get('/api/notices?pageSize=5');
      const activeEmergency = data.items?.find(
        (n) => n.category === 'emergency' && !dismissedEmergencyIds.includes(n.id)
      );
      if (activeEmergency) {
        setEmergencyBanner(activeEmergency);
      }
    } catch (err) {
      // Quiet fail if not accessible
    }
  }, [token, user, dismissedEmergencyIds]);

  useEffect(() => {
    fetchUnreadCount();
    checkInitialEmergency();
  }, [fetchUnreadCount, checkInitialEmergency]);

  // Re-fetch on socket reconnect
  useEffect(() => {
    if (isConnected) {
      fetchUnreadCount();
    }
  }, [isConnected, fetchUnreadCount]);

  // Realtime Socket listeners for notice events
  useEffect(() => {
    if (!socket || !user) return;

    const handleNoticeNew = (notice) => {
      // Update unread count for residents and guards
      if (user.role === 'resident' || user.role === 'guard') {
        setUnreadCount((prev) => prev + 1);

        // Toast notification
        if (notice.category === 'emergency') {
          toast.error(notice.title, 'EMERGENCY NOTICE');
        } else {
          toast.info(notice.title, `New Notice: ${notice.category.toUpperCase()}`);
        }
      }

      // If category is emergency, show persistent top banner
      if (notice.category === 'emergency') {
        setEmergencyBanner(notice);
      }
    };

    const handleNoticeUpdated = (notice) => {
      fetchUnreadCount();
      if (emergencyBanner && emergencyBanner.id === notice.id) {
        if (notice.category === 'emergency') {
          setEmergencyBanner(notice);
        } else {
          setEmergencyBanner(null);
        }
      }
    };

    const handleNoticeDeleted = ({ id }) => {
      fetchUnreadCount();
      if (emergencyBanner && emergencyBanner.id === id) {
        setEmergencyBanner(null);
      }
    };

    socket.on('notice:new', handleNoticeNew);
    socket.on('notice:updated', handleNoticeUpdated);
    socket.on('notice:deleted', handleNoticeDeleted);

    return () => {
      socket.off('notice:new', handleNoticeNew);
      socket.off('notice:updated', handleNoticeUpdated);
      socket.off('notice:deleted', handleNoticeDeleted);
    };
  }, [socket, user, toast, emergencyBanner, fetchUnreadCount]);

  const decrementUnreadCount = useCallback(() => {
    setUnreadCount((prev) => Math.max(0, prev - 1));
  }, []);

  const dismissEmergencyBanner = useCallback((noticeId) => {
    setEmergencyBanner(null);
    if (noticeId) {
      setDismissedEmergencyIds((prev) => {
        const updated = [...prev, noticeId];
        sessionStorage.setItem('dismissed_emergencies', JSON.stringify(updated));
        return updated;
      });
    }
  }, []);

  return (
    <NoticeContext.Provider
      value={{
        unreadCount,
        fetchUnreadCount,
        decrementUnreadCount,
        emergencyBanner,
        dismissEmergencyBanner,
      }}
    >
      {children}
    </NoticeContext.Provider>
  );
};

export const useNotices = () => useContext(NoticeContext);
export default NoticeContext;
