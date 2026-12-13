import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useNotices } from '../../context/NoticeContext';
import { useComplaints } from '../../context/ComplaintContext';
import { useDeliveries } from '../../context/DeliveryContext';
import { ResidentWalkinModal } from '../resident/ResidentWalkinModal';
import { EmergencyBanner } from '../notices/EmergencyBanner';
import { NotificationSettingsModal } from '../notifications/NotificationSettingsModal';
import { HelpChatWidget } from '../chat/HelpChatWidget';
import {
  ShieldCheck,
  Activity,
  Users,
  Home,
  Building2,
  LogOut,
  LayoutDashboard,
  History,
  QrCode,
  KeyRound,
  UserPlus,
  LogIn,
  Clock,
  Shield,
  Radio,
  Bell,
  MessageSquareWarning,
  PackageCheck,
} from 'lucide-react';

const roleNavConfigs = {
  admin: [
    { label: 'Dashboard', path: '/admin', icon: LayoutDashboard },
    { label: 'Flats', path: '/admin/flats', icon: Building2 },
    { label: 'People', path: '/admin/people', icon: Users },
    { label: 'Visit History', path: '/admin/history', icon: History },
    { label: 'Notices', path: '/admin/notices', icon: Bell },
    { label: 'Complaints', path: '/admin/complaints', icon: MessageSquareWarning },
  ],
  resident: [
    { label: 'Home', path: '/resident', icon: Home },
    { label: 'Invite Visitor', path: '/resident/invite', icon: QrCode },
    { label: 'My Passes', path: '/resident/passes', icon: KeyRound },
    { label: 'Deliveries', path: '/resident/deliveries', icon: PackageCheck },
    { label: 'Visit History', path: '/resident/history', icon: History },
    { label: 'Notices', path: '/resident/notices', icon: Bell },
    { label: 'Complaints', path: '/resident/complaints', icon: MessageSquareWarning },
  ],
  guard: [
    { label: 'Gate', path: '/guard', icon: ShieldCheck },
    { label: 'Inside Now', path: '/guard/inside', icon: LogIn },
    { label: 'Walk-in', path: '/guard/walk-in', icon: UserPlus },
    { label: 'Today Visits', path: '/guard/today', icon: Clock },
    { label: 'Notices', path: '/guard/notices', icon: Bell },
  ],
};

export const AppShell = ({ children }) => {
  const { user, logout } = useAuth();
  const { isConnected, isReconnecting } = useSocket();
  const { unreadCount } = useNotices();
  const { adminOpenCount } = useComplaints();
  const { autoApprovedBadgeCount } = useDeliveries();
  const location = useLocation();
  const navigate = useNavigate();

  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navItems = user?.role && roleNavConfigs[user.role]
    ? roleNavConfigs[user.role]
    : [
        { label: 'Overview', path: '/', icon: LayoutDashboard },
      ];

  const roleLabels = {
    admin: 'Administrator',
    resident: user?.block && user?.number ? `Resident (${user.block}-${user.number})` : 'Resident',
    guard: 'Security Guard',
  };

  const roleInitials = {
    admin: 'AD',
    resident: user?.block && user?.number ? `${user.number}` : 'RE',
    guard: 'GD',
  };

  return (
    <div className="h-screen h-[100dvh] flex flex-col bg-canvas text-teal-deep overflow-hidden">
      {/* Top Persistent Emergency Banner */}
      <EmergencyBanner />

      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {/* Desktop Sidebar (Side Ribbon #52366F) - Fixed & Always Visible */}
        <aside className="hidden md:flex md:w-64 flex-col bg-[#52366F] text-slate-100 p-5 shrink-0 select-none justify-between border-r border-[#432b5c] h-full overflow-y-auto">
        <div className="flex flex-col gap-6">
          {/* Brand header */}
          <div className="flex items-center justify-between px-2 pt-1">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center text-white shadow-subtle">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-sm tracking-tight text-white leading-tight">
                  SocietyHub
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  Gate & Community
                </span>
              </div>
            </div>

            {/* Live Socket Status for Resident and Guard */}
            {(user?.role === 'resident' || user?.role === 'guard') && (
              <div
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                  isConnected
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                }`}
                title={isConnected ? 'Realtime Connected' : isReconnecting ? 'Reconnecting...' : 'Connecting...'}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                <span>{isConnected ? 'Live' : isReconnecting ? 'Reconnecting' : 'Syncing'}</span>
              </div>
            )}
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-1.5">
            <span className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Menu
            </span>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={`
                    flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium
                    transition-colors duration-150
                    ${isActive
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }
                  `}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-accent' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.label === 'Notices' && unreadCount > 0 && (user?.role === 'resident' || user?.role === 'guard') ? (
                    <span className="text-[10px] bg-accent text-white px-2 py-0.5 rounded-full font-bold shadow-subtle animate-pulse">
                      {unreadCount}
                    </span>
                  ) : item.label === 'Complaints' && adminOpenCount > 0 && user?.role === 'admin' ? (
                    <span className="text-[10px] bg-amber-500 text-white px-2 py-0.5 rounded-full font-bold shadow-subtle animate-pulse">
                      {adminOpenCount}
                    </span>
                  ) : item.label === 'Deliveries' && autoApprovedBadgeCount > 0 && user?.role === 'resident' ? (
                    <span className="text-[10px] bg-emerald-500 text-white px-2 py-0.5 rounded-full font-bold shadow-subtle animate-pulse">
                      {autoApprovedBadgeCount}
                    </span>
                  ) : item.badge ? (
                    <span className="text-[10px] bg-white/10 text-slate-300 px-1.5 py-0.5 rounded-md font-normal">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* User Profile & Logout section in Sidebar */}
        <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-accent/20 border border-accent/40 flex items-center justify-center text-accent text-xs font-bold shrink-0">
                {user ? roleInitials[user.role] || 'US' : '??'}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-semibold text-white truncate">
                  {user?.name || 'User'}
                </span>
                <span className="text-[11px] text-slate-400 truncate">
                  {user ? roleLabels[user.role] : 'Guest'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsNotificationModalOpen(true)}
            className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-medium transition-colors"
          >
            <Bell className="w-3.5 h-3.5 text-accent" />
            <span>Notification Settings</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-medium transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 text-rose-400" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden shrink-0 flex items-center justify-between px-4 py-3 bg-[#52366F] text-white shadow-sm border-b border-[#432b5c]">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-accent flex items-center justify-center text-white">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-xs tracking-tight">SocietyHub</span>
            <span className="text-[10px] text-slate-400">
              {user?.name} ({user?.role})
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {(user?.role === 'resident' || user?.role === 'guard') && (
            <div
              className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                isConnected
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span>{isConnected ? 'Live' : 'Sync'}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setIsNotificationModalOpen(true)}
            className="p-1.5 rounded-lg bg-white/10 text-slate-300 hover:text-white"
            title="Notification Settings"
          >
            <Bell className="w-4 h-4" />
          </button>
          <button
            onClick={handleLogout}
            className="p-1.5 rounded-lg bg-white/10 text-rose-400 hover:text-white"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Real-time resident walk-in approval popups */}
      <ResidentWalkinModal />

      {/* Main Content Area - Scrollable */}
      <main className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto pb-20 md:pb-8">
        <div className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-border px-1 py-1.5 flex items-center justify-around overflow-x-auto shadow-dropdown">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={`
                flex flex-col items-center justify-center py-1 px-2 rounded-lg min-w-[50px] shrink-0
                transition-colors text-[10px]
                ${isActive ? 'text-accent font-semibold' : 'text-slate-500 hover:text-teal-deep'}
              `}
            >
              <div className="relative">
                <Icon className="w-4 h-4 mb-0.5" />
                {item.label === 'Notices' && unreadCount > 0 && (user?.role === 'resident' || user?.role === 'guard') && (
                  <span className="absolute -top-1.5 -right-2 bg-accent text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center shadow-sm">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
                {item.label === 'Complaints' && adminOpenCount > 0 && user?.role === 'admin' && (
                  <span className="absolute -top-1.5 -right-2 bg-amber-500 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center shadow-sm">
                    {adminOpenCount > 9 ? '9+' : adminOpenCount}
                  </span>
                )}
                {item.label === 'Deliveries' && autoApprovedBadgeCount > 0 && user?.role === 'resident' && (
                  <span className="absolute -top-1.5 -right-2 bg-emerald-500 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center shadow-sm">
                    {autoApprovedBadgeCount > 9 ? '9+' : autoApprovedBadgeCount}
                  </span>
                )}
              </div>
              <span className="truncate max-w-[65px]">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
      </div>

      {/* Device Notification Settings Modal */}
      <NotificationSettingsModal
        isOpen={isNotificationModalOpen}
        onClose={() => setIsNotificationModalOpen(false)}
      />

      {/* Read-only In-App Help Chatbot */}
      <HelpChatWidget />
    </div>
  );
};

export default AppShell;
