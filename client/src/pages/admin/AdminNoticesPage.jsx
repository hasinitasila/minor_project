import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import { formatIST } from '../../components/history/VisitHistory';
import {
  Bell,
  Plus,
  Pin,
  Calendar,
  Eye,
  Trash2,
  Edit2,
  AlertTriangle,
  Clock,
  CheckCircle,
  FileText,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

const CATEGORIES = [
  { value: 'general', label: 'General Announcement' },
  { value: 'maintenance', label: 'Maintenance & Repairs' },
  { value: 'event', label: 'Community Event' },
  { value: 'emergency', label: 'Emergency Alert' },
];

export const AdminNoticesPage = () => {
  const toast = useToast();

  useEffect(() => {
    document.title = 'Notice Board Management — SmartSociety';
  }, []);

  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal states
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [formLoading, setFormLoading] = useState(false);

  // Form fields
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('general');
  const [isPinned, setIsPinned] = useState(false);
  const [expiresAt, setExpiresAt] = useState('');
  const [formError, setFormError] = useState('');

  const fetchNotices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get('/api/admin/notices');
      setNotices(data.notices || []);
    } catch (err) {
      console.error('[AdminNoticesPage] Error fetching notices:', err);
      setError(err.message || 'Failed to retrieve notices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotices();
  }, [fetchNotices]);

  // Open Create Modal
  const handleOpenCreate = () => {
    setTitle('');
    setBody('');
    setCategory('general');
    setIsPinned(false);
    setExpiresAt('');
    setFormError('');
    setIsCreateOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (n) => {
    setEditTarget(n);
    setTitle(n.title);
    setBody(n.body);
    setCategory(n.category);
    setIsPinned(Boolean(n.is_pinned));

    if (n.expires_at) {
      // Convert to YYYY-MM-DDTHH:mm local format
      const d = new Date(n.expires_at);
      const pad = (num) => String(num).padStart(2, '0');
      const formatted = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      setExpiresAt(formatted);
    } else {
      setExpiresAt('');
    }

    setFormError('');
  };

  // Submit Notice (Create or Edit)
  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');

    if (title.trim().length < 3 || title.trim().length > 120) {
      setFormError('Title must be between 3 and 120 characters.');
      return;
    }

    if (body.trim().length < 1 || body.trim().length > 2000) {
      setFormError('Body must be between 1 and 2000 characters.');
      return;
    }

    if (expiresAt) {
      const expDate = new Date(expiresAt);
      if (isNaN(expDate.getTime()) || expDate <= new Date()) {
        setFormError('Expiration date must be in the future.');
        return;
      }
    }

    setFormLoading(true);
    try {
      const payload = {
        title: title.trim(),
        body: body.trim(),
        category,
        is_pinned: isPinned,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
      };

      if (editTarget) {
        await api.put(`/api/admin/notices/${editTarget.id}`, payload);
        toast.success('Notice updated successfully', 'Notice Updated');
        setEditTarget(null);
      } else {
        await api.post('/api/admin/notices', payload);
        toast.success('Notice broadcasted to society', 'Notice Published');
        setIsCreateOpen(false);
      }

      fetchNotices();
    } catch (err) {
      setFormError(err.message || 'Operation failed. Please try again.');
    } finally {
      setFormLoading(false);
    }
  };

  // Confirm Delete
  const handleDelete = async () => {
    if (!deleteTarget) return;
    setFormLoading(true);
    try {
      await api.delete(`/api/admin/notices/${deleteTarget.id}`);
      toast.success('Notice removed', 'Notice Deleted');
      setDeleteTarget(null);
      fetchNotices();
    } catch (err) {
      toast.error(err.message || 'Failed to delete notice');
    } finally {
      setFormLoading(false);
    }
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

  const isExpired = (exp) => Boolean(exp && new Date(exp) <= new Date());

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/70">
        <div>
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight flex items-center gap-2.5">
            <Bell className="w-6 h-6 text-accent" />
            Notice Board Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Broadcast emergency alerts, maintenance advisories, and community announcements.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchNotices}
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
            onClick={handleOpenCreate}
            className="text-xs font-bold shadow-subtle"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            New Notice
          </Button>
        </div>
      </div>

      {/* Notices Table */}
      {error ? (
        <Card className="p-8 text-center border-rose-200 bg-rose-50/30">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-teal-deep">Failed to load notices</h3>
          <p className="text-xs text-rose-700 mt-1 max-w-sm mx-auto">{error}</p>
          <Button type="button" variant="outline" size="sm" onClick={fetchNotices} className="mt-4 text-xs">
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
                  <div className="w-72 h-3 bg-slate-100 rounded" />
                </div>
                <div className="w-20 h-5 bg-slate-200 rounded-full" />
              </div>
            ))}
          </div>
        </Card>
      ) : notices.length === 0 ? (
        <Card className="p-12 text-center border-dashed border-2 bg-canvas/60">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-teal-deep">No notices posted yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
            Create your first society notice to inform residents and guards.
          </p>
          <Button type="button" variant="primary" size="sm" onClick={handleOpenCreate} className="mt-4 text-xs font-bold">
            <Plus className="w-3.5 h-3.5 mr-1" />
            Publish Notice
          </Button>
        </Card>
      ) : (
        <Card className="overflow-hidden shadow-subtle border-border">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-canvas border-b border-border text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Notice Title</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Published (IST)</th>
                  <th className="px-4 py-3">Expiration</th>
                  <th className="px-4 py-3">Reads</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {notices.map((n) => {
                  const expired = isExpired(n.expires_at);
                  return (
                    <tr
                      key={n.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        expired ? 'opacity-60 bg-slate-50/40' : ''
                      }`}
                    >
                      <td className="px-5 py-4 max-w-xs sm:max-w-md">
                        <div className="flex items-center gap-2">
                          {n.is_pinned && (
                            <span title="Pinned to top">
                              <Pin className="w-3.5 h-3.5 text-accent shrink-0 fill-accent" />
                            </span>
                          )}
                          <span className="font-bold text-teal-deep text-sm truncate">{n.title}</span>
                        </div>
                        <p className="text-slate-500 text-[11px] mt-0.5 line-clamp-2 whitespace-pre-line">
                          {n.body}
                        </p>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        {renderCategoryBadge(n.category)}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap font-mono text-[11px] text-slate-600">
                        {formatIST(n.created_at)}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap font-mono text-[11px]">
                        {n.expires_at ? (
                          expired ? (
                            <span className="text-rose-600 font-semibold flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" /> Expired
                            </span>
                          ) : (
                            <span className="text-slate-600">{formatIST(n.expires_at)}</span>
                          )
                        ) : (
                          <span className="text-slate-400 italic">No expiry</span>
                        )}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-teal-deep border border-slate-200">
                          <Eye className="w-3 h-3 text-slate-400" />
                          {n.read_count} reads
                        </span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(n)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-teal-deep hover:bg-slate-100 transition-colors"
                            title="Edit notice"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(n)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Delete notice"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create / Edit Notice Modal */}
      {(isCreateOpen || Boolean(editTarget)) && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsCreateOpen(false);
            setEditTarget(null);
          }}
          title={editTarget ? 'Edit Notice' : 'Publish New Notice'}
        >
          <form onSubmit={handleSubmitForm} className="space-y-4">
            {formError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Notice Title <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Water Tank Maintenance Schedule"
                maxLength={120}
                required
              />
              <span className="text-[10px] text-slate-400 block mt-1 text-right">
                {title.length}/120 characters
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Category <span className="text-rose-500">*</span>
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Optional Expiry (IST)
                </label>
                <input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-white text-teal-deep outline-none focus:border-accent"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Notice Message / Body <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write detailed announcements or emergency instructions here... (line breaks preserved)"
                rows={5}
                maxLength={2000}
                required
                className="w-full p-3 text-xs rounded-xl border border-border bg-canvas text-teal-deep outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 resize-y font-sans leading-relaxed"
              />
              <span className="text-[10px] text-slate-400 block mt-1 text-right">
                {body.length}/2000 characters
              </span>
            </div>

            <div className="pt-2 border-t border-border/70 flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-teal-deep">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="w-4 h-4 rounded text-accent focus:ring-accent/20 border-border"
                />
                <span className="flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5 text-accent fill-accent" />
                  Pin this notice to top
                </span>
              </label>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsCreateOpen(false);
                    setEditTarget(null);
                  }}
                  disabled={formLoading}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={formLoading}
                  className="font-bold shadow-subtle"
                >
                  {editTarget ? 'Save Changes' : 'Broadcast Notice'}
                </Button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {Boolean(deleteTarget) && (
        <Modal
          isOpen={true}
          onClose={() => setDeleteTarget(null)}
          title="Delete Notice"
        >
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              Are you sure you want to delete <span className="font-bold text-teal-deep">"{deleteTarget.title}"</span>?
              This will remove the notice from resident and guard dashboards immediately.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/70">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDeleteTarget(null)}
                disabled={formLoading}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={formLoading}
                onClick={handleDelete}
                className="font-bold"
              >
                Delete Notice
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default AdminNoticesPage;
