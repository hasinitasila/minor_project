import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import {
  ShieldCheck,
  QrCode,
  UserPlus,
  Clock,
  CheckCircle2,
  XCircle,
  LogIn,
} from 'lucide-react';

export const GuardDashboard = () => {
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

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-6 bg-white rounded-xl border border-border shadow-card">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="teal">Security Desk</Badge>
            <span className="text-xs text-slate-400">• Gate Entry & Exit Control</span>
          </div>
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight">
            Welcome, {user?.name || 'Security Guard'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Scan pre-approved visitor QR passes, request live resident approval for walk-ins, and log departures.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="approved" dot>Gate Station Online</Badge>
        </div>
      </div>

      {/* Role Verification & Access Control Testing Card */}
      <Card>
        <CardHeader>
          <CardTitle>Role-Based API Verification</CardTitle>
          <CardDescription>
            Test guard permissions and confirm strict administrative and resident endpoint restrictions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="sm"
              isLoading={isPinging}
              onClick={() => testRolePing('/api/guard/ping', 'Guard Ping')}
            >
              Test Guard Route (/api/guard/ping)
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

      {/* Quick Desk Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">QR Code Scanner</span>
            <QrCode className="w-4 h-4 text-accent" />
          </div>
          <div className="mt-4">
            <div className="text-xl font-bold text-teal-deep">Verify Pass</div>
            <p className="text-xs text-slate-500 mt-1">Scan or enter 6-digit entry code</p>
          </div>
        </Card>

        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Walk-in Visitor</span>
            <UserPlus className="w-4 h-4 text-teal-deep" />
          </div>
          <div className="mt-4">
            <div className="text-xl font-bold text-teal-deep">Log Walk-in</div>
            <p className="text-xs text-slate-500 mt-1">Request approval from resident</p>
          </div>
        </Card>

        <Card className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Current Inside</span>
            <LogIn className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-4">
            <div className="text-xl font-bold text-teal-deep">2 Active</div>
            <p className="text-xs text-slate-500 mt-1">Visitors on premises right now</p>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default GuardDashboard;
