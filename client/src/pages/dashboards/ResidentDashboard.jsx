import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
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
  KeyRound,
  PlusCircle,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';

export const ResidentDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [activePassCount, setActivePassCount] = useState(0);
  const [totalPassCount, setTotalPassCount] = useState(0);
  const [loadingPasses, setLoadingPasses] = useState(true);

  // RBAC test state
  const [pingResult, setPingResult] = useState(null);
  const [isPinging, setIsPinging] = useState(false);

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

    fetchPassSummary();
  }, []);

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
                Generate pre-approved digital QR pass for guests or delivery
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-accent group-hover:translate-x-1 transition-all shrink-0" />
        </Card>

        <Card
          hoverable
          className="p-5 flex items-center justify-between group cursor-pointer border-l-4 border-l-teal-deep"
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
    </div>
  );
};

export default ResidentDashboard;
