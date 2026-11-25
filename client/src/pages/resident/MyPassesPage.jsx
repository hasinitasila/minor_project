import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import { PassCard } from '../../components/passes/PassCard';
import {
  KeyRound,
  Plus,
  RefreshCw,
  QrCode,
  Calendar,
  Clock,
  User,
  Inbox,
  AlertTriangle,
  AlertCircle,
  Eye,
  XCircle,
} from 'lucide-react';

const TABS = [
  { key: 'active', label: 'Active' },
  { key: 'used', label: 'Used' },
  { key: 'expired', label: 'Expired' },
  { key: 'cancelled', label: 'Cancelled' },
];

export const MyPassesPage = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [passes, setPasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('active');

  // Modal States
  const [selectedPass, setSelectedPass] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelLoading, setCancelLoading] = useState(false);

  useEffect(() => {
    document.title = 'My Passes — SmartSociety';
  }, []);

  const fetchPasses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get('/api/passes');
      setPasses(data.passes || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch visitor passes.');
      toast.error(err.message || 'Error loading passes');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchPasses();
  }, [fetchPasses]);

  // Compute tab counts
  const tabCounts = useMemo(() => {
    const counts = { active: 0, used: 0, expired: 0, cancelled: 0 };
    passes.forEach((p) => {
      const s = p.display_status || p.status;
      if (counts[s] !== undefined) {
        counts[s]++;
      }
    });
    return counts;
  }, [passes]);

  // Filtered passes by active tab
  const filteredPasses = useMemo(() => {
    return passes.filter((p) => (p.display_status || p.status) === activeTab);
  }, [passes, activeTab]);

  // Format IST window for table display
  const formatISTWindow = (start, end) => {
    if (!start || !end) return '';
    const s = new Date(start).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const e = new Date(end).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    return `${s} – ${e}`;
  };

  const badgeVariant = {
    active: 'approved',
    used: 'teal',
    expired: 'exited',
    cancelled: 'denied',
  };

  const handleCancelPass = async () => {
    if (!cancelTarget) return;

    setCancelLoading(true);
    try {
      const res = await api.patch(`/api/passes/${cancelTarget.id}/cancel`);
      toast.success(res.message || 'Pass cancelled successfully', 'Pass Cancelled');
      setCancelTarget(null);
      if (selectedPass?.id === cancelTarget.id) {
        setSelectedPass(null);
      }
      fetchPasses();
    } catch (err) {
      toast.error(err.message || 'Failed to cancel pass');
    } finally {
      setCancelLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <KeyRound className="w-5 h-5 text-accent" />
            <h1 className="text-2xl font-bold text-teal-deep tracking-tight">My Visitor Passes</h1>
          </div>
          <p className="text-xs text-slate-500">
            Review active guest passes, inspect QR codes, and manage entry permissions.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            onClick={fetchPasses}
            disabled={loading}
          >
            Refresh
          </Button>

          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => navigate('/resident/invite')}
          >
            New Invite
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-white border border-border rounded-xl shadow-subtle overflow-x-auto">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = tabCounts[tab.key] || 0;

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`
                flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap
                ${isActive
                  ? 'bg-teal-deep text-white shadow-sm'
                  : 'text-slate-600 hover:text-teal-deep hover:bg-slate-50'
                }
              `}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Content */}
      {loading && passes.length === 0 ? (
        <Card className="p-12 text-center flex flex-col items-center justify-center">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-xs font-medium text-slate-600">Loading your passes...</p>
        </Card>
      ) : error ? (
        <Card className="border-rose-200 bg-rose-50/40 p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-rose-900">Failed to load passes</h4>
              <p className="text-xs text-rose-700 mt-1">{error}</p>
              <div className="mt-3">
                <Button variant="danger" size="sm" onClick={fetchPasses}>
                  Retry Loading
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ) : filteredPasses.length === 0 ? (
        <Card className="p-12 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-border text-slate-400 flex items-center justify-center mb-3">
            <Inbox className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-teal-deep">
            No {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} Passes
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-5">
            {activeTab === 'active'
              ? 'You do not have any active visitor passes right now. Pre-approve a visitor to generate a QR pass.'
              : `You have no passes categorized under ${activeTab}.`}
          </p>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => navigate('/resident/invite')}
          >
            Create Your First Invite
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Desktop Table View */}
          <div className="hidden md:block bg-white rounded-xl border border-border shadow-card overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-border text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-5">Visitor Name</th>
                  <th className="py-3 px-5">Pass Code</th>
                  <th className="py-3 px-5">Purpose</th>
                  <th className="py-3 px-5">Validity Window (IST)</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredPasses.map((p) => {
                  const statusKey = p.display_status || p.status;
                  const isActivePass = statusKey === 'active';

                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                      onClick={() => setSelectedPass(p)}
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-orange-50 border border-orange-200/60 flex items-center justify-center text-accent shrink-0">
                            <QrCode className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-semibold text-teal-deep block group-hover:text-accent transition-colors">
                              {p.visitor_name}
                            </span>
                            {p.visitor_phone && (
                              <span className="text-[11px] text-slate-400 font-mono">
                                {p.visitor_phone}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-5 font-mono font-bold tracking-wider text-teal-deep text-sm">
                        {p.code}
                      </td>

                      <td className="py-3.5 px-5">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium border border-border/60">
                          {p.purpose || 'Guest'}
                        </span>
                      </td>

                      <td className="py-3.5 px-5 text-slate-600 text-[11px]">
                        {formatISTWindow(p.valid_from, p.valid_to)}
                      </td>

                      <td className="py-3.5 px-5">
                        <Badge variant={badgeVariant[statusKey] || 'default'} dot size="sm">
                          {statusKey.charAt(0).toUpperCase() + statusKey.slice(1)}
                        </Badge>
                      </td>

                      <td className="py-3.5 px-5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2.5 text-xs text-teal-deep hover:bg-slate-100"
                            onClick={() => setSelectedPass(p)}
                          >
                            <Eye className="w-3.5 h-3.5 mr-1 text-slate-500" /> View QR
                          </Button>

                          {isActivePass && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 px-2.5 text-xs text-status-denied hover:bg-rose-50 hover:border-rose-300"
                              onClick={() => setCancelTarget(p)}
                            >
                              Cancel
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Stack View */}
          <div className="md:hidden space-y-3">
            {filteredPasses.map((p) => {
              const statusKey = p.display_status || p.status;
              const isActivePass = statusKey === 'active';

              return (
                <Card
                  key={p.id}
                  className="p-4 flex flex-col gap-3 active:scale-[0.99] transition-all cursor-pointer"
                  onClick={() => setSelectedPass(p)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200/80 flex items-center justify-center text-accent shrink-0">
                        <QrCode className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-teal-deep leading-tight">
                          {p.visitor_name}
                        </h4>
                        <span className="text-[11px] text-slate-500 font-medium">
                          {p.purpose || 'Guest'}
                        </span>
                      </div>
                    </div>
                    <Badge variant={badgeVariant[statusKey] || 'default'} dot size="sm">
                      {statusKey.charAt(0).toUpperCase() + statusKey.slice(1)}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-lg border border-border/70">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Entry Code</span>
                    <span className="font-mono text-base font-bold tracking-widest text-teal-deep">{p.code}</span>
                  </div>

                  <div className="text-[11px] text-slate-500 leading-snug">
                    <Clock className="w-3 h-3 inline mr-1 text-slate-400" />
                    {formatISTWindow(p.valid_from, p.valid_to)}
                  </div>

                  <div
                    className="flex items-center justify-between pt-2 border-t border-border/60"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs"
                      onClick={() => setSelectedPass(p)}
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" /> View Pass
                    </Button>

                    {isActivePass && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-status-denied hover:bg-rose-50 text-xs"
                        onClick={() => setCancelTarget(p)}
                      >
                        Cancel Pass
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400">
            Showing {filteredPasses.length} {activeTab} passes. Click any pass to view its full QR code.
          </p>
        </div>
      )}

      {/* Full Pass Card Modal */}
      <Modal
        isOpen={Boolean(selectedPass)}
        onClose={() => setSelectedPass(null)}
        title="Visitor Gate Pass"
        description="Share or present this pass at the gate"
      >
        {selectedPass && (
          <PassCard
            pass={selectedPass}
            showCancelAction={Boolean(selectedPass.display_status === 'active' || selectedPass.status === 'active')}
            onCancel={() => {
              setCancelTarget(selectedPass);
            }}
          />
        )}
      </Modal>

      {/* Cancel Pass Confirmation Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Visitor Pass"
        description="Are you sure you want to cancel this entry pass?"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCancelTarget(null)}
              disabled={cancelLoading}
            >
              Keep Pass
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={cancelLoading}
              onClick={handleCancelPass}
            >
              Confirm Cancel
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">
                Pass #{cancelTarget?.code} for {cancelTarget?.visitor_name}
              </span>
              <p className="mt-0.5">
                Once cancelled, this code and QR can no longer be used by the visitor to enter the society.
              </p>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MyPassesPage;
