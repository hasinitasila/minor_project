import React from 'react';
import { useNotices } from '../../context/NoticeContext';
import { AlertTriangle, X, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const EmergencyBanner = () => {
  const { emergencyBanner, dismissEmergencyBanner } = useNotices();
  const { user } = useAuth();

  if (!emergencyBanner) return null;

  const noticesPath = user?.role === 'admin'
    ? '/admin/notices'
    : user?.role === 'guard'
    ? '/guard/notices'
    : '/resident/notices';

  return (
    <div className="bg-rose-600 text-white px-4 py-2.5 shadow-md sticky top-0 z-50 animate-fade-in border-b border-rose-700 shrink-0">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-6 h-6 rounded-md bg-white/20 flex items-center justify-center shrink-0 animate-pulse">
            <AlertTriangle className="w-4 h-4 text-white" />
          </div>
          <div className="truncate">
            <span className="font-extrabold uppercase tracking-wider text-[10px] bg-white text-rose-700 px-1.5 py-0.5 rounded mr-2 inline-block">
              EMERGENCY
            </span>
            <span className="font-semibold text-white truncate">{emergencyBanner.title}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to={noticesPath}
            className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-white/90 hover:text-white underline underline-offset-2"
          >
            <span>View notice</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => dismissEmergencyBanner(emergencyBanner.id)}
            className="p-1 rounded-md text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            title="Dismiss emergency alert"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default EmergencyBanner;
