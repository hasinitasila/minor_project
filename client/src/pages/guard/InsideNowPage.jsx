import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import {
  LogIn,
  LogOut,
  RefreshCw,
  Home,
  User,
  Clock,
  Inbox,
  AlertCircle,
  Timer,
} from 'lucide-react';

export const InsideNowPage = () => {
  const toast = useToast();

  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [nowTimestamp, setNowTimestamp] = useState(Date.now());
  const [exitingId, setExitingId] = useState(null);

  useEffect(() => {
    document.title = 'Visitors Inside Now — SocietyHub';
  }, []);

  // Fetch visitors currently inside
  const fetchInsideVisits = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    setError(null);
    try {
      const data = await api.get('/api/gate/inside');
      setVisits(data.visits || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch visitors inside.');
      if (!isSilent) toast.error(err.message || 'Error fetching records');
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [toast]);

  // Initial fetch and auto-refresh every 30 seconds
  useEffect(() => {
    fetchInsideVisits(false);

    const interval = setInterval(() => {
      fetchInsideVisits(true);
    }, 30000);

    return () => clearInterval(interval);
  }, [fetchInsideVisits]);

  // Update timer clock every minute for live duration display
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  // Format how long visitor has been inside
  const formatDurationInside = (entryTime) => {
    if (!entryTime) return '0m';
    const entry = new Date(entryTime).getTime();
    const diffMs = Math.max(0, nowTimestamp - entry);
    const totalMinutes = Math.floor(diffMs / 60000);

    if (totalMinutes < 60) {
      return `${totalMinutes}m inside`;
    }
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}h ${minutes}m inside`;
  };

  const formatISTTime = (isoString) => {
    if (!isoString) return '';
    return new Date(isoString).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  // Mark exit: one tap, no confirmation, with a toast
  const handleMarkExit = async (visit) => {
    setExitingId(visit.id);
    try {
      const res = await api.patch(`/api/gate/exit/${visit.id}`);
      toast.success(res.message || `Exit recorded for ${visit.visitor_name}`, 'Exit Logged');
      fetchInsideVisits(true);
    } catch (err) {
      toast.error(err.message || 'Failed to record exit');
    } finally {
      setExitingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <LogIn className="w-5 h-5 text-emerald-600" />
            <h1 className="text-2xl font-bold text-teal-deep tracking-tight">
              Visitors Inside Society
            </h1>
          </div>
          <p className="text-xs text-slate-500">
            Real-time roster of visitors currently on campus. Auto-refreshes every 30 seconds.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Badge variant="teal" size="md">
            {visits.length} Currently Inside
          </Badge>

          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            onClick={() => fetchInsideVisits(false)}
            disabled={loading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Main Content Area */}
      {loading && visits.length === 0 ? (
        <Card className="p-12 text-center flex flex-col items-center justify-center">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-xs font-medium text-slate-600">Loading current visitors...</p>
        </Card>
      ) : error ? (
        <Card className="border-rose-200 bg-rose-50/40 p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-rose-900">Failed to load visitors inside</h4>
              <p className="text-xs text-rose-700 mt-1">{error}</p>
              <div className="mt-3">
                <Button variant="danger" size="sm" onClick={() => fetchInsideVisits(false)}>
                  Retry
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ) : visits.length === 0 ? (
        <Card className="p-12 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-border text-slate-400 flex items-center justify-center mb-3">
            <Inbox className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-teal-deep">No visitors inside right now.</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            All authorized visitors have departed the premises. When a guard allows entry at the gate, visitors will appear here.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Desktop Table View */}
          <div className="hidden md:block bg-white rounded-xl border border-border shadow-card overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-border text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-5">Visitor Name</th>
                  <th className="py-3 px-5">Flat</th>
                  <th className="py-3 px-5">Purpose</th>
                  <th className="py-3 px-5">Entry Time</th>
                  <th className="py-3 px-5">Duration Inside</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {visits.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-xs font-bold text-emerald-800 shrink-0">
                          {v.visitor_name.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <span className="font-semibold text-teal-deep block">{v.visitor_name}</span>
                          {v.visitor_phone && (
                            <span className="text-[11px] text-slate-400 font-mono">{v.visitor_phone}</span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-5 font-bold text-teal-deep">
                      {v.block && v.flat_number ? (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-border/70 font-mono">
                          {v.block} - {v.flat_number}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>

                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-slate-700 font-medium">
                          {v.purpose === 'Delivery' && v.company
                            ? `Delivery (${v.company})`
                            : v.purpose || 'Visitor'}
                        </span>
                        {v.auto_approved && (
                          <Badge variant="approved" size="sm">
                            Auto-approved
                          </Badge>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-5 font-mono text-slate-600">
                      {formatISTTime(v.entry_time)}
                    </td>

                    <td className="py-3.5 px-5">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200/60 text-[11px] font-semibold">
                        <Timer className="w-3 h-3 text-amber-600" />
                        <span>{formatDurationInside(v.entry_time)}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-5 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        isLoading={exitingId === v.id}
                        leftIcon={<LogOut className="w-3.5 h-3.5 text-rose-300" />}
                        onClick={() => handleMarkExit(v)}
                        className="py-1.5 px-3 min-h-[36px]"
                      >
                        Mark Exit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Stack View */}
          <div className="md:hidden space-y-3">
            {visits.map((v) => (
              <Card key={v.id} className="p-4 flex flex-col gap-3 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-xs font-bold text-emerald-800 shrink-0">
                      {v.visitor_name.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-teal-deep leading-tight">{v.visitor_name}</h4>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className="text-[11px] text-slate-500 font-medium">
                          {v.purpose === 'Delivery' && v.company
                            ? `Delivery (${v.company})`
                            : v.purpose || 'Visitor'}
                        </span>
                        {v.auto_approved && (
                          <Badge variant="approved" size="sm">
                            Auto-approved
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-border text-xs font-bold text-teal-deep font-mono">
                    {v.block} - {v.flat_number}
                  </span>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-canvas border border-border/60 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-600 font-mono text-[11px]">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>In at {formatISTTime(v.entry_time)}</span>
                  </div>

                  <div className="flex items-center gap-1 font-semibold text-amber-900 text-[11px]">
                    <Timer className="w-3.5 h-3.5 text-amber-600" />
                    <span>{formatDurationInside(v.entry_time)}</span>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  isLoading={exitingId === v.id}
                  leftIcon={<LogOut className="w-4 h-4 text-rose-300" />}
                  onClick={() => handleMarkExit(v)}
                  className="py-2.5 min-h-[44px] text-xs font-bold"
                >
                  Mark Exit
                </Button>
              </Card>
            ))}
          </div>

          <p className="text-[11px] text-slate-400">
            Total {visits.length} visitors on premises. One-tap "Mark Exit" checkout when departing through gate.
          </p>
        </div>
      )}
    </div>
  );
};

export default InsideNowPage;
