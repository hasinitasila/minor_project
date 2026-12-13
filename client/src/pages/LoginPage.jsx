import React, { useState, useEffect } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getRoleHome } from '../components/auth/ProtectedRoute';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import {
  ShieldCheck,
  Eye,
  EyeOff,
  Lock,
  Mail,
  AlertCircle,
  Building2,
  UserCheck,
  KeyRound,
  ArrowRight,
} from 'lucide-react';

export const LoginPage = () => {
  const { user, isAuthenticated, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    document.title = 'SocietyHub — Sign In';
  }, []);

  // If already logged in, redirect to role home
  if (isAuthenticated && user) {
    return <Navigate to={getRoleHome(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMessage('Please enter both email and password.');
      return;
    }

    setErrorMessage('');
    setIsLoading(true);

    try {
      const loggedInUser = await login(email, password);
      navigate(getRoleHome(loggedInUser.role), { replace: true });
    } catch (err) {
      setErrorMessage(err.message || 'Invalid email or password');
    } finally {
      setIsLoading(false);
    }
  };

  const showDemoLogins = import.meta.env.VITE_SHOW_DEMO_LOGINS === 'true';

  const handleQuickFill = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('demo1234');
    setErrorMessage('');
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col md:flex-row items-stretch justify-center">
      {/* Left / Brand Panel (Deep Teal #12292E) */}
      <div className="md:w-5/12 lg:w-4/12 bg-[#52366F] text-white p-8 md:p-12 flex flex-col justify-between relative overflow-hidden select-none">
        {/* Subtle geometric background accent */}
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-accent/10 blur-2xl pointer-events-none" />
        <div className="absolute -left-16 -bottom-16 w-64 h-64 rounded-full bg-white/5 blur-2xl pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center text-white shadow-subtle">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white leading-tight">
                SocietyHub
              </h1>
              <p className="text-xs text-slate-300">Gate & Community Portal</p>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white leading-tight">
              Secure Gated Living.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Real-time gate pass approvals, seamless walk-in verification, and unified community management.
            </p>
          </div>

          {/* Value Highlights */}
          <div className="mt-8 space-y-3">
            <div className="flex items-start gap-3 text-xs text-slate-200">
              <div className="w-5 h-5 rounded-md bg-white/10 flex items-center justify-center text-accent shrink-0 mt-0.5">
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
              <span>Pre-approved QR visitor passes with instant validation.</span>
            </div>
            <div className="flex items-start gap-3 text-xs text-slate-200">
              <div className="w-5 h-5 rounded-md bg-white/10 flex items-center justify-center text-accent shrink-0 mt-0.5">
                <UserCheck className="w-3.5 h-3.5" />
              </div>
              <span>Live walk-in push notifications for residents.</span>
            </div>
            <div className="flex items-start gap-3 text-xs text-slate-200">
              <div className="w-5 h-5 rounded-md bg-white/10 flex items-center justify-center text-accent shrink-0 mt-0.5">
                <Building2 className="w-3.5 h-3.5" />
              </div>
              <span>End-to-end society and flat directory administration.</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 pt-8 mt-8 border-t border-white/10 text-[11px] text-slate-400">
          Protected by JWT authentication and role-based access control.
        </div>
      </div>

      {/* Right / Form Panel */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-12 lg:p-16">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-teal-deep tracking-tight">
              Sign in to your account
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Enter your credentials to access your society dashboard
            </p>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-rose-800 text-xs transition-all">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div className="flex-1 font-medium">{errorMessage}</div>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              leftIcon={<Mail className="w-4 h-4" />}
            />

            <div className="w-full flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-teal-deep tracking-wide flex items-center justify-between">
                <span>Password</span>
                <span className="text-[11px] text-slate-400 font-normal">Min 6 characters</span>
              </label>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-white text-teal-deep placeholder-slate-400 text-sm rounded-xl border border-border transition-colors duration-150 py-2.5 px-3.5 pl-10 pr-10 outline-none focus:border-teal-deep focus:ring-1 focus:ring-teal-deep"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 flex items-center text-slate-400 hover:text-teal-deep transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              fullWidth
              isLoading={isLoading}
              rightIcon={<ArrowRight className="w-4 h-4" />}
              className="mt-2"
            >
              Sign In
            </Button>
          </form>

          {/* Demo Accounts Quick-fill Section (enabled only when VITE_SHOW_DEMO_LOGINS=true) */}
          {showDemoLogins && (
            <div className="p-4 rounded-xl border border-border bg-white shadow-card space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-deep">
                <KeyRound className="w-3.5 h-3.5 text-accent" />
                <span>Demo Accounts (Click to Autofill)</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Pre-configured demo users for testing role dashboards and access control:
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickFill('admin@demo.com')}
                  className="flex flex-col items-center justify-center p-2.5 rounded-lg border border-border bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-teal-deep transition-colors text-center"
                >
                  <span className="text-xs font-bold">Admin</span>
                  <span className="text-[10px] text-slate-500 truncate w-full">admin@demo.com</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickFill('resident1@demo.com')}
                  className="flex flex-col items-center justify-center p-2.5 rounded-lg border border-border bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-teal-deep transition-colors text-center"
                >
                  <span className="text-xs font-bold">Resident</span>
                  <span className="text-[10px] text-slate-500 truncate w-full">A-101</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickFill('guard1@demo.com')}
                  className="flex flex-col items-center justify-center p-2.5 rounded-lg border border-border bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-teal-deep transition-colors text-center"
                >
                  <span className="text-xs font-bold">Guard</span>
                  <span className="text-[10px] text-slate-500 truncate w-full">Gate 1</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
