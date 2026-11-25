import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import {
  Home,
  QrCode,
  Users,
  CheckCircle2,
  XCircle,
  Bell,
  Clock,
} from 'lucide-react';

export const ResidentDashboard = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [pingResult, setPingResult] = useState(null);
  const [isPinging, setIsPinging] = useState(false);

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

  const flatLabel = user?.block && user?.number ? `${user.block} - ${user.number}` : 'Unassigned Flat';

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

      {/* Role Verification & Access Control Testing Card */}
      <Card>
        <CardHeader>
          <CardTitle>Role-Based API Verification</CardTitle>
          <CardDescription>
            Test backend access control to confirm resident permissions and administrative isolation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="sm"
              isLoading={isPinging}
              onClick={() => testRolePing('/api/resident/ping', 'Resident Ping')}
            >
              Test Resident Route (/api/resident/ping)
            </Button>
            <Button
              variant="outline"
              size="sm"
              isLoading={isPinging}
              onClick={() => testRolePing('/api/admin/ping', 'Admin Route Block Test')}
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

      {/* Quick Resident Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">My Flat</span>
            <Home className="w-4 h-4 text-accent" />
          </div>
          <div className="mt-4">
            <div className="text-xl font-bold text-teal-deep">{flatLabel}</div>
            <p className="text-xs text-slate-500 mt-1">Verified resident occupant</p>
          </div>
        </Card>

        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Quick Invite</span>
            <QrCode className="w-4 h-4 text-teal-deep" />
          </div>
          <div className="mt-4">
            <div className="text-xl font-bold text-teal-deep">QR Pass</div>
            <p className="text-xs text-slate-500 mt-1">Create guest or delivery pass</p>
          </div>
        </Card>

        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Gate Activity</span>
            <Bell className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-4">
            <div className="text-xl font-bold text-teal-deep">Live Sync</div>
            <p className="text-xs text-slate-500 mt-1">Walk-in instant approval ready</p>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default ResidentDashboard;
