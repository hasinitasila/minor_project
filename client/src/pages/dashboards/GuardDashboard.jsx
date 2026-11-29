import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import { QrScannerModal } from '../../components/guard/QrScannerModal';
import { formatRelativeTime } from '../notices/NoticeListPage';
import {
  ShieldCheck,
  Camera,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  Home,
  AlertCircle,
  LogIn,
  RotateCcw,
  Sparkles,
  Phone,
  Bell,
  Pin,
  ArrowRight,
} from 'lucide-react';

export const GuardDashboard = () => {
  const { user } = useAuth();
  const toast = useToast();

  const [code, setCode] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isAllowingEntry, setIsAllowingEntry] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null); // { valid, reason, message, pass }
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [insideCount, setInsideCount] = useState(0);

  // 2 Most recent notices
  const [recentNotices, setRecentNotices] = useState([]);
  const [loadingNotices, setLoadingNotices] = useState(true);

  const inputRef = useRef(null);

  // Auto-focus the input on mount & set title
  useEffect(() => {
    document.title = 'Main Gate Security — SmartSociety';
    inputRef.current?.focus();
    fetchInsideCount();
    fetchRecentNotices();
  }, []);

  const fetchInsideCount = async () => {
    try {
      const data = await api.get('/api/gate/inside');
      setInsideCount(data.visits?.length || 0);
    } catch (err) {
      console.error('Failed to load inside count:', err);
    }
  };

  const fetchRecentNotices = async () => {
    try {
      const data = await api.get('/api/notices?pageSize=2');
      setRecentNotices(data.items || []);
    } catch (err) {
      console.error('Failed to load notices for guard:', err);
    } finally {
      setLoadingNotices(false);
    }
  };

  const formatIST = (dateString) => {
    if (!dateString) return '';
    return new Date(dateString).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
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

  const handleVerify = async (codeToVerify) => {
    const clean = (codeToVerify || code).trim();
    if (clean.length !== 6 || !/^\d{6}$/.test(clean)) {
      return;
    }

    setIsVerifying(true);
    setVerifyResult(null);

    try {
      const data = await api.post('/api/gate/verify', { code: clean });
      setVerifyResult(data);
    } catch (err) {
      setVerifyResult({
        valid: false,
        reason: 'error',
        message: err.message || 'Verification request failed. Please check network.',
        pass: null,
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(val);

    // Auto-verify when 6 digits are entered
    if (val.length === 6) {
      handleVerify(val);
    } else {
      setVerifyResult(null);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && code.length === 6) {
      handleVerify(code);
    }
  };

  const handleScanSuccess = (scannedCode) => {
    setIsScannerOpen(false);
    setCode(scannedCode);
    handleVerify(scannedCode);
  };

  const handleAllowEntry = async () => {
    if (!verifyResult?.pass?.code) return;

    setIsAllowingEntry(true);
    try {
      const res = await api.post('/api/gate/entry', { code: verifyResult.pass.code });
      toast.success(
        res.message || `Entry allowed for ${verifyResult.pass.visitor_name}!`,
        'Visitor Checked In'
      );
      handleResetForm();
      fetchInsideCount();
    } catch (err) {
      toast.error(err.message || 'Failed to record entry');
      // If error (e.g. already used concurrently), re-verify to show updated status
      handleVerify(verifyResult.pass.code);
    } finally {
      setIsAllowingEntry(false);
    }
  };

  const handleResetForm = () => {
    setCode('');
    setVerifyResult(null);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  return (
    <div className="space-y-6 max-w-xl mx-auto">
      {/* Compact Welcome Line */}
      <div className="flex items-center justify-between pb-2 border-b border-border/70">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-teal-900 flex items-center justify-center text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <span className="text-xs font-bold text-teal-deep tracking-tight">Main Gate Security</span>
            <span className="text-[11px] text-slate-400 block -mt-0.5">
              Duty: {user?.name || 'Guard'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/guard/inside" title="View visitors inside now">
            <Badge variant="accent" size="sm" className="hover:opacity-85 transition-opacity cursor-pointer">
              Inside now: {insideCount}
            </Badge>
          </Link>
          <Badge variant="approved" dot size="sm">
            Gate Active
          </Badge>
        </div>
      </div>

      {/* Main Verification Card */}
      <Card className="p-6 space-y-6">
        <div className="text-center">
          <h2 className="text-xl font-bold text-teal-deep tracking-tight">
            Visitor Pass Verification
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Type the 6-digit code or scan the visitor's digital QR pass.
          </p>
        </div>

        {/* Big Code Input */}
        <div className="space-y-3">
          <div className="relative">
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={code}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder="• • • • • •"
              disabled={isVerifying || isAllowingEntry}
              className={`
                w-full text-center font-mono font-extrabold text-3xl sm:text-4xl tracking-[0.35em]
                py-4 px-4 rounded-xl border-2 transition-all outline-none
                ${verifyResult?.valid
                  ? 'border-emerald-500 bg-emerald-50/30 text-teal-deep focus:ring-2 focus:ring-emerald-400'
                  : verifyResult && !verifyResult.valid
                  ? 'border-rose-400 bg-rose-50/30 text-teal-deep focus:ring-2 focus:ring-rose-400'
                  : 'border-border bg-white text-teal-deep focus:border-teal-deep focus:ring-2 focus:ring-teal-deep/20'
                }
              `}
            />

            {code && (
              <button
                type="button"
                onClick={handleResetForm}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-teal-deep rounded-lg hover:bg-slate-100"
                title="Clear code"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Large Action Buttons for Mobile/Tablet Gate Guards */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button
              variant="secondary"
              size="lg"
              leftIcon={<Camera className="w-5 h-5 text-accent" />}
              onClick={() => setIsScannerOpen(true)}
              className="py-3.5 text-sm font-semibold shadow-subtle min-h-[48px]"
            >
              Scan QR
            </Button>

            <Button
              variant="primary"
              size="lg"
              disabled={code.length !== 6 || isVerifying}
              isLoading={isVerifying}
              onClick={() => handleVerify(code)}
              className="py-3.5 text-sm font-semibold shadow-subtle min-h-[48px]"
            >
              Verify Code
            </Button>
          </div>
        </div>

        {/* Verification Result Panel */}
        {verifyResult && (
          <div className="animate-in fade-in zoom-in-95 duration-200">
            {verifyResult.valid ? (
              /* VALID PASS: GREEN CARD */
              <div className="bg-emerald-50/70 border-2 border-emerald-400 rounded-xl p-5 space-y-4 shadow-card">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-200">
                  <div className="flex items-center gap-2 text-emerald-900">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span className="font-bold text-sm">Pass Verified — Authorized</span>
                  </div>
                  <Badge variant="approved" size="sm">
                    {verifyResult.pass.purpose || 'Visitor'}
                  </Badge>
                </div>

                {/* Visitor & Destination Details */}
                <div className="space-y-2.5 text-xs text-slate-700">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-400" /> Visitor Name
                    </span>
                    <span className="font-bold text-teal-deep text-sm">
                      {verifyResult.pass.visitor_name}
                    </span>
                  </div>

                  {verifyResult.pass.visitor_phone && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" /> Phone
                      </span>
                      <span className="font-mono text-slate-700">
                        {verifyResult.pass.visitor_phone}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <Home className="w-3.5 h-3.5 text-slate-400" /> Destination Flat
                    </span>
                    <span className="font-bold text-teal-deep bg-white px-2 py-0.5 rounded border border-emerald-200">
                      {verifyResult.pass.flat}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Resident Host</span>
                    <span className="font-medium text-slate-800">
                      {verifyResult.pass.resident_name}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-emerald-200/80 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" /> Validity
                    </span>
                    <span className="font-medium text-emerald-900">
                      {formatIST(verifyResult.pass.valid_from)} – {formatIST(verifyResult.pass.valid_to)} IST
                    </span>
                  </div>
                </div>

                {/* Big Allow Entry Button */}
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  isLoading={isAllowingEntry}
                  leftIcon={<LogIn className="w-5 h-5" />}
                  onClick={handleAllowEntry}
                  className="py-4 text-base font-bold bg-emerald-600 hover:bg-emerald-700 min-h-[52px] shadow-dropdown"
                >
                  Allow Entry
                </Button>
              </div>
            ) : (
              /* INVALID PASS: RED CARD */
              <div className="bg-rose-50/70 border-2 border-rose-300 rounded-xl p-5 space-y-4 shadow-card">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-rose-100 text-rose-700 shrink-0">
                    <XCircle className="w-6 h-6 text-rose-600" />
                  </div>
                  <div className="flex-1">
                    <h4 className="text-sm font-bold text-rose-900">Entry Rejected</h4>
                    <p className="text-xs text-rose-700 mt-1 font-medium leading-relaxed">
                      {verifyResult.message || 'This pass is not valid for entry.'}
                    </p>
                  </div>
                </div>

                {verifyResult.pass && (
                  <div className="p-3 bg-white/70 rounded-lg border border-rose-200 text-xs text-slate-600 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Visitor:</span>
                      <span className="font-semibold text-slate-800">{verifyResult.pass.visitor_name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Flat:</span>
                      <span className="font-semibold text-slate-800">{verifyResult.pass.flat}</span>
                    </div>
                  </div>
                )}

                <Button
                  variant="outline"
                  size="md"
                  fullWidth
                  onClick={handleResetForm}
                  leftIcon={<RotateCcw className="w-4 h-4" />}
                  className="bg-white border-rose-300 text-rose-900 hover:bg-rose-100/50 min-h-[44px]"
                >
                  Try Another Code
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Society Notices (Top 2 recent notices for guard) */}
      <Card className="overflow-hidden shadow-subtle border-border">
        <CardHeader className="flex flex-row items-center justify-between border-b border-border p-4">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-accent" />
            <div>
              <CardTitle className="text-xs font-bold text-teal-deep">Society Notices</CardTitle>
              <CardDescription className="text-[11px]">
                Advisories and alerts for gate personnel
              </CardDescription>
            </div>
          </div>
          <Link
            to="/guard/notices"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
          >
            View all
            <ArrowRight className="w-3 h-3" />
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {loadingNotices ? (
            <div className="p-4 text-center text-xs text-slate-400 animate-pulse">
              Loading notices...
            </div>
          ) : recentNotices.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400">
              No active notices posted.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {recentNotices.map((n) => (
                <Link
                  key={n.id}
                  to="/guard/notices"
                  className="p-3 sm:px-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors block"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      {n.is_pinned && <Pin className="w-3 h-3 text-accent fill-accent shrink-0" />}
                      <span className="font-bold text-xs text-teal-deep truncate">{n.title}</span>
                      {!n.is_read && (
                        <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" title="Unread" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate max-w-xs sm:max-w-sm">
                      {n.body}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {renderCategoryBadge(n.category)}
                    <span className="text-[10px] text-slate-400">
                      {formatRelativeTime(n.created_at)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* QR Camera Scanner Modal */}
      <QrScannerModal
        isOpen={isScannerOpen}
        onClose={() => {
          setIsScannerOpen(false);
          inputRef.current?.focus();
        }}
        onScanSuccess={handleScanSuccess}
      />
    </div>
  );
};

export default GuardDashboard;
