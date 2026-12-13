import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../components/ui/Toast';
import { useDeliveries } from '../../context/DeliveryContext';
import { api } from '../../lib/api';
import { formatIST } from '../../components/history/VisitHistory';
import {
  AUTO_APPROVE_RULE_COMPANIES,
  DELIVERY_RULE_DURATIONS,
  DEFAULT_DELIVERY_RULE_HOURS,
} from '../../../../shared/deliveryConstants.mjs';
import {
  PackageCheck,
  Clock,
  ShieldAlert,
  PowerOff,
  CheckCircle2,
  AlertCircle,
  Truck,
  Sparkles,
  RotateCcw,
} from 'lucide-react';

const formatCountdown = (expiresAt) => {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const totalSec = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}h ${mins}m left`;
  if (mins > 0) return `${mins}m ${secs}s left`;
  return `${secs}s left`;
};

const formatPreviewExpiryIST = (hours) => {
  const target = new Date(Date.now() + hours * 3600 * 1000);
  return target.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

export const DeliveriesPage = () => {
  const toast = useToast();
  const {
    lastAutoApprovedEvent,
    refreshActiveRulesCount,
    clearAutoApprovedBadge,
  } = useDeliveries();

  const [selectedCompany, setSelectedCompany] = useState(AUTO_APPROVE_RULE_COMPANIES[0]);
  const [selectedHours, setSelectedHours] = useState(DEFAULT_DELIVERY_RULE_HOURS);
  const [submitting, setSubmitting] = useState(false);

  const [rules, setRules] = useState([]);
  const [loadingRules, setLoadingRules] = useState(true);
  const [rulesError, setRulesError] = useState(null);
  const [turningOffId, setTurningOffId] = useState(null);

  const [recentDeliveries, setRecentDeliveries] = useState([]);
  const [loadingDeliveries, setLoadingDeliveries] = useState(true);
  const [deliveriesError, setDeliveriesError] = useState(null);

  const [, setTick] = useState(0);

  useEffect(() => {
    document.title = 'Deliveries & Auto-Approval — SocietyHub';
    clearAutoApprovedBadge();
  }, [clearAutoApprovedBadge]);

  const fetchRules = useCallback(async () => {
    setLoadingRules(true);
    setRulesError(null);
    try {
      const data = await api.get('/api/resident/delivery-rules');
      setRules(data.rules || []);
    } catch (err) {
      setRulesError(err.message || 'Failed to load active delivery rules.');
    } finally {
      setLoadingRules(false);
    }
  }, []);

  const fetchRecentDeliveries = useCallback(async () => {
    setLoadingDeliveries(true);
    setDeliveriesError(null);
    try {
      const data = await api.get('/api/visits?purpose=Delivery&page=1&pageSize=5');
      setRecentDeliveries(data.items || []);
    } catch (err) {
      setDeliveriesError(err.message || 'Failed to load recent delivery visits.');
    } finally {
      setLoadingDeliveries(false);
    }
  }, []);

  useEffect(() => {
    fetchRules();
    fetchRecentDeliveries();
  }, [fetchRules, fetchRecentDeliveries]);

  // Refresh recent deliveries live when an auto-approved event arrives
  useEffect(() => {
    if (lastAutoApprovedEvent) {
      clearAutoApprovedBadge();
      fetchRecentDeliveries();
    }
  }, [lastAutoApprovedEvent, clearAutoApprovedBadge, fetchRecentDeliveries]);

  // Live 1-second countdown ticker & auto-pruning of expired rules
  useEffect(() => {
    const interval = setInterval(() => {
      setTick((t) => t + 1);
      setRules((prev) => {
        const now = Date.now();
        const filtered = prev.filter((r) => new Date(r.expires_at).getTime() > now);
        if (filtered.length !== prev.length) {
          refreshActiveRulesCount();
        }
        return filtered;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [refreshActiveRulesCount]);

  const handleCreateRule = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/api/resident/delivery-rules', {
        company: selectedCompany,
        hours: selectedHours,
      });
      toast.success(
        res.message || `${selectedCompany} auto-approval rule saved.`,
        res.replaced ? 'Rule Updated' : 'Auto-Approve Enabled'
      );
      await fetchRules();
      refreshActiveRulesCount();
    } catch (err) {
      toast.error(err.message || 'Failed to save delivery rule.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTurnOffRule = async (rule) => {
    setTurningOffId(rule.id);
    try {
      const res = await api.delete(`/api/resident/delivery-rules/${rule.id}`);
      toast.info(res.message || `Auto-approval turned off for ${rule.company}.`, 'Rule Turned Off');
      setRules((prev) => prev.filter((r) => r.id !== rule.id));
      refreshActiveRulesCount();
    } catch (err) {
      toast.error(err.message || 'Failed to turn off rule.');
    } finally {
      setTurningOffId(null);
    }
  };

  const renderStatusBadge = (visitStatus) => {
    switch (visitStatus) {
      case 'inside':
        return <Badge variant="accent" size="sm" dot>Inside Now</Badge>;
      case 'exited':
        return <Badge variant="exited" size="sm">Exited</Badge>;
      case 'approved':
        return <Badge variant="approved" size="sm" dot>Approved</Badge>;
      case 'pending':
        return <Badge variant="pending" size="sm" dot>Pending</Badge>;
      case 'denied':
        return <Badge variant="denied" size="sm">Denied</Badge>;
      case 'expired':
        return <Badge variant="default" size="sm">Expired</Badge>;
      default:
        return <Badge variant="default" size="sm">{visitStatus}</Badge>;
    }
  };

  const existingActiveForSelected = rules.find((r) => r.company === selectedCompany);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="pb-2 border-b border-border/70">
        <h1 className="text-2xl font-bold text-teal-deep tracking-tight flex items-center gap-2.5">
          <PackageCheck className="w-6 h-6 text-accent" />
          Delivery Auto-Approval
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Pre-authorize expected delivery partners for a limited window so they are let in automatically at the gate.
        </p>
      </div>

      {/* Expecting a delivery? Card */}
      <Card className="p-5 sm:p-6 space-y-5">
        <CardHeader className="p-0 pb-3">
          <CardTitle className="text-base text-teal-deep">Expecting a delivery?</CardTitle>
          <CardDescription className="text-xs">
            Choose the delivery company and how long the rule should stay active (up to 24 hours).
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleCreateRule} className="space-y-5">
          {/* Company Buttons */}
          <div>
            <label className="block text-xs font-semibold text-teal-deep mb-2">
              1. Select Delivery Company
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {AUTO_APPROVE_RULE_COMPANIES.map((company) => {
                const isSelected = selectedCompany === company;
                const hasActive = rules.some((r) => r.company === company);
                return (
                  <button
                    key={company}
                    type="button"
                    onClick={() => setSelectedCompany(company)}
                    className={`relative px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all text-center ${
                      isSelected
                        ? 'bg-[#52366F] text-white border-[#52366F] shadow-subtle'
                        : 'bg-canvas text-teal-deep border-border hover:border-slate-300 hover:bg-[#EFECE4]'
                    }`}
                  >
                    <span>{company}</span>
                    {hasActive && (
                      <span
                        className={`ml-1.5 inline-block w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-emerald-300' : 'bg-emerald-500'
                        }`}
                        title="Active rule exists"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Duration Buttons */}
          <div>
            <label className="block text-xs font-semibold text-teal-deep mb-2">
              2. Auto-Approve Duration
            </label>
            <div className="flex flex-wrap gap-2">
              {DELIVERY_RULE_DURATIONS.map((hr) => {
                const isSelected = selectedHours === hr;
                return (
                  <button
                    key={hr}
                    type="button"
                    onClick={() => setSelectedHours(hr)}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all ${
                      isSelected
                        ? 'bg-accent text-white border-accent shadow-subtle'
                        : 'bg-white text-teal-deep border-border hover:bg-canvas'
                    }`}
                  >
                    {hr} {hr === 1 ? 'hour' : 'hours'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Summary Sentence */}
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium leading-relaxed">
                Deliveries from <strong className="font-bold">{selectedCompany}</strong> to your flat will be let in automatically until{' '}
                <strong className="font-bold">{formatPreviewExpiryIST(selectedHours)}</strong>.
              </p>
              {existingActiveForSelected && (
                <p className="text-[11px] text-emerald-800 mt-1">
                  An active rule for {selectedCompany} already exists—saving will replace its expiry time.
                </p>
              )}
            </div>
          </div>

          {/* Safety Note */}
          <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Auto-approve trusts the guard&apos;s choice of company. Turn it off as soon as the delivery arrives.
            </p>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              isLoading={submitting}
              className="w-full sm:w-auto font-bold shadow-subtle"
            >
              <Sparkles className="w-4 h-4" />
              {existingActiveForSelected ? `Update ${selectedCompany} Rule` : `Auto-approve ${selectedCompany}`}
            </Button>
          </div>
        </form>
      </Card>

      {/* Active Rules List */}
      <Card className="overflow-hidden">
        <CardHeader className="p-4 sm:px-6 border-b border-border flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-bold text-teal-deep">
              Active Rules ({rules.length}/10)
            </CardTitle>
            <CardDescription className="text-xs">
              Active rules shared across all residents of your flat.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loadingRules ? (
            <div className="p-6 space-y-3 animate-pulse">
              <div className="h-12 bg-slate-100 rounded-xl" />
              <div className="h-12 bg-slate-100 rounded-xl" />
            </div>
          ) : rulesError ? (
            <div className="p-6 text-center space-y-2">
              <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
              <p className="text-xs text-rose-700">{rulesError}</p>
              <Button variant="outline" size="sm" onClick={fetchRules}>
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </Button>
            </div>
          ) : rules.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No active delivery rules right now. Use the form above when expecting an order.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-teal-deep">{rule.company}</span>
                      <Badge variant="approved" size="sm" dot>
                        Active
                      </Badge>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-mono text-[11px] font-semibold">
                        <Clock className="w-3 h-3 text-amber-600" />
                        {formatCountdown(rule.expires_at)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Until {formatIST(rule.expires_at)} • Set by {rule.created_by_name || 'Resident'}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    isLoading={turningOffId === rule.id}
                    onClick={() => handleTurnOffRule(rule)}
                    className="text-rose-700 border-rose-200 hover:bg-rose-50 w-full sm:w-auto"
                  >
                    <PowerOff className="w-3.5 h-3.5" />
                    Turn off
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Last 5 Delivery Visits */}
      <Card className="overflow-hidden">
        <CardHeader className="p-4 sm:px-6 border-b border-border">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-accent" />
            <div>
              <CardTitle className="text-sm font-bold text-teal-deep">Recent Delivery Visits</CardTitle>
              <CardDescription className="text-xs">
                Last 5 delivery entries and approvals for your flat.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loadingDeliveries ? (
            <div className="p-6 space-y-3 animate-pulse">
              <div className="h-10 bg-slate-100 rounded-lg" />
              <div className="h-10 bg-slate-100 rounded-lg" />
            </div>
          ) : deliveriesError ? (
            <div className="p-6 text-center space-y-2">
              <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
              <p className="text-xs text-rose-700">{deliveriesError}</p>
              <Button variant="outline" size="sm" onClick={fetchRecentDeliveries}>
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </Button>
            </div>
          ) : recentDeliveries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No delivery visits recorded for your flat yet.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {recentDeliveries.map((v) => (
                <div
                  key={v.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs text-teal-deep">{v.visitor_name}</span>
                      {v.company && (
                        <Badge variant="teal" size="sm">
                          {v.company}
                        </Badge>
                      )}
                      {v.auto_approved && (
                        <Badge variant="approved" size="sm">
                          Auto-approved
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {formatIST(v.entry_time || v.created_at)}
                    </p>
                  </div>

                  <div className="self-start sm:self-center">
                    {renderStatusBadge(v.status)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default DeliveriesPage;
