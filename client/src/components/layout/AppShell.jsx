import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  ShieldCheck,
  Activity,
  Users,
  Home,
  Bell,
  Building2,
  Menu,
} from 'lucide-react';

const navItems = [
  { label: 'System Health', path: '/', icon: Activity },
  { label: 'Visitors', path: '/visitors', icon: Users, badge: 'Soon' },
  { label: 'Community', path: '/community', icon: Building2, badge: 'Soon' },
  { label: 'My Flat', path: '/flat', icon: Home, badge: 'Soon' },
];

export const AppShell = ({ children }) => {
  const location = useLocation();

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-canvas text-teal-deep">
      {/* Desktop Sidebar (Deep Teal #12292E) */}
      <aside className="hidden md:flex md:w-64 flex-col bg-teal-900 text-slate-100 p-5 shrink-0 select-none justify-between border-r border-teal-950/40">
        <div className="flex flex-col gap-8">
          {/* Brand header */}
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center text-white shadow-subtle">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-sm tracking-tight text-white leading-tight">
                SmartSociety
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                Gate & Community
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-1.5">
            <span className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Navigation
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
                  {item.badge && (
                    <span className="text-[10px] bg-white/10 text-slate-300 px-1.5 py-0.5 rounded-md font-normal">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="pt-4 border-t border-white/10 flex items-center gap-3 px-2">
          <div className="w-8 h-8 rounded-full bg-accent/20 border border-accent/40 flex items-center justify-center text-accent text-xs font-semibold">
            AD
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-medium text-white truncate">
              Admin Portal
            </span>
            <span className="text-[11px] text-slate-400 truncate">
              v1.0.0 • Prototype
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden flex items-center justify-between px-4 py-3.5 bg-teal-900 text-white sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-accent flex items-center justify-center text-white">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm tracking-tight">SmartSociety</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] bg-white/10 text-slate-200 px-2 py-0.5 rounded-md">
            Phase 1
          </span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 pb-20 md:pb-8">
        <div className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-border px-2 py-1.5 flex items-center justify-around shadow-dropdown">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={`
                flex flex-col items-center justify-center py-1 px-3 rounded-lg min-w-[56px]
                transition-colors text-[11px]
                ${isActive ? 'text-accent font-semibold' : 'text-slate-500 hover:text-teal-deep'}
              `}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};

export default AppShell;
