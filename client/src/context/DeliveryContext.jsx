import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import { useToast } from '../components/ui/Toast';
import { api } from '../lib/api';

const DeliveryContext = createContext({
  activeRulesCount: 0,
  autoApprovedBadgeCount: 0,
  lastAutoApprovedEvent: null,
  refreshActiveRulesCount: () => {},
  clearAutoApprovedBadge: () => {},
});

export const DeliveryProvider = ({ children }) => {
  const { user, token } = useAuth();
  const { socket, isConnected } = useSocket();
  const toast = useToast();

  const [activeRulesCount, setActiveRulesCount] = useState(0);
  const [autoApprovedBadgeCount, setAutoApprovedBadgeCount] = useState(0);
  const [lastAutoApprovedEvent, setLastAutoApprovedEvent] = useState(null);

  const refreshActiveRulesCount = useCallback(async () => {
    if (!token || !user || user.role !== 'resident') {
      setActiveRulesCount(0);
      return;
    }

    try {
      const data = await api.get('/api/resident/delivery-rules');
      setActiveRulesCount((data.rules || []).length);
    } catch (err) {
      console.error('[DeliveryContext] Error fetching delivery rules count:', err);
    }
  }, [token, user]);

  useEffect(() => {
    refreshActiveRulesCount();
  }, [refreshActiveRulesCount]);

  useEffect(() => {
    if (isConnected && user?.role === 'resident') {
      refreshActiveRulesCount();
    }
  }, [isConnected, user, refreshActiveRulesCount]);

  const clearAutoApprovedBadge = useCallback(() => {
    setAutoApprovedBadgeCount(0);
  }, []);

  useEffect(() => {
    if (!socket || user?.role !== 'resident') return;

    const handleDeliveryAutoApproved = (data) => {
      setAutoApprovedBadgeCount((prev) => prev + 1);
      setLastAutoApprovedEvent({ data, timestamp: Date.now() });
      toast.success(
        `${data.company} delivery (${data.visitor_name}) was auto-approved at the gate.`,
        'Delivery Auto-approved'
      );
    };

    socket.on('delivery:auto_approved', handleDeliveryAutoApproved);
    return () => {
      socket.off('delivery:auto_approved', handleDeliveryAutoApproved);
    };
  }, [socket, user, toast]);

  return (
    <DeliveryContext.Provider
      value={{
        activeRulesCount,
        autoApprovedBadgeCount,
        lastAutoApprovedEvent,
        refreshActiveRulesCount,
        clearAutoApprovedBadge,
      }}
    >
      {children}
    </DeliveryContext.Provider>
  );
};

export const useDeliveries = () => useContext(DeliveryContext);
export default DeliveryContext;
