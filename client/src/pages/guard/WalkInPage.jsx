import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../components/ui/Toast';
import { useSocket } from '../../context/SocketContext';
import { api } from '../../lib/api';
import { DELIVERY_COMPANIES } from '../../../../shared/deliveryConstants.mjs';
import {
  UserPlus,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  RotateCcw,
  RefreshCw,
  Home,
  User,
  Phone,
  ShieldCheck,
  Send,
  LogIn,
} from 'lucide-react';

const PURPOSES = ['Guest', 'Family', 'Delivery', 'Cab', 'Service', 'Other'];

export const WalkInPage = () => {
  const toast = useToast();
  const { socket } = useSocket();

  // Form states
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [purpose, setPurpose] = useState('Guest');
  const [company, setCompany] = useState('');
  const [flatId, setFlatId] = useState('');
  const [flatSearch, setFlatSearch] = useState('');
  const [flats, setFlats] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Current active request being tracked in live status card
  const [currentRequest, setCurrentRequest] = useState(null);
  const [secondsRemaining, setSecondsRemaining] = useState(60);
  const [isAllowingEntry, setIsAllowingEntry] = useState(false);

  // Active walkins list from last 15 mins
  const [activeWalkins, setActiveWalkins] = useState([]);
  const [loadingActive, setLoadingActive] = useState(false);

  useEffect(() => {
    document.title = 'Walk-in Registration — SocietyHub';
  }, []);

  // Fetch flats for dropdown
  useEffect(() => {
    const fetchFlats = async () => {
      try {
        const data = await api.get('/api/gate/flats');
        setFlats(data.flats || []);
        if (data.flats?.length > 0 && !flatId) {
          setFlatId(data.flats[0].id.toString());
        }
      } catch (err) {
        console.error('Failed to load flats:', err);
      }
    };
    fetchFlats();
  }, []);

  // Fetch active walkins from last 15 minutes
  const fetchActiveWalkins = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoadingActive(true);
    try {
      const data = await api.get('/api/gate/walkins/active');
      setActiveWalkins(data.walkins || []);
    } catch (err) {
      console.error('Failed to load active walkins:', err);
    } finally {
      if (!isSilent) setLoadingActive(false);
    }
  }, []);

  useEffect(() => {
    fetchActiveWalkins(false);
  }, [fetchActiveWalkins]);

  // Socket event listener for guards
  useEffect(() => {
    if (!socket) return;

    const handleWalkinDecided = (payload) => {
      // Update active list
      setActiveWalkins((prev) =>
        prev.map((w) =>
          w.id === payload.id
            ? {
                ...w,
                status: payload.decision,
                decided_by_name: payload.decided_by,
                auto_approved: payload.auto_approved !== undefined ? payload.auto_approved : w.auto_approved,
                company: payload.company || w.company,
              }
            : w
        )
      );

      // Update current highlighted card
      setCurrentRequest((prev) => {
        if (prev && prev.id === payload.id) {
          return {
            ...prev,
            status: payload.decision,
            decided_by_name: payload.decided_by,
            auto_approved: payload.auto_approved !== undefined ? payload.auto_approved : prev.auto_approved,
            company: payload.company || prev.company,
          };
        }
        return prev;
      });
    };

    const handleWalkinExpired = (payload) => {
      setActiveWalkins((prev) =>
        prev.map((w) => (w.id === payload.id ? { ...w, status: 'expired' } : w))
      );

      setCurrentRequest((prev) => {
        if (prev && prev.id === payload.id) {
          return { ...prev, status: 'expired' };
        }
        return prev;
      });
    };

    socket.on('walkin:decided', handleWalkinDecided);
    socket.on('walkin:expired', handleWalkinExpired);

    return () => {
      socket.off('walkin:decided', handleWalkinDecided);
      socket.off('walkin:expired', handleWalkinExpired);
    };
  }, [socket]);

  // Live timer for current highlighted request
  useEffect(() => {
    if (!currentRequest || currentRequest.status !== 'pending') {
      return;
    }

    const calcRemaining = () => {
      const created = new Date(currentRequest.created_at).getTime();
      const elapsed = Math.floor((Date.now() - created) / 1000);
      return Math.max(0, 60 - elapsed);
    };

    setSecondsRemaining(calcRemaining());

    const timer = setInterval(() => {
      const rem = calcRemaining();
      setSecondsRemaining(rem);

      if (rem <= 0) {
        clearInterval(timer);
        setCurrentRequest((prev) => (prev ? { ...prev, status: 'expired' } : null));
        fetchActiveWalkins(true);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [currentRequest, fetchActiveWalkins]);

  // Handle Form Submission
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!visitorName.trim()) {
      toast.error('Please enter visitor name.');
      return;
    }

    if (visitorPhone.trim() && !/^[6-9]\d{9}$/.test(visitorPhone.trim())) {
      toast.error('Phone must be a valid 10-digit Indian number starting with 6-9.');
      return;
    }

    if (!flatId) {
      toast.error('Please select a target flat.');
      return;
    }

    if (purpose === 'Delivery' && !company) {
      toast.error('Please select the delivery company.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.post('/api/gate/walkin', {
        visitor_name: visitorName.trim(),
        visitor_phone: visitorPhone.trim() || null,
        purpose,
        company: purpose === 'Delivery' ? company : null,
        flat_id: parseInt(flatId, 10),
      });

      if (res.auto_approved) {
        toast.success(res.message || 'Delivery auto-approved!', 'Auto-approved');
      } else {
        toast.success(res.message || 'Request dispatched to resident!', 'Approval Requested');
      }

      // Highlight in status card
      setCurrentRequest(res.visit);
      setSecondsRemaining(res.auto_approved ? 0 : 60);

      // Refresh table
      fetchActiveWalkins(true);
    } catch (err) {
      toast.error(err.message || 'Failed to submit walk-in request');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Reset form and current card
  const handleResetForm = () => {
    setVisitorName('');
    setVisitorPhone('');
    setPurpose('Guest');
    setCompany('');
    setCurrentRequest(null);
  };

  // Allow Entry for an approved walk-in
  const handleAllowEntry = async (visitId, vName) => {
    setIsAllowingEntry(true);
    try {
      const res = await api.post(`/api/gate/walkin/${visitId}/entry`);
      toast.success(
        res.message || `Entry recorded for ${vName || 'visitor'}!`,
        'Visitor Checked In'
      );

      // If this was current request, clear it
      if (currentRequest?.id === visitId) {
        handleResetForm();
      }

      fetchActiveWalkins(true);
    } catch (err) {
      toast.error(err.message || 'Failed to record entry');
      fetchActiveWalkins(true);
    } finally {
      setIsAllowingEntry(false);
    }
  };

  // Filter flats by search
  const filteredFlats = flats.filter((f) => {
    const label = `${f.block} - ${f.number}`.toLowerCase();
    return label.includes(flatSearch.toLowerCase());
  });

  const formatIST = (dateStr) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border/70">
        <div>
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight flex items-center gap-2.5">
            <UserPlus className="w-6 h-6 text-accent" />
            Walk-in Visitor Registration
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Register unannounced gate visitors and dispatch live approval alerts to residents.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Registration Form (7 cols) */}
        <div className="lg:col-span-7">
          <Card className="p-6">
            <CardHeader className="p-0 pb-5">
              <CardTitle className="text-base text-teal-deep">Visitor Details</CardTitle>
              <CardDescription className="text-xs">
                Fill in visitor info and choose the destination flat.
              </CardDescription>
            </CardHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Visitor Name <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="text"
                  placeholder="e.g. Ramesh Chandra"
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Phone (Optional)
                  </label>
                  <Input
                    type="tel"
                    placeholder="10-digit mobile"
                    value={visitorPhone}
                    onChange={(e) => setVisitorPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    disabled={isSubmitting}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Purpose
                  </label>
                  <select
                    value={purpose}
                    onChange={(e) => {
                      const nextPurpose = e.target.value;
                      setPurpose(nextPurpose);
                      if (nextPurpose !== 'Delivery') {
                        setCompany('');
                      }
                    }}
                    disabled={isSubmitting}
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-border bg-white text-teal-deep focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none"
                  >
                    {PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Delivery Company Dropdown (required when Purpose is Delivery) */}
              {purpose === 'Delivery' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Delivery Company <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    disabled={isSubmitting}
                    required
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-border bg-white text-teal-deep focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none font-medium"
                  >
                    <option value="">Select delivery company...</option>
                    {DELIVERY_COMPANIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Target Flat Selection */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Destination Flat <span className="text-rose-500">*</span>
                  </label>
                  {flats.length > 5 && (
                    <input
                      type="text"
                      placeholder="Filter flat..."
                      value={flatSearch}
                      onChange={(e) => setFlatSearch(e.target.value)}
                      className="text-[11px] px-2 py-0.5 border border-border rounded-md bg-canvas text-teal-deep outline-none focus:border-accent"
                    />
                  )}
                </div>
                <select
                  value={flatId}
                  onChange={(e) => setFlatId(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-border bg-white text-teal-deep focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none font-medium"
                >
                  {filteredFlats.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.block} - {f.number}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center gap-3">
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isSubmitting}
                  className="flex-1 py-3 text-xs font-bold bg-accent hover:bg-accent-hover text-white shadow-subtle"
                >
                  <Send className="w-4 h-4 mr-1.5" />
                  Send Live Approval Request
                </Button>

                {visitorName && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResetForm}
                    className="py-3 text-xs"
                    title="Clear form"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </form>
          </Card>
        </div>

        {/* Right column: Live Status Feedback Card (5 cols) */}
        <div className="lg:col-span-5">
          {currentRequest ? (
            <Card className="overflow-hidden border-2 transition-all shadow-subtle">
              {/* Card Header depending on status */}
              {currentRequest.status === 'pending' && (
                <div className="bg-amber-500 text-white p-5 animate-pulse">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Clock className="w-5 h-5" />
                      <span className="font-bold text-sm">Waiting for Resident...</span>
                    </div>
                    <span className="font-mono font-extrabold text-xs bg-white/20 px-2.5 py-1 rounded-full">
                      {secondsRemaining}s
                    </span>
                  </div>
                  <p className="text-xs text-amber-100 mt-1">
                    Live approval prompt sent to Flat {currentRequest.flat?.block}-{currentRequest.flat?.number}.
                  </p>
                </div>
              )}

              {currentRequest.status === 'approved' && (
                <div className="bg-emerald-600 text-white p-5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle className="w-5 h-5 shrink-0" />
                      <span className="font-bold text-sm leading-tight">
                        {currentRequest.auto_approved
                          ? `Auto-approved: ${currentRequest.company || 'Delivery'} delivery for ${currentRequest.flat?.block} - ${currentRequest.flat?.number}`
                          : 'Resident Approved!'}
                      </span>
                    </div>
                    <Badge variant="approved" size="sm" className="bg-white/20 text-white border-0 shrink-0">
                      {currentRequest.auto_approved ? 'Auto-approved' : 'Approved'}
                    </Badge>
                  </div>
                  <p className="text-xs text-emerald-100 mt-1">
                    {currentRequest.auto_approved
                      ? 'Matched resident delivery auto-approval rule. Click below to allow entry.'
                      : `Approved by ${currentRequest.decided_by_name || 'Resident'}. Click below to allow entry.`}
                  </p>
                </div>
              )}

              {currentRequest.status === 'denied' && (
                <div className="bg-rose-600 text-white p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <XCircle className="w-5 h-5" />
                      <span className="font-bold text-sm">Resident Denied Entry</span>
                    </div>
                    <Badge variant="denied" size="sm" className="bg-white/20 text-white border-0">
                      Denied
                    </Badge>
                  </div>
                  <p className="text-xs text-rose-100 mt-1">
                    Entry denied by resident for Flat {currentRequest.flat?.block}-{currentRequest.flat?.number}.
                  </p>
                </div>
              )}

              {currentRequest.status === 'expired' && (
                <div className="bg-amber-600 text-white p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5" />
                      <span className="font-bold text-sm">No Response (Expired)</span>
                    </div>
                    <Badge variant="warning" size="sm" className="bg-white/20 text-white border-0">
                      Expired
                    </Badge>
                  </div>
                  <p className="text-xs text-amber-100 mt-1">
                    Resident did not respond within 60 seconds.
                  </p>
                </div>
              )}

              {/* Card Body */}
              <div className="p-5 space-y-4">
                <div className="bg-canvas border border-border rounded-xl p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">Visitor</span>
                    <span className="font-bold text-teal-deep">{currentRequest.visitor_name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">Destination</span>
                    <span className="font-semibold text-teal-deep">
                      {currentRequest.flat?.block} - {currentRequest.flat?.number}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">Purpose</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="neutral" size="sm">
                        {currentRequest.purpose === 'Delivery' && currentRequest.company
                          ? `${currentRequest.company} delivery`
                          : currentRequest.purpose}
                      </Badge>
                      {currentRequest.auto_approved && (
                        <Badge variant="approved" size="sm">
                          Auto-approved
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                {currentRequest.status === 'approved' && (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={isAllowingEntry}
                    isLoading={isAllowingEntry}
                    onClick={() =>
                      handleAllowEntry(currentRequest.id, currentRequest.visitor_name)
                    }
                    className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-subtle"
                  >
                    <LogIn className="w-4 h-4 mr-2" />
                    Allow entry
                  </Button>
                )}

                {(currentRequest.status === 'denied' || currentRequest.status === 'expired') && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResetForm}
                    className="w-full py-2.5 text-xs font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                    Try another request
                  </Button>
                )}
              </div>
            </Card>
          ) : (
            <Card className="p-6 text-center border-dashed border-2 border-border/80 bg-canvas/50">
              <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2.5">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-xs font-bold text-teal-deep">Ready for Walk-in</h3>
              <p className="text-[11px] text-slate-400 mt-1 max-w-xs mx-auto">
                Submit the form on the left to dispatch an approval alert to the resident.
              </p>
            </Card>
          )}
        </div>
      </div>

      {/* Active Requests Log (Last 15 minutes) */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border p-4 sm:px-6">
          <div>
            <CardTitle className="text-sm font-bold text-teal-deep">
              Recent Walk-in Requests
            </CardTitle>
            <CardDescription className="text-xs">
              Live status of walk-ins initiated within the last 15 minutes.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fetchActiveWalkins(false)}
            isLoading={loadingActive}
            className="text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Refresh
          </Button>
        </CardHeader>

        <CardContent className="p-0">
          {activeWalkins.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              No recent walk-in requests in the last 15 minutes.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-canvas border-b border-border text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-4 sm:px-6 py-3">Visitor</th>
                    <th className="px-4 py-3">Flat</th>
                    <th className="px-4 py-3">Purpose</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 sm:px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {activeWalkins.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 sm:px-6 py-3.5">
                        <span className="font-bold text-teal-deep block">{w.visitor_name}</span>
                        {w.visitor_phone && (
                          <span className="text-[11px] text-slate-400 font-mono">
                            {w.visitor_phone}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-teal-deep">
                        {w.flat?.block} - {w.flat?.number}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        <span>{w.purpose}</span>
                        {w.company && (
                          <span className="ml-1.5 text-[11px] font-semibold text-teal-deep">
                            ({w.company})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 font-mono">
                        {formatIST(w.created_at)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {w.status === 'pending' && (
                            <Badge variant="warning" size="sm" dot>
                              Pending ({w.seconds_remaining}s)
                            </Badge>
                          )}
                          {w.status === 'approved' && (
                            <Badge variant="approved" size="sm" dot>
                              Approved
                            </Badge>
                          )}
                          {w.status === 'denied' && (
                            <Badge variant="denied" size="sm">
                              Denied
                            </Badge>
                          )}
                          {w.status === 'expired' && (
                            <Badge variant="neutral" size="sm">
                              Expired
                            </Badge>
                          )}
                          {w.status === 'inside' && (
                            <Badge variant="accent" size="sm">
                              Inside
                            </Badge>
                          )}
                          {w.auto_approved && (
                            <Badge variant="approved" size="sm">
                              Auto-approved
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 sm:px-6 py-3.5 text-right">
                        {w.status === 'approved' ? (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={isAllowingEntry}
                            onClick={() => handleAllowEntry(w.id, w.visitor_name)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
                          >
                            <LogIn className="w-3.5 h-3.5 mr-1" />
                            Allow entry
                          </Button>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">None</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default WalkInPage;
