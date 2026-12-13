import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Badge } from '../ui/Badge';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import {
  History,
  Search,
  Filter,
  Calendar,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  Clock,
  User,
  Home,
  AlertCircle,
  FileText,
  RotateCcw,
  CheckCircle2,
  XCircle,
  LogIn,
  LogOut,
  HelpCircle,
} from 'lucide-react';

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'inside', label: 'Inside Now' },
  { value: 'exited', label: 'Exited' },
  { value: 'approved', label: 'Approved' },
  { value: 'pending', label: 'Pending' },
  { value: 'denied', label: 'Denied' },
  { value: 'expired', label: 'Expired' },
];

const TYPE_OPTIONS = [
  { value: '', label: 'All Types' },
  { value: 'pre_approved', label: 'Pre-approved' },
  { value: 'walk_in', label: 'Walk-in' },
];

export const formatIST = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

export const formatDuration = (mins) => {
  if (mins === null || mins === undefined) return '—';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
};

const getISTDateString = (date = new Date()) => {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
};

const getDatePresets = () => {
  const todayStr = getISTDateString(new Date());
  const [y, m, d] = todayStr.split('-').map(Number);

  const makeDateStr = (year, month, day) => {
    const dt = new Date(Date.UTC(year, month - 1, day));
    return dt.toISOString().slice(0, 10);
  };

  return [
    { id: 'all', label: 'All Dates', from: '', to: '' },
    { id: 'today', label: 'Today', from: todayStr, to: todayStr },
    {
      id: 'yesterday',
      label: 'Yesterday',
      from: makeDateStr(y, m, d - 1),
      to: makeDateStr(y, m, d - 1),
    },
    {
      id: 'last7',
      label: 'Last 7 Days',
      from: makeDateStr(y, m, d - 6),
      to: todayStr,
    },
    {
      id: 'last30',
      label: 'Last 30 Days',
      from: makeDateStr(y, m, d - 29),
      to: todayStr,
    },
    {
      id: 'thisMonth',
      label: 'This Month',
      from: makeDateStr(y, m, 1),
      to: todayStr,
    },
  ];
};

const formatShortDate = (yyyyMmDd) => {
  if (!yyyyMmDd) return '';
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
};

export const VisitHistory = ({
  title = 'Visit History',
  description = 'Chronological log of society gate entries, exits, and walk-in requests.',
  defaultFilters = {},
  hideDateFilter = false,
}) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const isGuard = user?.role === 'guard';

  // Filters state
  const [search, setSearch] = useState(defaultFilters.q || '');
  const [debouncedSearch, setDebouncedSearch] = useState(defaultFilters.q || '');
  const [status, setStatus] = useState(defaultFilters.status || '');
  const [type, setType] = useState(defaultFilters.type || '');
  const [from, setFrom] = useState(defaultFilters.from || '');
  const [to, setTo] = useState(defaultFilters.to || '');
  const [flatId, setFlatId] = useState(defaultFilters.flat_id || '');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);

  // Date dropdown popover state
  const [isDateMenuOpen, setIsDateMenuOpen] = useState(false);
  const dateMenuRef = useRef(null);

  useEffect(() => {
    if (!isDateMenuOpen) return;
    const handleOutsideClick = (e) => {
      if (dateMenuRef.current && !dateMenuRef.current.contains(e.target)) {
        setIsDateMenuOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setIsDateMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isDateMenuOpen]);

  // Flats list for Admin filter
  const [flats, setFlats] = useState([]);

  // Data states
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  // Load flats if Admin
  useEffect(() => {
    if (isAdmin) {
      api.get('/api/admin/flats')
        .then((data) => setFlats(data.flats || []))
        .catch(() => {});
    }
  }, [isAdmin]);

  // Fetch visits from API
  const fetchVisits = useCallback(async () => {
    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    params.set('page', page.toString());
    params.set('pageSize', pageSize.toString());

    if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
    if (status) params.set('status', status);
    if (type) params.set('type', type);

    // Guard is strictly locked to today on server; omit from/to for guards
    if (!isGuard) {
      if (from) params.set('from', from);
      if (to) params.set('to', to);
    }

    if (isAdmin && flatId) {
      params.set('flat_id', flatId);
    }

    try {
      const data = await api.get(`/api/visits?${params.toString()}`);
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      console.error('[VisitHistory] fetch error:', err);
      setError(err.message || 'Failed to load visit history. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedSearch, status, type, from, to, flatId, isAdmin, isGuard]);

  useEffect(() => {
    fetchVisits();
  }, [fetchVisits]);

  // Clear all filters
  const handleClearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setStatus('');
    setType('');
    setFrom('');
    setTo('');
    setFlatId('');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(debouncedSearch.trim()) ||
    Boolean(status) ||
    Boolean(type) ||
    Boolean(from) ||
    Boolean(to) ||
    Boolean(flatId);

  // Status Badge helper
  const renderStatusBadge = (visitStatus) => {
    switch (visitStatus) {
      case 'inside':
        return (
          <Badge variant="accent" size="sm" dot>
            Inside Now
          </Badge>
        );
      case 'exited':
        return (
          <Badge variant="exited" size="sm">
            Exited
          </Badge>
        );
      case 'approved':
        return (
          <Badge variant="approved" size="sm" dot>
            Approved
          </Badge>
        );
      case 'pending':
        return (
          <Badge variant="pending" size="sm" dot>
            Pending
          </Badge>
        );
      case 'denied':
        return (
          <Badge variant="denied" size="sm">
            Denied
          </Badge>
        );
      case 'expired':
        return (
          <Badge variant="default" size="sm">
            Expired
          </Badge>
        );
      default:
        return (
          <Badge variant="default" size="sm">
            {visitStatus}
          </Badge>
        );
    }
  };

  const selectedFlat = flats.find((f) => f.id.toString() === flatId.toString());

  const datePresets = getDatePresets();
  const activePreset = datePresets.find((p) => p.from === from && p.to === to);
  const dateButtonLabel = (() => {
    if (activePreset) return activePreset.label;
    if (from && to) return `${formatShortDate(from)} – ${formatShortDate(to)}`;
    if (from) return `From ${formatShortDate(from)}`;
    if (to) return `Until ${formatShortDate(to)}`;
    return 'All Dates';
  })();
  const hasDateFilter = Boolean(from || to);

  return (
    <div className="space-y-6">
      {/* Page Title & Subtitle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/70">
        <div>
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight flex items-center gap-2.5">
            <History className="w-6 h-6 text-accent" />
            {title}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{description}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchVisits}
            loading={loading}
            className="text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="p-4 sm:p-5 space-y-3.5 bg-white shadow-subtle border-border">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          {/* Search Box (4 cols) */}
          <div className="sm:col-span-2 lg:col-span-4 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search visitor name or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-border bg-canvas text-teal-deep outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-teal-deep"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Dropdown (2 cols) */}
          <div className="lg:col-span-2">
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Type Dropdown (2 cols) */}
          <div className="lg:col-span-2">
            <select
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
            >
              {TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Flat Dropdown - Admin only (2 cols) */}
          {isAdmin && (
            <div className="lg:col-span-2">
              <select
                value={flatId}
                onChange={(e) => {
                  setFlatId(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
              >
                <option value="">All Flats</option>
                {flats.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.block} - {f.number}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Date range dropdown - Only shown for Admin and Resident (not Guard who is locked to today) */}
          {!isGuard && !hideDateFilter && (
            <div
              ref={dateMenuRef}
              className={`relative ${isAdmin ? 'sm:col-span-2 lg:col-span-2' : 'sm:col-span-2 lg:col-span-4'}`}
            >
              <button
                type="button"
                onClick={() => setIsDateMenuOpen((prev) => !prev)}
                aria-expanded={isDateMenuOpen}
                aria-haspopup="true"
                className={`w-full px-3 py-2 text-xs rounded-xl border bg-white text-teal-deep outline-none flex items-center justify-between gap-2 transition-colors ${
                  isDateMenuOpen || hasDateFilter
                    ? 'border-accent ring-1 ring-accent/20'
                    : 'border-border hover:border-slate-300'
                }`}
                title={hasDateFilter ? dateButtonLabel : 'Filter by Date Range'}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Calendar className={`w-3.5 h-3.5 shrink-0 ${hasDateFilter ? 'text-accent' : 'text-slate-400'}`} />
                  <span className="truncate font-medium">{dateButtonLabel}</span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
                    isDateMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isDateMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-border shadow-dropdown z-30 p-3 space-y-3">
                  {/* Quick Date Presets */}
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 px-1">
                      Quick Select
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {datePresets.map((preset) => {
                        const isSelected = activePreset?.id === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setFrom(preset.from);
                              setTo(preset.to);
                              setPage(1);
                              setIsDateMenuOpen(false);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-xs text-left font-medium transition-colors ${
                              isSelected
                                ? 'bg-accent text-white shadow-subtle'
                                : 'bg-canvas text-teal-deep hover:bg-[#EDEAE2]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Date Range */}
                  <div className="border-t border-border/70 pt-2.5 space-y-2">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Custom Range
                      </span>
                      {hasDateFilter && (
                        <button
                          type="button"
                          onClick={() => {
                            setFrom('');
                            setTo('');
                            setPage(1);
                          }}
                          className="text-[11px] font-medium text-accent hover:underline"
                        >
                          Reset
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="block">
                        <span className="block text-[11px] font-medium text-slate-500 mb-1">
                          From Date
                        </span>
                        <input
                          type="date"
                          value={from}
                          max={to || undefined}
                          onChange={(e) => {
                            const nextFrom = e.target.value;
                            setFrom(nextFrom);
                            if (to && nextFrom && nextFrom > to) {
                              setTo(nextFrom);
                            }
                            setPage(1);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-canvas text-teal-deep outline-none focus:border-accent"
                        />
                      </label>

                      <label className="block">
                        <span className="block text-[11px] font-medium text-slate-500 mb-1">
                          To Date
                        </span>
                        <input
                          type="date"
                          value={to}
                          min={from || undefined}
                          onChange={(e) => {
                            const nextTo = e.target.value;
                            setTo(nextTo);
                            if (from && nextTo && nextTo < from) {
                              setFrom(nextTo);
                            }
                            setPage(1);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-canvas text-teal-deep outline-none focus:border-accent"
                        />
                      </label>
                    </div>

                    <div className="pt-1 flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setIsDateMenuOpen(false)}
                        className="text-xs px-3 py-1 min-h-[28px]"
                      >
                        Done
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Active Filter Chips & Clear */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
            <span className="text-[11px] font-medium text-slate-400">Active filters:</span>

            {debouncedSearch && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-teal-deep border border-slate-200">
                Search: "{debouncedSearch}"
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="hover:text-rose-500"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {status && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-teal-deep border border-slate-200">
                Status: {STATUS_OPTIONS.find((s) => s.value === status)?.label}
                <button
                  type="button"
                  onClick={() => setStatus('')}
                  className="hover:text-rose-500"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {type && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-teal-deep border border-slate-200">
                Type: {TYPE_OPTIONS.find((t) => t.value === type)?.label}
                <button
                  type="button"
                  onClick={() => setType('')}
                  className="hover:text-rose-500"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {selectedFlat && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-teal-deep border border-slate-200">
                Flat: {selectedFlat.block} - {selectedFlat.number}
                <button
                  type="button"
                  onClick={() => setFlatId('')}
                  className="hover:text-rose-500"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {from && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-teal-deep border border-slate-200">
                From: {from}
                <button
                  type="button"
                  onClick={() => setFrom('')}
                  className="hover:text-rose-500"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {to && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-teal-deep border border-slate-200">
                To: {to}
                <button
                  type="button"
                  onClick={() => setTo('')}
                  className="hover:text-rose-500"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            <button
              type="button"
              onClick={handleClearFilters}
              className="text-[11px] text-accent hover:underline font-semibold ml-auto"
            >
              Clear filters
            </button>
          </div>
        )}
      </Card>

      {/* Main Content Area */}
      {error ? (
        <Card className="p-8 text-center border-rose-200 bg-rose-50/30">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-teal-deep">Failed to load visits</h3>
          <p className="text-xs text-rose-700 mt-1 max-w-sm mx-auto">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchVisits}
            className="mt-4 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            Try Again
          </Button>
        </Card>
      ) : loading ? (
        // Loading Skeleton
        <Card className="p-0 overflow-hidden">
          <div className="divide-y divide-border">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="p-4 sm:px-6 flex items-center justify-between animate-pulse">
                <div className="space-y-2">
                  <div className="w-36 h-4 bg-slate-200 rounded" />
                  <div className="w-24 h-3 bg-slate-100 rounded" />
                </div>
                <div className="w-20 h-5 bg-slate-200 rounded-full" />
              </div>
            ))}
          </div>
        </Card>
      ) : items.length === 0 ? (
        // Helpful Empty State
        <Card className="p-12 text-center border-dashed border-2 bg-canvas/60">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-teal-deep">No visits match these filters</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Try adjusting your search query, clearing date constraints, or resetting status filters.
          </p>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClearFilters}
              className="mt-4 text-xs font-semibold"
            >
              Reset Filters
            </Button>
          )}
        </Card>
      ) : (
        <>
          {/* Desktop Table View */}
          <Card className="hidden md:block overflow-hidden shadow-subtle border-border">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-canvas border-b border-border text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3">Visitor</th>
                    <th className="px-4 py-3">Flat</th>
                    <th className="px-4 py-3">Purpose</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Entry & Exit (IST)</th>
                    <th className="px-4 py-3">Duration</th>
                    <th className="px-5 py-3 text-right">Logged By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <span className="font-bold text-teal-deep block">{v.visitor_name}</span>
                        {v.visitor_phone && (
                          <span className="text-[11px] text-slate-400 font-mono">
                            {v.visitor_phone}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-teal-deep whitespace-nowrap">
                        {v.flat?.block} - {v.flat?.number}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>
                            {v.purpose === 'Delivery' && v.company
                              ? `Delivery (${v.company})`
                              : v.purpose || 'General'}
                          </span>
                          {v.auto_approved && (
                            <Badge variant="approved" size="sm">
                              Auto-approved
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-block text-[11px] font-semibold capitalize ${
                            v.type === 'walk_in' ? 'text-accent' : 'text-teal-deep'
                          }`}
                        >
                          {v.type === 'walk_in' ? 'Walk-in' : 'Pass'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {renderStatusBadge(v.status)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap font-mono text-[11px] text-slate-600 space-y-0.5">
                        {v.entry_time ? (
                          <div className="flex items-center gap-1.5 text-emerald-800">
                            <LogIn className="w-3 h-3 text-emerald-600" />
                            <span>{formatIST(v.entry_time)}</span>
                          </div>
                        ) : (
                          <div className="text-slate-400 italic">No entry</div>
                        )}
                        {v.exit_time && (
                          <div className="flex items-center gap-1.5 text-slate-600">
                            <LogOut className="w-3 h-3 text-slate-400" />
                            <span>{formatIST(v.exit_time)}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {formatDuration(v.duration_minutes)}
                      </td>
                      <td className="px-5 py-3.5 text-right text-slate-500 text-[11px] whitespace-nowrap">
                        {v.guard_name}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Card List View */}
          <div className="md:hidden space-y-3">
            {items.map((v) => (
              <Card key={v.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-bold text-sm text-teal-deep block leading-tight">
                      {v.visitor_name}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      {v.visitor_phone || 'No phone'}
                    </span>
                  </div>
                  {renderStatusBadge(v.status)}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-border/60">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Flat Target</span>
                    <span className="font-medium text-teal-deep">
                      {v.flat?.block} - {v.flat?.number}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Type & Purpose</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-slate-700 capitalize">
                        {v.type === 'walk_in' ? 'Walk-in' : 'Pass'} (
                        {v.purpose === 'Delivery' && v.company
                          ? `Delivery · ${v.company}`
                          : v.purpose}
                        )
                      </span>
                      {v.auto_approved && (
                        <Badge variant="approved" size="sm">
                          Auto-approved
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-1 font-mono text-[11px] text-slate-600">
                  <div>
                    <span className="text-[10px] text-slate-400 font-sans block">Entry Time</span>
                    <span>{formatIST(v.entry_time)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-sans block">Duration</span>
                    <span>{formatDuration(v.duration_minutes)}</span>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Pagination Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <span className="text-xs text-slate-500">
              Showing <span className="font-bold text-teal-deep">{(page - 1) * pageSize + 1}</span> to{' '}
              <span className="font-bold text-teal-deep">
                {Math.min(page * pageSize, total)}
              </span>{' '}
              of <span className="font-bold text-teal-deep">{total}</span> visits
            </span>

            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
                  Prev
                </Button>

                <div className="flex items-center gap-1 px-1">
                  {Array.from({ length: Math.min(totalPages, 5) }, (_, idx) => {
                    const pageNum = idx + 1;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setPage(pageNum)}
                        className={`w-7 h-7 rounded-lg text-xs font-semibold transition-colors ${
                          page === pageNum
                            ? 'bg-accent text-white shadow-subtle'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                  {totalPages > 5 && (
                    <span className="text-xs text-slate-400 px-1">... {totalPages}</span>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 text-xs"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default VisitHistory;
