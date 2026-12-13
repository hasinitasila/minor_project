import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useDeliveries } from '../../context/DeliveryContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import { checkPushSupport, subscribeDevice } from '../../lib/pushNotifications';
import { formatIST } from '../../components/history/VisitHistory';
import { formatRelativeTime } from '../notices/NoticeListPage';
import {
  Home,
  QrCode,
  Users,
  Clock,
  KeyRound,
  PlusCircle,
  ArrowRight,
  ShieldCheck,
  History,
  LogIn,
  LogOut,
  Bell,
  BellRing,
  X,
  Pin,
  MessageSquareWarning,
  PackageCheck,
} from 'lucide-react';

export const ResidentDashboard = () => {
  const { user } = useAuth();
  const { activeRulesCount } = useDeliveries();
  const navigate = useNavigate();
  const toast = useToast();

  // Document Title
  useEffect(() => {
    document.title = 'Resident Portal — SocietyHub';
  }, []);

  const [showPushBanner, setShowPushBanner] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);

  useEffect(() => {
    try {
      const isDismissed = localStorage.getItem('dismissed_push_banner');
      if (!isDismissed) {
        const { supported, permission } = checkPushSupport();
        if (supported && permission !== 'granted') {
          setShowPushBanner(true);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleDismissPushBanner = () => {
    try {
      localStorage.setItem('dismissed_push_banner', 'true');
    } catch {
      // ignore storage errors
    }
    setShowPushBanner(false);
  };

  const handleEnablePush = async () => {
    setEnablingPush(true);
    try {
      await subscribeDevice();
      toast.success('Push notifications are now enabled on this device.', 'Notifications Enabled');
      try {
        localStorage.setItem('dismissed_push_banner', 'true');
      } catch {
        // ignore
      }
      setShowPushBanner(false);
    } catch (err) {
      toast.error(err.message || 'Failed to enable notifications.');
    } finally {
      setEnablingPush(false);
    }
  };

  const [activePassCount, setActivePassCount] = useState(0);
  const [totalPassCount, setTotalPassCount] = useState(0);
  const [loadingPasses, setLoadingPasses] = useState(true);

  // Latest 3 visits for this resident's flat
  const [latestVisits, setLatestVisits] = useState([]);
  const [loadingVisits, setLoadingVisits] = useState(true);

  // 2 Most recent notices
  const [recentNotices, setRecentNotices] = useState([]);
  const [loadingNotices, setLoadingNotices] = useState(true);

  // Open complaints count for resident
  const [openComplaintsCount, setOpenComplaintsCount] = useState(0);
  const [loadingComplaints, setLoadingComplaints] = useState(true);

  useEffect(() => {
    const fetchPassSummary = async () => {
      try {
        const data = await api.get('/api/passes');
        const passList = data.passes || [];
        setTotalPassCount(passList.length);
        const active = passList.filter((p) => (p.display_status || p.status) === 'active').length;
        setActivePassCount(active);
      } catch (err) {
        console.error('Error fetching pass summary:', err);
      } finally {
        setLoadingPasses(false);
      }
    };

    const fetchLatestVisits = async () => {
      try {
        const data = await api.get('/api/visits?page=1&pageSize=3');
        setLatestVisits(data.items || []);
      } catch (err) {
        console.error('Error fetching latest visits:', err);
      } finally {
        setLoadingVisits(false);
      }
    };

    const fetchRecentNotices = async () => {
      try {
        const data = await api.get('/api/notices?pageSize=2');
        setRecentNotices(data.items || []);
      } catch (err) {
        console.error('Error fetching recent notices:', err);
      } finally {
        setLoadingNotices(false);
      }
    };

    const fetchComplaintsCount = async () => {
      try {
        const data = await api.get('/api/complaints?pageSize=1');
        setOpenComplaintsCount(data.counts?.open || 0);
      } catch (err) {
        console.error('Error fetching complaints summary:', err);
      } finally {
        setLoadingComplaints(false);
      }
    };

    fetchPassSummary();
    fetchLatestVisits();
    fetchRecentNotices();
    fetchComplaintsCount();
  }, []);

  const flatLabel = user?.block && user?.number ? `${user.block} - ${user.number}` : 'Unassigned Flat';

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

  const renderCategoryBadge = (cat) => {
    switch (cat) {
      case 'emergency':
        return <Badge variant="denied" size="sm" dot>Emergency</Badge>;
      case 'maintenance':
        return <Badge variant="pending" size="sm">Maintenance</Badge>;
      case 'event':
        return <Badge variant="accent" size="sm">Event</Badge>;
      default:
        return <Badge variant="teal" size="sm">General</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-6 bg-white rounded-xl border border-border shadow-card">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="teal">Resident Portal</Badge>
            <Badge variant="accent">{flatLabel}</Badge>
          </div>
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight">
            Welcome, {user?.name || 'Resident'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Pre-approve visitor passes, view active visits, and approve gate walk-ins in real-time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="approved" dot>Flat Active</Badge>
        </div>
      </div>

      {/* Dismissible Push Notification Banner */}
      {showPushBanner && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-teal-900 text-white shadow-subtle border border-teal-800">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5 sm:mt-0">
              <BellRing className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <p className="font-semibold text-sm text-white">
                Get alerts when visitors arrive, even when the app is closed
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                Stay updated with instant gate arrivals and walk-in approval requests on this device.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
            <Button
              size="sm"
              variant="primary"
              onClick={handleEnablePush}
              disabled={enablingPush}
              isLoading={enablingPush}
            >
              Enable
            </Button>
            <button
              type="button"
              onClick={handleDismissPushBanner}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Two Quick Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card
          hoverable
          className="p-5 flex items-center justify-between group cursor-pointer border-l-4 border-l-accent"
          onClick={() => navigate('/resident/invite')}
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-orange-50 border border-orange-200/80 flex items-center justify-center text-accent shrink-0 group-hover:scale-105 transition-transform">
              <PlusCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-teal-deep group-hover:text-accent transition-colors">
                Invite Visitor
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Generate pre-approved digital QR pass for guests 
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-accent group-hover:translate-x-1 transition-all shrink-0" />
        </Card>

        <Card
          hoverable
          className="p-5 flex items-center justify-between group cursor-pointer border-l-4 border-l-[#52366F]"
          onClick={() => navigate('/resident/passes')}
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-border flex items-center justify-center text-teal-deep shrink-0 group-hover:scale-105 transition-transform">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-teal-deep group-hover:text-accent transition-colors">
                My Passes
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                View active passes, copy 6-digit codes, or cancel entries
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-accent group-hover:translate-x-1 transition-all shrink-0" />
        </Card>
      </div>

      {/* Quick Resident Stats & Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Passes Summary */}
        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Passes</span>
            <QrCode className="w-4 h-4 text-accent" />
          </div>
          <div className="mt-4">
            <div className="text-2xl font-bold text-teal-deep">
              {loadingPasses ? '—' : activePassCount}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {activePassCount === 1 ? '1 valid pass active now' : `${activePassCount} valid passes active now`}
            </p>
          </div>
        </Card>

        {/* Flat Assignment */}
        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">My Flat</span>
            <Home className="w-4 h-4 text-teal-deep" />
          </div>
          <div className="mt-4">
            <div className="text-xl font-bold text-teal-deep">{flatLabel}</div>
            <p className="text-xs text-slate-500 mt-1">Verified resident occupant</p>
          </div>
        </Card>

        {/* Total Issued Passes */}
        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Passes Issued</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-4">
            <div className="text-2xl font-bold text-teal-deep">
              {loadingPasses ? '—' : totalPassCount}
            </div>
            <p className="text-xs text-slate-500 mt-1">Across all visitor categories</p>
          </div>
        </Card>

        {/* Open Complaints Summary */}
        <Link to="/resident/complaints" className="block group">
          <Card className="p-5 flex flex-col justify-between h-full group-hover:border-amber-400 group-hover:shadow-card transition-all">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider group-hover:text-amber-700">Open Tickets</span>
              <MessageSquareWarning className="w-4 h-4 text-amber-500" />
            </div>
            <div className="mt-4">
              <div className="text-2xl font-bold text-amber-600">
                {loadingComplaints ? '—' : openComplaintsCount}
              </div>
              <p className="text-xs text-slate-500 mt-1 flex items-center justify-between">
                <span>Active complaints</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-transform" />
              </p>
            </div>
          </Card>
        </Link>
      </div>

      {/* Auto-Approve Delivery Rules Quick Card */}
      <Link to="/resident/deliveries" className="block group">
        <Card className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:border-emerald-400 hover:shadow-card transition-all">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
              <PackageCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-teal-deep group-hover:text-accent transition-colors">
                  Delivery Auto-Approval Rules
                </h3>
                <Badge variant={activeRulesCount > 0 ? 'approved' : 'default'} size="sm">
                  {activeRulesCount} Active
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeRulesCount > 0
                  ? `${activeRulesCount} delivery auto-approve rule${activeRulesCount === 1 ? '' : 's'} active for your flat.`
                  : 'Expecting Swiggy, Zomato, Amazon or Blinkit? Let them in automatically.'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0" />
        </Card>
      </Link>

      {/* Society Notices (Top 2 recent notices) */}
      <Card className="overflow-hidden shadow-subtle border-border">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border p-4 sm:px-6">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-accent" />
            <div>
              <CardTitle className="text-sm font-bold text-teal-deep">Society Notices</CardTitle>
              <CardDescription className="text-xs">
                Important announcements from society management.
              </CardDescription>
            </div>
          </div>
          <Link
            to="/resident/notices"
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
          >
            View all notices
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {loadingNotices ? (
            <div className="p-5 text-center text-xs text-slate-400 animate-pulse">
              Loading notices...
            </div>
          ) : recentNotices.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No active notices posted.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {recentNotices.map((n) => (
                <Link
                  key={n.id}
                  to="/resident/notices"
                  className="p-4 sm:px-6 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors block"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {n.is_pinned && <Pin className="w-3 h-3 text-accent fill-accent shrink-0" />}
                      <span className="font-bold text-xs text-teal-deep truncate">{n.title}</span>
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full bg-accent shrink-0" title="Unread" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate max-w-md">
                      {n.body}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {renderCategoryBadge(n.category)}
                    <span className="text-[11px] text-slate-400">
                      {formatRelativeTime(n.created_at)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Latest 3 Visits for This Flat */}
      <Card className="overflow-hidden shadow-subtle border-border">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border p-4 sm:px-6">
          <div>
            <CardTitle className="text-sm font-bold text-teal-deep">Recent Flat Visitors</CardTitle>
            {/* <CardDescription className="text-xs">
              Latest 3 entry/exit activities logged for {flatLabel}.
            </CardDescription> */}
          </div>
          <Link
            to="/resident/history"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
          >
            View all flat history
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </CardHeader>

        <CardContent className="p-0">
          {loadingVisits ? (
            <div className="p-6 text-center text-xs text-slate-400 animate-pulse">
              Loading recent flat visits...
            </div>
          ) : latestVisits.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No recent visitors recorded for your flat yet.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {latestVisits.map((v) => (
                <div key={v.id} className="p-4 sm:px-6 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs text-teal-deep">{v.visitor_name}</span>
                      <span className="text-[11px] text-slate-400 capitalize">({v.type === 'walk_in' ? 'Walk-in' : 'Pass'})</span>
                      {v.auto_approved && (
                        <Badge variant="approved" size="sm">Auto-approved</Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Purpose: {v.purpose === 'Delivery' && v.company ? `Delivery (${v.company})` : v.purpose || 'General'}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono text-[11px] text-slate-600 hidden sm:block">
                      {v.entry_time ? (
                        <div className="text-emerald-700">{formatIST(v.entry_time)}</div>
                      ) : (
                        <div className="text-slate-400 italic">No entry</div>
                      )}
                    </div>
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

export default ResidentDashboard;
