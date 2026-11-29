import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useNotices } from '../../context/NoticeContext';
import { useSocket } from '../../context/SocketContext';
import { api } from '../../lib/api';
import { formatIST } from '../../components/history/VisitHistory';
import {
  Bell,
  Pin,
  Calendar,
  Clock,
  AlertTriangle,
  ChevronRight,
  FileText,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';

export const formatRelativeTime = (dateString) => {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.max(0, Math.floor((now - date) / 1000));
  if (diffInSeconds < 60) return 'Just now';
  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return `${diffInHours}h ago`;
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 30) return `${diffInDays}d ago`;
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
};

export const NoticeListPage = () => {
  const { decrementUnreadCount, fetchUnreadCount } = useNotices();
  const { socket } = useSocket();

  useEffect(() => {
    document.title = 'Society Notice Board — SmartSociety';
  }, []);

  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedNotice, setSelectedNotice] = useState(null);

  const fetchNotices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get('/api/notices?pageSize=50');
      setNotices(data.items || []);
    } catch (err) {
      console.error('[NoticeListPage] Error fetching notices:', err);
      setError(err.message || 'Failed to load notices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotices();
  }, [fetchNotices]);

  // Listen to realtime socket events to keep list fresh
  useEffect(() => {
    if (!socket) return;

    const handleNoticeChange = () => {
      fetchNotices();
    };

    socket.on('notice:new', handleNoticeChange);
    socket.on('notice:updated', handleNoticeChange);
    socket.on('notice:deleted', handleNoticeChange);

    return () => {
      socket.off('notice:new', handleNoticeChange);
      socket.off('notice:updated', handleNoticeChange);
      socket.off('notice:deleted', handleNoticeChange);
    };
  }, [socket, fetchNotices]);

  const handleOpenNotice = async (notice) => {
    setSelectedNotice(notice);

    // If not read yet, mark as read
    if (!notice.is_read) {
      try {
        await api.post(`/api/notices/${notice.id}/read`);
        // Update local state
        setNotices((prev) =>
          prev.map((n) => (n.id === notice.id ? { ...n, is_read: true } : n))
        );
        setSelectedNotice((prev) => (prev ? { ...prev, is_read: true } : prev));
        decrementUnreadCount();
      } catch (err) {
        console.error('[NoticeListPage] Failed to mark read:', err);
      }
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/70">
        <div>
          <h1 className="text-2xl font-bold text-teal-deep tracking-tight flex items-center gap-2.5">
            <Bell className="w-6 h-6 text-accent" />
            Society Notice Board
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Official announcements, maintenance schedules, and safety advisories.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            fetchNotices();
            fetchUnreadCount();
          }}
          loading={loading}
          className="text-xs self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          Refresh
        </Button>
      </div>

      {/* Notices Feed */}
      {error ? (
        <Card className="p-8 text-center border-rose-200 bg-rose-50/30">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-teal-deep">Failed to load notices</h3>
          <p className="text-xs text-rose-700 mt-1 max-w-sm mx-auto">{error}</p>
          <Button type="button" variant="outline" size="sm" onClick={fetchNotices} className="mt-4 text-xs">
            Try Again
          </Button>
        </Card>
      ) : loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-5 animate-pulse">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="w-48 h-4 bg-slate-200 rounded" />
                  <div className="w-full h-3 bg-slate-100 rounded" />
                  <div className="w-3/4 h-3 bg-slate-100 rounded" />
                </div>
                <div className="w-20 h-5 bg-slate-200 rounded-full" />
              </div>
            </Card>
          ))}
        </div>
      ) : notices.length === 0 ? (
        <Card className="p-12 text-center border-dashed border-2 bg-canvas/60">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <FileText className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-teal-deep">No notices posted</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
            Everything is quiet. Check back later for society announcements and updates.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {notices.map((notice) => {
            const isUnread = !notice.is_read;
            const isEmergency = notice.category === 'emergency';

            return (
              <div
                key={notice.id}
                onClick={() => handleOpenNotice(notice)}
                className={`
                  p-4 sm:p-5 rounded-2xl bg-white border cursor-pointer transition-all duration-150
                  hover:shadow-subtle hover:border-accent/40 relative group
                  ${isUnread ? 'border-accent/50 bg-teal-50/20 shadow-sm' : 'border-border'}
                  ${isEmergency ? 'border-rose-300 ring-1 ring-rose-200/50' : ''}
                `}
              >
                {/* Unread indicator dot */}
                {isUnread && (
                  <span className="absolute top-4 right-4 flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent text-white shadow-subtle">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    New
                  </span>
                )}

                <div className="flex flex-col gap-2">
                  {/* Category and Meta header */}
                  <div className="flex flex-wrap items-center gap-2 pr-12">
                    {notice.is_pinned && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-accent bg-accent/10 px-2 py-0.5 rounded-md">
                        <Pin className="w-3 h-3 fill-accent" />
                        Pinned
                      </span>
                    )}
                    {renderCategoryBadge(notice.category)}
                    <span className="text-[11px] text-slate-400 font-medium">
                      {formatRelativeTime(notice.created_at)}
                    </span>
                  </div>

                  {/* Title */}
                  <h3 className={`text-base font-bold text-teal-deep group-hover:text-accent transition-colors ${
                    isUnread ? 'font-extrabold text-teal-900' : ''
                  }`}>
                    {notice.title}
                  </h3>

                  {/* Snippet preview */}
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed whitespace-pre-line">
                    {notice.body}
                  </p>

                  {/* Footer hint */}
                  <div className="flex items-center justify-between pt-2 mt-1 border-t border-slate-100 text-[11px] text-slate-400">
                    <div className="flex items-center gap-3">
                      <span>Posted by {notice.author_name || 'Society Admin'}</span>
                      {notice.expires_at && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Valid until {formatIST(notice.expires_at)}
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center text-accent font-semibold group-hover:translate-x-0.5 transition-transform">
                      Read full notice <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Notice Detail Modal */}
      {Boolean(selectedNotice) && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedNotice(null)}
          title={
            <div className="flex items-center gap-2">
              {selectedNotice.is_pinned && (
                <Pin className="w-4 h-4 text-accent fill-accent shrink-0" />
              )}
              <span className="truncate">{selectedNotice.title}</span>
            </div>
          }
        >
          <div className="space-y-4">
            {/* Meta Tags */}
            <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-border/70 text-xs text-slate-500">
              {renderCategoryBadge(selectedNotice.category)}
              <span>•</span>
              <span>{formatIST(selectedNotice.created_at)}</span>
              <span>•</span>
              <span>Published by {selectedNotice.author_name || 'Society Admin'}</span>
            </div>

            {/* Notice Full Body with line breaks preserved (safe plain-text) */}
            <div className="p-4 rounded-xl bg-canvas border border-border/70 text-xs text-teal-deep leading-relaxed whitespace-pre-line font-sans max-h-96 overflow-y-auto">
              {selectedNotice.body}
            </div>

            {/* Expiry Advisory if present */}
            {selectedNotice.expires_at && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-800 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                <span>Notice expires on {formatIST(selectedNotice.expires_at)}</span>
              </div>
            )}

            <div className="flex items-center justify-end pt-2 border-t border-border/70">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setSelectedNotice(null)}
                className="font-bold text-xs"
              >
                Close Notice
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default NoticeListPage;
