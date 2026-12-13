import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import { formatIST, formatDuration } from '../../components/history/VisitHistory';
import {
  Building2,
  Users,
  Shield,
  History,
  RefreshCw,
  LogIn,
  AlertCircle,
  Calendar,
  ArrowRight,
  User,
  MessageSquareWarning,
} from 'lucide-react';

export const AdminDashboard = () => {
  const { user } = useAuth();
  const toast = useToast();

  // Document Title
  useEffect(() => {
    document.title = 'Admin Dashboard — SocietyHub';
  }, []);

  // Stats State
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(null);

  // Recent Visits State (5 most recent)
  const [recentVisits, setRecentVisits] = useState([]);
  const [visitsLoading, setVisitsLoading] = useState(true);

  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const data = await api.get('/api/admin/stats');
      setStats(data);
    } catch (err) {
      setStatsError(err.message || 'Failed to load society stats.');
      toast.error('Unable to fetch live statistics');
    } finally {
      setStatsLoading(false);
    }
  }, [toast]);

  const fetchRecentVisits = useCallback(async () => {
    setVisitsLoading(true);
    try {
      const data = await api.get('/api/visits?page=1&pageSize=5');
      setRecentVisits(data.items || []);
    } catch (err) {
      console.error('[AdminDashboard] Failed to fetch recent visits:', err);
    } finally {
      setVisitsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    fetchRecentVisits();
  }, [fetchStats, fetchRecentVisits]);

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

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-6 bg-white rounded-xl border border-border shadow-card">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="teal">Administrator Portal</Badge>
            {/* <span className="text-xs text-slate-400">• Full Society Governance</span> */}
          </div>
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight">
            Welcome, {user?.name || 'Administrator'}
          </h1>
          {/* <p className="text-xs text-slate-500 mt-1">
            Manage society infrastructure, residents, security personnel, and view audit history.
          </p> */}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              fetchStats();
              fetchRecentVisits();
            }}
            disabled={statsLoading}
            className="text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${statsLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Badge variant="approved" dot>Active Session</Badge>
        </div>
      </div>

      {/* Real Live Stats Grid from /api/admin/stats */}
      {statsLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="p-5 animate-pulse">
              <div className="h-4 bg-slate-200 rounded w-1/2 mb-4"></div>
              <div className="h-8 bg-slate-200 rounded w-1/3 mb-2"></div>
              <div className="h-3 bg-slate-100 rounded w-2/3"></div>
            </Card>
          ))}
        </div>
      ) : statsError ? (
        <Card className="border-rose-200 bg-rose-50/40 p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h4 className="text-sm font-semibold text-rose-900">Failed to load statistics</h4>
              <p className="text-xs text-rose-700 mt-0.5">{statsError}</p>
              <div className="mt-3">
                <Button variant="danger" size="sm" onClick={fetchStats}>
                  Retry Loading
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {/* Total Flats */}
          <Card className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Flats</span>
              <Building2 className="w-4 h-4 text-accent" />
            </div>
            <div className="mt-4">
              <div className="text-2xl font-bold text-teal-deep">{stats?.totalFlats ?? 0}</div>
              <p className="text-xs text-slate-500 mt-1">Configured society units</p>
            </div>
          </Card>

          {/* Total Residents */}
          <Card className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Residents</span>
              <Users className="w-4 h-4 text-teal-deep" />
            </div>
            <div className="mt-4">
              <div className="text-2xl font-bold text-teal-deep">{stats?.totalResidents ?? 0}</div>
              <p className="text-xs text-slate-500 mt-1">Registered occupants</p>
            </div>
          </Card>

          {/* Total Guards */}
          <Card className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Guards</span>
              <Shield className="w-4 h-4 text-teal-deep" />
            </div>
            <div className="mt-4">
              <div className="text-2xl font-bold text-teal-deep">{stats?.totalGuards ?? 0}</div>
              <p className="text-xs text-slate-500 mt-1">Security personnel</p>
            </div>
          </Card>

          {/* Visitors Today (IST) */}
          <Card className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Visitors</span>
              <Calendar className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-4">
              <div className="text-2xl font-bold text-teal-deep">{stats?.visitorsToday ?? 0}</div>
              <p className="text-xs text-slate-500 mt-1">Today (Asia/Kolkata)</p>
            </div>
          </Card>

          {/* Currently Inside */}
          <Card className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Inside</span>
              <LogIn className="w-4 h-4 text-accent" />
            </div>
            <div className="mt-4">
              <div className="text-2xl font-bold text-teal-deep">{stats?.currentlyInside ?? 0}</div>
              <p className="text-xs text-slate-500 mt-1">Active on campus</p>
            </div>
          </Card>

          {/* Open Complaints */}
          <Link to="/admin/complaints" className="block group">
            <Card className="p-5 flex flex-col justify-between h-full group-hover:border-amber-400 group-hover:shadow-card transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider group-hover:text-amber-700">Open Tickets</span>
                <MessageSquareWarning className="w-4 h-4 text-amber-500" />
              </div>
              <div className="mt-4">
                <div className="text-2xl font-bold text-amber-600">{stats?.openComplaints ?? 0}</div>
                <p className="text-xs text-slate-500 mt-1 flex items-center justify-between">
                  <span>Open complaints</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 transition-transform" />
                </p>
              </div>
            </Card>
          </Link>
        </div>
      )}

      {/* 5 Most Recent Visits */}
      <Card className="overflow-hidden shadow-subtle border-border">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border p-4 sm:px-6">
          <div>
            <CardTitle className="text-sm font-bold text-teal-deep">Recent Society Visits</CardTitle>
            {/* <CardDescription className="text-xs">
              Latest 5 visitor movements across all society blocks.
            </CardDescription> */}
          </div>
          <Link
            to="/admin/history"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
          >
            View all history
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </CardHeader>

        <CardContent className="p-0">
          {visitsLoading ? (
            <div className="p-6 text-center text-xs text-slate-400 animate-pulse">
              Loading recent visits...
            </div>
          ) : recentVisits.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No recorded visits yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-canvas border-b border-border text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Visitor</th>
                    <th className="px-4 py-3">Flat</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Entry Time (IST)</th>
                    <th className="px-5 py-3 text-right">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentVisits.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3">
                        <span className="font-bold text-teal-deep block">{v.visitor_name}</span>
                        {v.visitor_phone && (
                          <span className="text-[11px] text-slate-400 font-mono">
                            {v.visitor_phone}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-teal-deep">
                        {v.flat?.block} - {v.flat?.number}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600">
                        {v.type === 'walk_in' ? 'Walk-in' : 'Pass'}
                      </td>
                      <td className="px-4 py-3">
                        {renderStatusBadge(v.status)}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        {v.entry_time ? formatIST(v.entry_time) : <span className="text-slate-400 italic">No entry</span>}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-[11px] text-slate-600">
                        {formatDuration(v.duration_minutes)}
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

export default AdminDashboard;
