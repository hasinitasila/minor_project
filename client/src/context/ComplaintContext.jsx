import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import { useToast } from '../components/ui/Toast';
import { api } from '../lib/api';

const ComplaintContext = createContext({
  adminOpenCount: 0,
  fetchAdminOpenCount: () => {},
  lastComplaintEvent: null,
});

export const ComplaintProvider = ({ children }) => {
  const { user, token } = useAuth();
  const { socket, isConnected } = useSocket();
  const toast = useToast();

  const [adminOpenCount, setAdminOpenCount] = useState(0);
  const [lastComplaintEvent, setLastComplaintEvent] = useState(null);

  const fetchAdminOpenCount = useCallback(async () => {
    if (!token || !user || user.role !== 'admin') {
      setAdminOpenCount(0);
      return;
    }

    try {
      const data = await api.get('/api/admin/complaints?pageSize=1');
      setAdminOpenCount(data.counts?.open || 0);
    } catch (err) {
      console.error('[ComplaintContext] Error fetching admin open count:', err);
    }
  }, [token, user]);

  useEffect(() => {
    fetchAdminOpenCount();
  }, [fetchAdminOpenCount]);

  useEffect(() => {
    if (isConnected && user?.role === 'admin') {
      fetchAdminOpenCount();
    }
  }, [isConnected, user, fetchAdminOpenCount]);

  // Socket listeners for real-time updates
  useEffect(() => {
    if (!socket || !user) return;

    if (user.role === 'admin') {
      const handleComplaintNew = (data) => {
        setAdminOpenCount((prev) => prev + 1);
        setLastComplaintEvent({ type: 'new', data, timestamp: Date.now() });
        const flatInfo = data.flat ? ` (${data.flat.block}-${data.flat.number})` : '';
        toast.info(
          `${data.title}${flatInfo} - ${data.priority?.toUpperCase()} Priority`,
          'New Complaint Raised'
        );
      };

      const handleComplaintUpdated = (data) => {
        fetchAdminOpenCount();
        setLastComplaintEvent({ type: 'updated', data, timestamp: Date.now() });
        toast.info(`Complaint #${data.id} has new activity`, 'Complaint Updated');
      };

      socket.on('complaint:new', handleComplaintNew);
      socket.on('complaint:updated', handleComplaintUpdated);

      return () => {
        socket.off('complaint:new', handleComplaintNew);
        socket.off('complaint:updated', handleComplaintUpdated);
      };
    }

    if (user.role === 'resident') {
      const handleResidentComplaintUpdated = (data) => {
        setLastComplaintEvent({ type: 'updated', data, timestamp: Date.now() });
        toast.info('Your complaint status or comments were updated', 'Complaint Updated');
      };

      socket.on('complaint:updated', handleResidentComplaintUpdated);

      return () => {
        socket.off('complaint:updated', handleResidentComplaintUpdated);
      };
    }
  }, [socket, user, toast, fetchAdminOpenCount]);

  return (
    <ComplaintContext.Provider
      value={{
        adminOpenCount,
        fetchAdminOpenCount,
        lastComplaintEvent,
      }}
    >
      {children}
    </ComplaintContext.Provider>
  );
};

export const useComplaints = () => useContext(ComplaintContext);
export default ComplaintContext;
