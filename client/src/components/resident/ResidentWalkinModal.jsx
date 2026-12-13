import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../ui/Toast';
import { api } from '../../lib/api';
import { closePushNotificationByTag } from '../../lib/pushNotifications';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import {
  Bell,
  CheckCircle,
  XCircle,
  Clock,
  User,
  Phone,
  ShieldAlert,
  Home,
} from 'lucide-react';

export const ResidentWalkinModal = () => {
  const { user } = useAuth();
  const { socket, isConnected } = useSocket();
  const toast = useToast();

  const [queue, setQueue] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(60);

  const originalTitleRef = useRef(document.title);

  // Fetch pending walk-ins from REST API
  const fetchPendingWalkins = useCallback(async () => {
    if (user?.role !== 'resident') return;
    try {
      const data = await api.get('/api/resident/walkins/pending');
      const activeWalkins = (data.walkins || []).filter((w) => {
        const ageSec = Math.floor((Date.now() - new Date(w.created_at).getTime()) / 1000);
        return ageSec < 60;
      });

      setQueue((prev) => {
        // Merge without duplicates
        const existingIds = new Set(prev.map((item) => item.id));
        const newItems = activeWalkins.filter((w) => !existingIds.has(w.id));
        return [...prev, ...newItems];
      });
    } catch (err) {
      console.error('[ResidentWalkinModal] Failed to fetch pending walk-ins:', err.message);
    }
  }, [user]);

  // Initial fetch on mount & whenever user or connection status changes
  useEffect(() => {
    if (user?.role === 'resident') {
      fetchPendingWalkins();
    }
  }, [user, fetchPendingWalkins]);

  // Re-fetch when socket reconnects
  useEffect(() => {
    if (isConnected && user?.role === 'resident') {
      fetchPendingWalkins();
    }
  }, [isConnected, user, fetchPendingWalkins]);

  // Socket event listeners
  useEffect(() => {
    if (!socket || user?.role !== 'resident') return;

    const handleWalkinRequest = (requestData) => {
      setQueue((prev) => {
        if (prev.some((item) => item.id === requestData.id)) {
          return prev;
        }
        return [...prev, requestData];
      });
    };

    const handleWalkinResolved = (resolvedData) => {
      setQueue((prev) => prev.filter((item) => item.id !== resolvedData.id));
      closePushNotificationByTag(`walkin-${resolvedData.id}`);
    };

    const handleWalkinExpired = (expiredData) => {
      setQueue((prev) => prev.filter((item) => item.id !== expiredData.id));
      closePushNotificationByTag(`walkin-${expiredData.id}`);
    };

    socket.on('walkin:request', handleWalkinRequest);
    socket.on('walkin:resolved', handleWalkinResolved);
    socket.on('walkin:expired', handleWalkinExpired);

    return () => {
      socket.off('walkin:request', handleWalkinRequest);
      socket.off('walkin:resolved', handleWalkinResolved);
      socket.off('walkin:expired', handleWalkinExpired);
    };
  }, [socket, user]);

  const currentRequest = queue[0] || null;

  // Document title management
  useEffect(() => {
    if (currentRequest) {
      document.title = '🔔 Visitor at the gate';
    } else {
      document.title = originalTitleRef.current || 'SocietyHub';
    }

    return () => {
      document.title = originalTitleRef.current || 'SocietyHub';
    };
  }, [currentRequest]);

  // Live countdown timer for current request
  useEffect(() => {
    if (!currentRequest) {
      setSecondsLeft(60);
      return;
    }

    const calculateRemaining = () => {
      const created = new Date(currentRequest.created_at).getTime();
      const elapsed = Math.floor((Date.now() - created) / 1000);
      return Math.max(0, 60 - elapsed);
    };

    setSecondsLeft(calculateRemaining());

    const interval = setInterval(() => {
      const remaining = calculateRemaining();
      setSecondsLeft(remaining);

      if (remaining <= 0) {
        clearInterval(interval);
        // Request expired locally, remove from queue
        setQueue((prev) => prev.filter((item) => item.id !== currentRequest.id));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [currentRequest]);

  // Handle Approve / Deny decision
  const handleDecision = async (decision) => {
    if (!currentRequest) return;

    setIsSubmitting(true);
    try {
      const res = await api.post(`/api/resident/walkins/${currentRequest.id}/decision`, {
        decision,
      });

      if (decision === 'approved') {
        toast.success(
          `Entry approved for ${currentRequest.visitor_name}. Guard has been notified.`,
          'Visitor Approved'
        );
      } else {
        toast.info(
          `Entry denied for ${currentRequest.visitor_name}.`,
          'Visitor Denied'
        );
      }

      // Remove from queue
      setQueue((prev) => prev.filter((item) => item.id !== currentRequest.id));
    } catch (err) {
      toast.error(err.message || 'This request may have expired or was already decided.');
      // Remove stale request from queue
      setQueue((prev) => prev.filter((item) => item.id !== currentRequest.id));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (user?.role !== 'resident' || !currentRequest) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-teal-deep/70 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-floating border border-border overflow-hidden animate-scale-in">
        {/* Urgent Attention Header */}
        <div className="bg-gradient-to-r from-teal-900 to-teal-800 text-white p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-accent text-white flex items-center justify-center animate-pulse">
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base leading-tight">Visitor at the Gate</h3>
                <p className="text-xs text-slate-300">Guard requesting entry approval</p>
              </div>
            </div>

            {/* Countdown Badge */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full font-mono font-bold text-xs shadow-inner ${
                secondsLeft <= 15
                  ? 'bg-rose-500/30 text-rose-200 border border-rose-400 animate-pulse'
                  : 'bg-white/15 text-white border border-white/20'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{secondsLeft}s left</span>
            </div>
          </div>

          {queue.length > 1 && (
            <div className="mt-3 inline-block px-2.5 py-0.5 rounded text-[11px] font-medium bg-white/20 text-white">
              Request 1 of {queue.length} in queue
            </div>
          )}
        </div>

        {/* Visitor Details Card */}
        <div className="p-6 space-y-5">
          <div className="bg-canvas border border-border rounded-xl p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                  Visitor Name
                </span>
                <span className="text-lg font-bold text-teal-deep">
                  {currentRequest.visitor_name}
                </span>
              </div>
              <Badge variant="accent" size="sm">
                {currentRequest.purpose === 'Delivery' && currentRequest.company
                  ? `${currentRequest.company} delivery`
                  : currentRequest.purpose || 'Guest'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/60 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Phone</span>
                <span className="font-mono font-medium text-slate-700">
                  {currentRequest.visitor_phone || 'Not provided'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Flat Target</span>
                <span className="font-medium text-slate-700">
                  {currentRequest.flat?.block} - {currentRequest.flat?.number}
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs text-center text-slate-500">
            Does this visitor have your permission to enter the society?
          </p>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => handleDecision('denied')}
              className="py-3 border-rose-300 text-rose-700 hover:bg-rose-50 hover:border-rose-400 font-semibold"
            >
              <XCircle className="w-4 h-4 mr-1.5 text-rose-600" />
              Deny
            </Button>

            <Button
              type="button"
              variant="primary"
              disabled={isSubmitting}
              onClick={() => handleDecision('approved')}
              className="py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-subtle"
            >
              <CheckCircle className="w-4 h-4 mr-1.5" />
              Approve
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResidentWalkinModal;
