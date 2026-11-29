import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { useComplaints } from '../../context/ComplaintContext';
import { api } from '../../lib/api';
import { formatIST } from '../../components/history/VisitHistory';
import { formatRelativeTime } from '../notices/NoticeListPage';
import {
  MessageSquareWarning,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  RotateCcw,
  AlertCircle,
  Eye,
  Send,
  User,
  Shield,
  FileText,
  Phone,
  Mail,
  Home,
  RefreshCw,
  ArrowRight,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';

const CATEGORIES = [
  { value: '', label: 'All Categories' },
  { value: 'plumbing', label: 'Plumbing' },
  { value: 'electrical', label: 'Electrical' },
  { value: 'lift', label: 'Lift / Elevator' },
  { value: 'security', label: 'Security' },
  { value: 'cleaning', label: 'Cleaning & Waste' },
  { value: 'parking', label: 'Parking' },
  { value: 'noise', label: 'Noise Disturbance' },
  { value: 'other', label: 'Other Issue' },
];

const PRIORITIES = [
  { value: '', label: 'All Priorities' },
  { value: 'low', label: 'Low Priority' },
  { value: 'medium', label: 'Medium Priority' },
  { value: 'high', label: 'High Priority (Urgent)' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

const ALLOWED_ADMIN_TRANSITIONS = {
  open: ['in_progress', 'resolved'],
  in_progress: ['resolved', 'open'],
  resolved: ['closed', 'open'],
  closed: [],
};

export const AdminComplaintsPage = () => {
  const toast = useToast();
  const { lastComplaintEvent, fetchAdminOpenCount } = useComplaints();

  useEffect(() => {
    document.title = 'Complaint Management — SmartSociety';
  }, []);

  // Filter States
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [flats, setFlats] = useState([]);
  const [flatFilter, setFlatFilter] = useState('');

  // Data States
  const [complaints, setComplaints] = useState([]);
  const [counts, setCounts] = useState({ all: 0, open: 0, in_progress: 0, resolved: 0, closed: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Detail Modal States
  const [selectedComplaintId, setSelectedComplaintId] = useState(null);
  const [detailComplaint, setDetailComplaint] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Status Change Form
  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Comment Form
  const [adminComment, setAdminComment] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);

  // Fetch Flats list for filter dropdown
  useEffect(() => {
    const fetchFlats = async () => {
      try {
        const data = await api.get('/api/admin/flats');
        setFlats(data.flats || []);
      } catch (err) {
        console.error('Failed to load flats for filter:', err);
      }
    };
    fetchFlats();
  }, []);

  // Fetch Complaints List
  const fetchComplaints = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.append('status', statusFilter);
      if (categoryFilter) params.append('category', categoryFilter);
      if (priorityFilter) params.append('priority', priorityFilter);
      if (flatFilter) params.append('flat_id', flatFilter);
      if (searchQuery.trim()) params.append('q', searchQuery.trim());
      params.append('pageSize', '50');

      const data = await api.get(`/api/admin/complaints?${params.toString()}`);
      setComplaints(data.items || []);
      if (data.counts) {
        setCounts(data.counts);
      }
    } catch (err) {
      console.error('[AdminComplaints] Fetch error:', err);
      setError(err.message || 'Failed to retrieve complaints.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, priorityFilter, flatFilter, searchQuery]);

  useEffect(() => {
    fetchComplaints();
  }, [fetchComplaints]);

  // Fetch Complaint Detail & Timeline
  const fetchComplaintDetail = useCallback(async (id) => {
    if (!id) return;
    setDetailLoading(true);
    try {
      const data = await api.get(`/api/admin/complaints/${id}`);
      setDetailComplaint(data.complaint);
      setTimeline(data.timeline || []);

      // Pre-select first allowed transition if available
      const allowed = ALLOWED_ADMIN_TRANSITIONS[data.complaint.status] || [];
      setNextStatus(allowed[0] || '');
      setStatusNote('');
    } catch (err) {
      console.error('[AdminComplaints] Detail fetch error:', err);
      toast.error(err.message || 'Failed to load complaint details');
      setSelectedComplaintId(null);
    } finally {
      setDetailLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (selectedComplaintId) {
      fetchComplaintDetail(selectedComplaintId);
    }
  }, [selectedComplaintId, fetchComplaintDetail]);

  // Real-time automatic refresh on socket events
  useEffect(() => {
    if (lastComplaintEvent) {
      fetchComplaints();
      if (selectedComplaintId && lastComplaintEvent.data?.id === selectedComplaintId) {
        fetchComplaintDetail(selectedComplaintId);
      }
    }
  }, [lastComplaintEvent, fetchComplaints, selectedComplaintId, fetchComplaintDetail]);

  // Submit Status Change
  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!nextStatus || !selectedComplaintId) return;

    setStatusUpdating(true);
    try {
      await api.patch(`/api/admin/complaints/${selectedComplaintId}/status`, {
        status: nextStatus,
        message: statusNote.trim() || undefined,
      });

      toast.success(`Complaint status transitioned to '${nextStatus}'.`, 'Status Updated');
      fetchComplaintDetail(selectedComplaintId);
      fetchComplaints();
      fetchAdminOpenCount();
    } catch (err) {
      toast.error(err.message || 'Failed to update status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  // Submit Admin Comment
  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    if (!adminComment.trim() || !selectedComplaintId) return;

    setCommentLoading(true);
    try {
      await api.post(`/api/admin/complaints/${selectedComplaintId}/comments`, {
        message: adminComment.trim(),
      });

      setAdminComment('');
      toast.success('Admin note added to timeline.', 'Note Added');
      fetchComplaintDetail(selectedComplaintId);
    } catch (err) {
      toast.error(err.message || 'Failed to post admin comment.');
    } finally {
      setCommentLoading(false);
    }
  };

  // Badge Helpers
  const renderStatusBadge = (status) => {
    switch (status) {
      case 'open':
        return <Badge variant="pending" size="sm" dot>Open</Badge>;
      case 'in_progress':
        return <Badge variant="teal" size="sm" dot>In Progress</Badge>;
      case 'resolved':
        return <Badge variant="approved" size="sm" dot>Resolved</Badge>;
      case 'closed':
        return <Badge variant="default" size="sm">Closed</Badge>;
      default:
        return <Badge variant="default" size="sm">{status}</Badge>;
    }
  };

  const renderPriorityBadge = (priority) => {
    switch (priority) {
      case 'high':
        return <Badge variant="denied" size="sm">High</Badge>;
      case 'medium':
        return <Badge variant="pending" size="sm">Medium</Badge>;
      default:
        return <Badge variant="teal" size="sm">Low</Badge>;
    }
  };

  const allowedTransitions = detailComplaint
    ? ALLOWED_ADMIN_TRANSITIONS[detailComplaint.status] || []
    : [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/70">
        <div>
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight flex items-center gap-2.5">
            <MessageSquareWarning className="w-6 h-6 text-accent" />
            Society Complaints Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track, assign, and resolve maintenance tickets raised by residents across all blocks.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            fetchComplaints();
            fetchAdminOpenCount();
          }}
          loading={loading}
          className="text-xs self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          Refresh
        </Button>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Open (amber) */}
        <Card
          className={`p-4 cursor-pointer transition-all ${
            statusFilter === 'open' ? 'ring-2 ring-amber-500 bg-amber-50/20' : ''
          }`}
          onClick={() => setStatusFilter(statusFilter === 'open' ? '' : 'open')}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Open</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-amber-600">{counts.open}</div>
            <p className="text-[11px] text-slate-400 mt-0.5">Requires review / action</p>
          </div>
        </Card>

        {/* In Progress (teal) */}
        <Card
          className={`p-4 cursor-pointer transition-all ${
            statusFilter === 'in_progress' ? 'ring-2 ring-teal-600 bg-teal-50/20' : ''
          }`}
          onClick={() => setStatusFilter(statusFilter === 'in_progress' ? '' : 'in_progress')}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">In Progress</span>
            <Clock className="w-4 h-4 text-teal-deep" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-teal-deep">{counts.in_progress}</div>
            <p className="text-[11px] text-slate-400 mt-0.5">Assigned to technician</p>
          </div>
        </Card>

        {/* Resolved (green) */}
        <Card
          className={`p-4 cursor-pointer transition-all ${
            statusFilter === 'resolved' ? 'ring-2 ring-emerald-600 bg-emerald-50/20' : ''
          }`}
          onClick={() => setStatusFilter(statusFilter === 'resolved' ? '' : 'resolved')}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Resolved</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-emerald-600">{counts.resolved}</div>
            <p className="text-[11px] text-slate-400 mt-0.5">Fixed, pending close</p>
          </div>
        </Card>

        {/* Closed (slate) */}
        <Card
          className={`p-4 cursor-pointer transition-all ${
            statusFilter === 'closed' ? 'ring-2 ring-slate-600 bg-slate-50/50' : ''
          }`}
          onClick={() => setStatusFilter(statusFilter === 'closed' ? '' : 'closed')}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Closed</span>
            <FileText className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-700">{counts.closed}</div>
            <p className="text-[11px] text-slate-400 mt-0.5">Archived & completed</p>
          </div>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card className="p-4 shadow-subtle border-border space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          {/* Status Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Category Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
            >
              {CATEGORIES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Priority Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Priority</label>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
            >
              {PRIORITIES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Flat Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Flat</label>
            <select
              value={flatFilter}
              onChange={(e) => setFlatFilter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
            >
              <option value="">All Flats</option>
              {flats.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.block} - {f.number}
                </option>
              ))}
            </select>
          </div>

          {/* Search Query */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Search Keyword</label>
            <div className="relative">
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Title or description..."
                className="text-xs pr-8"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                >
                  ×
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Clear Filters Helper */}
        {(statusFilter || categoryFilter || priorityFilter || flatFilter || searchQuery) && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500">Filtered view active</span>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('');
                setCategoryFilter('');
                setPriorityFilter('');
                setFlatFilter('');
                setSearchQuery('');
              }}
              className="text-accent hover:underline font-semibold text-xs"
            >
              Reset all filters
            </button>
          </div>
        )}
      </Card>

      {/* Complaints List Table (Desktop) / Cards (Mobile) */}
      {error ? (
        <Card className="p-8 text-center border-rose-200 bg-rose-50/30">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-teal-deep">Failed to load complaints</h3>
          <p className="text-xs text-rose-700 mt-1 max-w-sm mx-auto">{error}</p>
          <Button type="button" variant="outline" size="sm" onClick={fetchComplaints} className="mt-4 text-xs">
            Retry Loading
          </Button>
        </Card>
      ) : loading ? (
        <Card className="p-0 overflow-hidden">
          <div className="divide-y divide-border">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-5 flex items-center justify-between animate-pulse">
                <div className="space-y-2">
                  <div className="w-48 h-4 bg-slate-200 rounded" />
                  <div className="w-64 h-3 bg-slate-100 rounded" />
                </div>
                <div className="w-20 h-5 bg-slate-200 rounded-full" />
              </div>
            ))}
          </div>
        </Card>
      ) : complaints.length === 0 ? (
        <Card className="p-12 text-center border-dashed border-2 bg-canvas/60">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-teal-deep">No complaints found</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
            No complaints match the selected filter criteria.
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden shadow-subtle border-border">
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-canvas border-b border-border text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">ID / Title</th>
                  <th className="px-4 py-3">Flat & Resident</th>
                  <th className="px-4 py-3">Category & Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Logged (IST)</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {complaints.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedComplaintId(c.id)}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                  >
                    <td className="px-5 py-4 max-w-xs">
                      <div className="font-bold text-teal-deep text-sm truncate">
                        #{c.id} {c.title}
                      </div>
                      <p className="text-slate-500 text-[11px] line-clamp-1 mt-0.5">
                        {c.description}
                      </p>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="font-semibold text-teal-deep">
                        {c.block}-{c.flat_number}
                      </div>
                      <div className="text-[11px] text-slate-500">{c.resident_name}</div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="teal" size="sm" className="capitalize">
                          {c.category}
                        </Badge>
                        {renderPriorityBadge(c.priority)}
                      </div>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      {renderStatusBadge(c.status)}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                      {formatRelativeTime(c.created_at)}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-right">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedComplaintId(c.id);
                        }}
                        className="text-xs"
                      >
                        <Eye className="w-3.5 h-3.5 mr-1 text-accent" />
                        Manage
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards View */}
          <div className="md:hidden divide-y divide-border">
            {complaints.map((c) => (
              <div
                key={c.id}
                onClick={() => setSelectedComplaintId(c.id)}
                className="p-4 space-y-2 hover:bg-slate-50/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {renderStatusBadge(c.status)}
                    <span className="font-bold text-xs text-teal-deep">
                      {c.block}-{c.flat_number}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatRelativeTime(c.created_at)}
                  </span>
                </div>

                <h4 className="font-bold text-sm text-teal-deep leading-snug">
                  #{c.id} {c.title}
                </h4>

                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {c.description}
                </p>

                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="teal" size="sm" className="capitalize">
                      {c.category}
                    </Badge>
                    {renderPriorityBadge(c.priority)}
                  </div>
                  <span className="font-medium text-accent">Manage &rarr;</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Admin Complaint Detail & Resolution Modal */}
      {selectedComplaintId && (
        <Modal
          isOpen={true}
          onClose={() => {
            setSelectedComplaintId(null);
            setDetailComplaint(null);
          }}
          title={
            detailComplaint ? (
              <div className="flex items-center gap-2">
                <span>Manage Complaint #{detailComplaint.id}</span>
                {renderStatusBadge(detailComplaint.status)}
              </div>
            ) : (
              'Complaint Management'
            )
          }
        >
          {detailLoading && !detailComplaint ? (
            <div className="p-8 text-center text-xs text-slate-400 animate-pulse">
              Loading ticket details and resolution timeline...
            </div>
          ) : detailComplaint ? (
            <div className="space-y-5">
              {/* Resident & Destination Flat Banner */}
              <div className="p-3.5 rounded-xl bg-canvas border border-border space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-2 font-bold text-teal-deep text-sm">
                    <Home className="w-4 h-4 text-accent" />
                    <span>Flat {detailComplaint.block} - {detailComplaint.flat_number}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="teal" size="sm" className="capitalize">
                      {detailComplaint.category}
                    </Badge>
                    {renderPriorityBadge(detailComplaint.priority)}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>Resident: <strong className="text-teal-deep">{detailComplaint.resident_name}</strong></span>
                  </div>
                  {detailComplaint.resident_phone && (
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-mono">{detailComplaint.resident_phone}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Title & Description */}
              <div className="space-y-1.5">
                <h3 className="text-sm font-bold text-teal-deep">{detailComplaint.title}</h3>
                <div className="p-3.5 rounded-xl bg-white border border-border text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                  {detailComplaint.description}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                  <span>Logged: {formatIST(detailComplaint.created_at)}</span>
                  {detailComplaint.resolved_at && (
                    <span className="text-emerald-700 font-semibold">
                      Resolved: {formatIST(detailComplaint.resolved_at)}
                    </span>
                  )}
                </div>
              </div>

              {/* Status Transition Control (Admin Action) */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold text-teal-deep uppercase tracking-wider flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-accent" />
                  Status Transition Workflow
                </h4>

                {allowedTransitions.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    This complaint is closed. No further status transitions allowed.
                  </p>
                ) : (
                  <form onSubmit={handleStatusSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Transition to Next Status
                        </label>
                        <select
                          value={nextStatus}
                          onChange={(e) => setNextStatus(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
                        >
                          {allowedTransitions.map((st) => (
                            <option key={st} value={st}>
                              {st === 'in_progress' ? 'In Progress' : st.charAt(0).toUpperCase() + st.slice(1)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Transition Note / Instructions (Optional)
                        </label>
                        <Input
                          type="text"
                          value={statusNote}
                          onChange={(e) => setStatusNote(e.target.value)}
                          placeholder="e.g. Electrician scheduled for 3 PM"
                          className="text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        loading={statusUpdating}
                        className="text-xs font-bold shadow-subtle"
                      >
                        Confirm Status Transition
                      </Button>
                    </div>
                  </form>
                )}
              </div>

              {/* Timeline Section */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-accent" />
                  Timeline & Notes ({timeline.length})
                </h4>

                {timeline.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-border text-center text-xs text-slate-400">
                    No status changes or comments recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                    {timeline.map((u) => {
                      const isStatusChange = u.kind === 'status_change';
                      return (
                        <div
                          key={u.id}
                          className={`p-3 rounded-xl border text-xs ${
                            isStatusChange
                              ? 'bg-slate-50/80 border-slate-200'
                              : 'bg-white border-border shadow-xs'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="font-semibold text-teal-deep flex items-center gap-1.5">
                              {u.author_role === 'admin' ? (
                                <Shield className="w-3 h-3 text-accent" />
                              ) : (
                                <User className="w-3 h-3 text-slate-400" />
                              )}
                              {u.author_name} ({u.author_role})
                            </span>
                            <span className="text-slate-400">{formatIST(u.created_at)}</span>
                          </div>

                          {isStatusChange && (
                            <div className="flex items-center gap-2 text-xs font-medium text-teal-900 my-1">
                              <span>Status updated:</span>
                              <span className="font-mono bg-slate-200/70 px-1.5 py-0.5 rounded text-[11px]">
                                {u.old_status}
                              </span>
                              <ArrowRight className="w-3 h-3 text-slate-400" />
                              <span className="font-mono bg-accent/15 text-accent px-1.5 py-0.5 rounded text-[11px] font-bold">
                                {u.new_status}
                              </span>
                            </div>
                          )}

                          {u.message && (
                            <p className="text-xs text-slate-600 mt-1 whitespace-pre-line leading-relaxed">
                              {u.message}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Admin Comment Box (Disabled on Closed) */}
              {detailComplaint.status === 'closed' ? (
                <div className="p-3 rounded-xl bg-slate-100 text-center text-xs text-slate-500 font-medium">
                  Complaint is closed. Additional comments disabled.
                </div>
              ) : (
                <form onSubmit={handleCommentSubmit} className="pt-2 border-t border-border flex gap-2">
                  <Input
                    type="text"
                    value={adminComment}
                    onChange={(e) => setAdminComment(e.target.value)}
                    placeholder="Add an internal administrator note or reply to resident..."
                    maxLength={1000}
                    disabled={commentLoading}
                    className="flex-1 text-xs"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={commentLoading}
                    disabled={!adminComment.trim()}
                    className="font-bold text-xs shrink-0"
                  >
                    <Send className="w-3.5 h-3.5 mr-1" />
                    Post Note
                  </Button>
                </form>
              )}
            </div>
          ) : null}
        </Modal>
      )}
    </div>
  );
};

export default AdminComplaintsPage;
