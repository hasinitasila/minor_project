import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import {
  Building2,
  Users,
  Shield,
  History,
  CheckCircle2,
  XCircle,
  RefreshCw,
  LogIn,
  AlertCircle,
  Calendar,
} from 'lucide-react';

export const AdminDashboard = () => {
  const { user } = useAuth();
  const toast = useToast();

  // Stats State
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(null);

  // RBAC test state
  const [pingResult, setPingResult] = useState(null);
  const [isPinging, setIsPinging] = useState(false);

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

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const testRolePing = async (endpoint, label) => {
    setIsPinging(true);
    setPingResult(null);
    try {
      const data = await api.get(endpoint);
      setPingResult({ success: true, message: data.message, endpoint, label });
      toast.success(`${label}: ${data.message}`);
    } catch (err) {
      setPingResult({
        success: false,
        message: err.message || 'Access blocked',
        status: err.status || 403,
        endpoint,
        label,
      });
      toast.error(`${label}: ${err.message || 'Access blocked'}`);
    } finally {
      setIsPinging(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-6 bg-white rounded-xl border border-border shadow-card">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="teal">Administrator Portal</Badge>
            <span className="text-xs text-slate-400">• Full System Access</span>
          </div>
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight">
            Welcome, {user?.name || 'Administrator'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage society infrastructure, residents, security personnel, and view audit history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${statsLoading ? 'animate-spin' : ''}`} />}
            onClick={fetchStats}
            disabled={statsLoading}
          >
            Refresh Stats
          </Button>
          <Badge variant="approved" dot>Active Session</Badge>
        </div>
      </div>

      {/* Real Live Stats Grid from /api/admin/stats */}
      {statsLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => (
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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
              <p className="text-xs text-slate-500 mt-1">Registered flat occupants</p>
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
              <p className="text-xs text-slate-500 mt-1">Security desk personnel</p>
            </div>
          </Card>

          {/* Visitors Today (IST) */}
          <Card className="p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Visitors Today</span>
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
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Inside Now</span>
              <LogIn className="w-4 h-4 text-accent" />
            </div>
            <div className="mt-4">
              <div className="text-2xl font-bold text-teal-deep">{stats?.currentlyInside ?? 0}</div>
              <p className="text-xs text-slate-500 mt-1">Active visitors on campus</p>
            </div>
          </Card>
        </div>
      )}

      {/* Role Verification & Access Control Testing Card */}
      <Card>
        <CardHeader>
          <CardTitle>Role-Based API Verification</CardTitle>
          <CardDescription>
            Test backend access control endpoints to confirm permission enforcement and role blocking.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="sm"
              isLoading={isPinging}
              onClick={() => testRolePing('/api/admin/ping', 'Admin Ping')}
            >
              Test Admin Route (/api/admin/ping)
            </Button>
            <Button
              variant="outline"
              size="sm"
              isLoading={isPinging}
              onClick={() => testRolePing('/api/guard/ping', 'Guard Route Block Test')}
            >
              Test Guard Route (/api/guard/ping)
            </Button>
            <Button
              variant="outline"
              size="sm"
              isLoading={isPinging}
              onClick={() => testRolePing('/api/resident/ping', 'Resident Route Block Test')}
            >
              Test Resident Route (/api/resident/ping)
            </Button>
          </div>

          {pingResult && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                pingResult.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {pingResult.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              )}
              <div>
                <span className="font-semibold">
                  [{pingResult.label}] {pingResult.endpoint}
                </span>
                <p className="mt-0.5">
                  {pingResult.success
                    ? `Status 200 OK — ${pingResult.message}`
                    : `Status ${pingResult.status || 403} Forbidden — ${pingResult.message}`}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminDashboard;
