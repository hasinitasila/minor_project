import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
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
  Plus,
  Filter,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Send,
  User,
  Shield,
  FileText,
  AlertCircle,
  RefreshCw,
  ChevronRight,
  MessageSquare,
  ArrowRight,
} from 'lucide-react';

const CATEGORIES = [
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
  { value: 'low', label: 'Low Priority' },
  { value: 'medium', label: 'Medium Priority' },
  { value: 'high', label: 'High Priority (Urgent)' },
];

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'closed', label: 'Closed' },
];

export const ResidentComplaintsPage = () => {
  const toast = useToast();
  const { lastComplaintEvent } = useComplaints();

  useEffect(() => {
    document.title = 'Complaints & Requests — SmartSociety';
  }, []);

  const [activeTab, setActiveTab] = useState('all');
  const [complaints, setComplaints] = useState([]);
  const [counts, setCounts] = useState({ all: 0, open: 0, in_progress: 0, resolved: 0, closed: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // New Complaint Modal State
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('plumbing');
  const [newPriority, setNewPriority] = useState('medium');
  const [newDescription, setNewDescription] = useState('');
  const [newLoading, setNewLoading] = useState(false);
  const [newError, setNewError] = useState('');

  // Detail Modal State
  const [selectedComplaintId, setSelectedComplaintId] = useState(null);
  const [detailComplaint, setDetailComplaint] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [reopenLoading, setReopenLoading] = useState(false);

  // Fetch Complaints List
  const fetchComplaints = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const statusParam = activeTab === 'all' ? '' : `&status=${activeTab}`;
      const data = await api.get(`/api/complaints?pageSize=50${statusParam}`);
      setComplaints(data.items || []);
      if (data.counts) {
        setCounts(data.counts);
      }
    } catch (err) {
      console.error('[ResidentComplaints] Fetch error:', err);
      setError(err.message || 'Failed to retrieve complaints.');
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchComplaints();
  }, [fetchComplaints]);

  // Fetch Complaint Detail & Timeline
  const fetchComplaintDetail = useCallback(async (id) => {
    if (!id) return;
    setDetailLoading(true);
    try {
      const data = await api.get(`/api/complaints/${id}`);
      setDetailComplaint(data.complaint);
      setTimeline(data.timeline || []);
    } catch (err) {
      console.error('[ResidentComplaints] Detail fetch error:', err);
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

  // Handle Create Complaint
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setNewError('');

    if (newTitle.trim().length < 3 || newTitle.trim().length > 120) {
      setNewError('Title must be between 3 and 120 characters.');
      return;
    }

    if (newDescription.trim().length < 10 || newDescription.trim().length > 2000) {
      setNewError('Description must be between 10 and 2000 characters.');
      return;
    }

    setNewLoading(true);
    try {
      await api.post('/api/complaints', {
        title: newTitle.trim(),
        description: newDescription.trim(),
        category: newCategory,
        priority: newPriority,
      });

      toast.success('Your complaint has been submitted to society management.', 'Complaint Raised');
      setIsNewOpen(false);
      setNewTitle('');
      setNewDescription('');
      setNewCategory('plumbing');
      setNewPriority('medium');
      fetchComplaints();
    } catch (err) {
      setNewError(err.message || 'Failed to submit complaint.');
    } finally {
      setNewLoading(false);
    }
  };

  // Handle Add Comment
  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    if (!newComment.trim() || !selectedComplaintId) return;

    setCommentLoading(true);
    try {
      await api.post(`/api/complaints/${selectedComplaintId}/comments`, {
        message: newComment.trim(),
      });
      setNewComment('');
      fetchComplaintDetail(selectedComplaintId);
      toast.success('Your note was added to the timeline.', 'Comment Added');
    } catch (err) {
      toast.error(err.message || 'Failed to post comment.');
    } finally {
      setCommentLoading(false);
    }
  };

  // Handle Reopen (only when status is resolved)
  const handleReopen = async () => {
    if (!selectedComplaintId) return;
    setReopenLoading(true);
    try {
      await api.post(`/api/complaints/${selectedComplaintId}/reopen`, {
        message: 'Reopened by resident: Issue still persists.',
      });
      toast.info('Complaint has been reopened for administrator review.', 'Complaint Reopened');
      fetchComplaintDetail(selectedComplaintId);
      fetchComplaints();
    } catch (err) {
      toast.error(err.message || 'Failed to reopen complaint.');
    } finally {
      setReopenLoading(false);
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
        return <Badge variant="denied" size="sm">High Priority</Badge>;
      case 'medium':
        return <Badge variant="pending" size="sm">Medium</Badge>;
      default:
        return <Badge variant="teal" size="sm">Low</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/70">
        <div>
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight flex items-center gap-2.5">
            <MessageSquareWarning className="w-6 h-6 text-accent" />
            Complaints & Maintenance Requests
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Raise maintenance issues, track real-time resolution status, and chat with admins.
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchComplaints}
            loading={loading}
            className="text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Refresh
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setNewTitle('');
              setNewDescription('');
              setNewCategory('plumbing');
              setNewPriority('medium');
              setNewError('');
              setIsNewOpen(true);
            }}
            className="text-xs font-bold shadow-subtle"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Raise Complaint
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-border pb-1 overflow-x-auto">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = counts[tab.key] || 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`
                flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors
                ${isActive
                  ? 'bg-teal-900 text-white shadow-subtle'
                  : 'text-slate-600 hover:text-teal-deep hover:bg-slate-100'
                }
              `}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Complaints List Feed */}
      {error ? (
        <Card className="p-8 text-center border-rose-200 bg-rose-50/30">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-teal-deep">Failed to load complaints</h3>
          <p className="text-xs text-rose-700 mt-1 max-w-sm mx-auto">{error}</p>
          <Button type="button" variant="outline" size="sm" onClick={fetchComplaints} className="mt-4 text-xs">
            Try Again
          </Button>
        </Card>
      ) : loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-5 animate-pulse">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="w-56 h-4 bg-slate-200 rounded" />
                  <div className="w-full h-3 bg-slate-100 rounded" />
                </div>
                <div className="w-20 h-5 bg-slate-200 rounded-full" />
              </div>
            </Card>
          ))}
        </div>
      ) : complaints.length === 0 ? (
        <Card className="p-12 text-center border-dashed border-2 bg-canvas/60">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-teal-deep">No complaints in this view</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
            {activeTab === 'all'
              ? 'You have not raised any maintenance requests or complaints yet.'
              : `No complaints currently marked as ${activeTab.replace('_', ' ')}.`}
          </p>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setIsNewOpen(true)}
            className="mt-4 text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Raise Your First Complaint
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {complaints.map((c) => (
            <div
              key={c.id}
              onClick={() => setSelectedComplaintId(c.id)}
              className="p-4 sm:p-5 rounded-2xl bg-white border border-border cursor-pointer transition-all duration-150 hover:shadow-subtle hover:border-accent/40 group relative"
            >
              <div className="flex flex-col gap-2">
                {/* Meta and Status Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {renderStatusBadge(c.status)}
                    <Badge variant="teal" size="sm" className="capitalize">
                      {c.category}
                    </Badge>
                    {renderPriorityBadge(c.priority)}
                  </div>
                  <span className="text-[11px] text-slate-400 font-medium">
                    {formatRelativeTime(c.created_at)}
                  </span>
                </div>

                {/* Title */}
                <h3 className="text-base font-bold text-teal-deep group-hover:text-accent transition-colors">
                  {c.title}
                </h3>

                {/* Description snippet */}
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed whitespace-pre-line">
                  {c.description}
                </p>

                {/* Card Footer */}
                <div className="flex items-center justify-between pt-2 mt-1 border-t border-slate-100 text-[11px] text-slate-400">
                  <span>Complaint #{c.id} • Flat {c.block}-{c.flat_number}</span>
                  <span className="inline-flex items-center text-accent font-semibold group-hover:translate-x-0.5 transition-transform">
                    View updates & timeline <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* New Complaint Modal */}
      {isNewOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsNewOpen(false)}
          title="Raise Maintenance Request / Complaint"
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {newError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{newError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Issue Summary / Title <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Master bathroom tap dripping constantly"
                maxLength={120}
                required
              />
              <span className="text-[10px] text-slate-400 block mt-1 text-right">
                {newTitle.length}/120 characters (min 3)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Category <span className="text-rose-500">*</span>
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Urgency / Priority <span className="text-rose-500">*</span>
                </label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Detailed Description <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Explain the problem in detail so the facility team can assign the right technician..."
                rows={4}
                maxLength={2000}
                required
                className="w-full p-3 text-xs rounded-xl border border-border bg-canvas text-teal-deep outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 resize-y font-sans leading-relaxed"
              />
              <span className="text-[10px] text-slate-400 block mt-1 text-right">
                {newDescription.length}/2000 characters (min 10)
              </span>
            </div>

            <div className="pt-2 border-t border-border flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsNewOpen(false)}
                disabled={newLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={newLoading}
                className="font-bold shadow-subtle"
              >
                Submit Request
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Complaint Detail & Timeline Modal */}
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
                <span>Complaint #{detailComplaint.id}</span>
                {renderStatusBadge(detailComplaint.status)}
              </div>
            ) : (
              'Complaint Details'
            )
          }
        >
          {detailLoading && !detailComplaint ? (
            <div className="p-8 text-center text-xs text-slate-400 animate-pulse">
              Loading timeline and complaint details...
            </div>
          ) : detailComplaint ? (
            <div className="space-y-5">
              {/* Complaint Header Info */}
              <div className="space-y-2 pb-3 border-b border-border/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-teal-deep">{detailComplaint.title}</h2>
                  <div className="flex items-center gap-2">
                    <Badge variant="teal" size="sm" className="capitalize">
                      {detailComplaint.category}
                    </Badge>
                    {renderPriorityBadge(detailComplaint.priority)}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-canvas border border-border text-xs text-teal-deep whitespace-pre-line leading-relaxed">
                  {detailComplaint.description}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                  <span>Logged on {formatIST(detailComplaint.created_at)}</span>
                  {detailComplaint.resolved_at && (
                    <span className="text-emerald-700 font-medium">
                      Resolved on {formatIST(detailComplaint.resolved_at)}
                    </span>
                  )}
                </div>
              </div>

              {/* Reopen Action (Shown strictly when status is resolved) */}
              {detailComplaint.status === 'resolved' && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Was this issue not solved satisfactorily? You can reopen it.</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={reopenLoading}
                    onClick={handleReopen}
                    className="bg-white border-amber-300 text-amber-900 hover:bg-amber-100 text-xs font-bold shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1" />
                    Reopen Complaint
                  </Button>
                </div>
              )}

              {/* Timeline Section */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-accent" />
                  Resolution Timeline & Notes ({timeline.length})
                </h4>

                {timeline.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-border text-center text-xs text-slate-400">
                    No status changes or comments recorded yet. Management has been notified.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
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

              {/* Add Comment Box (Disabled on Closed) */}
              {detailComplaint.status === 'closed' ? (
                <div className="p-3 rounded-xl bg-slate-100 text-center text-xs text-slate-500 font-medium">
                  This complaint has been closed. Comments are disabled.
                </div>
              ) : (
                <form onSubmit={handleCommentSubmit} className="pt-2 border-t border-border flex gap-2">
                  <Input
                    type="text"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Add a comment or follow-up note..."
                    maxLength={1000}
                    disabled={commentLoading}
                    className="flex-1 text-xs"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={commentLoading}
                    disabled={!newComment.trim()}
                    className="font-bold text-xs shrink-0"
                  >
                    <Send className="w-3.5 h-3.5 mr-1" />
                    Send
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

export default ResidentComplaintsPage;
