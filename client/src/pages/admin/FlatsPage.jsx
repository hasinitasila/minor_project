import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { api } from '../../lib/api';
import {
  Building2,
  Plus,
  Search,
  Pencil,
  Trash2,
  Users,
  RefreshCw,
  AlertTriangle,
  Inbox,
  AlertCircle,
} from 'lucide-react';

export const FlatsPage = () => {
  const toast = useToast();

  const [flats, setFlats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Modal States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Form Fields
  const [block, setBlock] = useState('');
  const [number, setNumber] = useState('');
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    document.title = 'Flats Management — SocietyHub';
  }, []);

  const fetchFlats = useCallback(async (query = '') => {
    setLoading(true);
    setError(null);
    try {
      const endpoint = query ? `/api/admin/flats?search=${encodeURIComponent(query)}` : '/api/admin/flats';
      const data = await api.get(endpoint);
      setFlats(data.flats || []);
    } catch (err) {
      setError(err.message || 'Failed to load flats.');
      toast.error(err.message || 'Error fetching flats');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      fetchFlats(searchTerm);
    }, 250);
    return () => clearTimeout(debounceTimer);
  }, [searchTerm, fetchFlats]);

  const handleOpenAdd = () => {
    setBlock('');
    setNumber('');
    setFormError('');
    setIsAddOpen(true);
  };

  const handleOpenEdit = (flat) => {
    setEditTarget(flat);
    setBlock(flat.block);
    setNumber(flat.number);
    setFormError('');
  };

  const handleCreateFlat = async (e) => {
    e.preventDefault();
    if (!block.trim() || !number.trim()) {
      setFormError('Please provide both block and flat number.');
      return;
    }

    setFormLoading(true);
    setFormError('');
    try {
      const res = await api.post('/api/admin/flats', { block, number });
      toast.success(res.message || 'Flat added successfully');
      setIsAddOpen(false);
      fetchFlats(searchTerm);
    } catch (err) {
      setFormError(err.message || 'Failed to create flat.');
      toast.error(err.message || 'Failed to create flat');
    } finally {
      setFormLoading(false);
    }
  };

  const handleUpdateFlat = async (e) => {
    e.preventDefault();
    if (!block.trim() || !number.trim()) {
      setFormError('Please provide both block and flat number.');
      return;
    }

    setFormLoading(true);
    setFormError('');
    try {
      const res = await api.put(`/api/admin/flats/${editTarget.id}`, { block, number });
      toast.success(res.message || 'Flat updated successfully');
      setEditTarget(null);
      fetchFlats(searchTerm);
    } catch (err) {
      setFormError(err.message || 'Failed to update flat.');
      toast.error(err.message || 'Failed to update flat');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteFlat = async () => {
    if (!deleteTarget) return;

    setFormLoading(true);
    try {
      const res = await api.delete(`/api/admin/flats/${deleteTarget.id}`);
      toast.success(res.message || 'Flat deleted successfully');
      setDeleteTarget(null);
      fetchFlats(searchTerm);
    } catch (err) {
      toast.error(err.message || 'Cannot delete flat');
    } finally {
      setFormLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Building2 className="w-5 h-5 text-accent" />
            <h1 className="text-2xl font-bold text-teal-deep tracking-tight">Flats Management</h1>
          </div>
          {/* <p className="text-xs text-slate-500">
            Configure apartment blocks, tower numbers, and monitor resident occupancy.
          </p> */}
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            onClick={() => fetchFlats(searchTerm)}
            disabled={loading}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={handleOpenAdd}
          >
            Add Flat
          </Button>
        </div>
      </div>

      {/* Search Input Bar */}
      <div className="w-full sm:max-w-md">
        <Input
          placeholder="Search by block, flat number..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          leftIcon={<Search className="w-4 h-4" />}
        />
      </div>

      {/* Main Content Area: Loading, Error, Empty, or Table */}
      {loading && flats.length === 0 ? (
        <Card className="p-12 text-center flex flex-col items-center justify-center">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-xs font-medium text-slate-600">Loading flats directory...</p>
        </Card>
      ) : error ? (
        <Card className="border-rose-200 bg-rose-50/40 p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-rose-900">Failed to load flats</h4>
              <p className="text-xs text-rose-700 mt-1">{error}</p>
              <div className="mt-3">
                <Button variant="danger" size="sm" onClick={() => fetchFlats(searchTerm)}>
                  Retry
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ) : flats.length === 0 ? (
        <Card className="p-12 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-border text-slate-400 flex items-center justify-center mb-3">
            <Inbox className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-teal-deep">No Flats Found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-5">
            {searchTerm
              ? `No flats matched your search term "${searchTerm}". Try searching another block or number.`
              : 'There are no flats added to the society yet. Start by adding your first unit.'}
          </p>
          {searchTerm ? (
            <Button variant="outline" size="sm" onClick={() => setSearchTerm('')}>
              Clear Search
            </Button>
          ) : (
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={handleOpenAdd}>
              Add First Flat
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Desktop Table View (Hidden on mobile) */}
          <div className="hidden md:block bg-white rounded-xl border border-border shadow-card overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-border text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-5">Block</th>
                  <th className="py-3 px-5">Flat Number</th>
                  <th className="py-3 px-5">Occupancy</th>
                  <th className="py-3 px-5">Date Created</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {flats.map((flat) => (
                  <tr key={flat.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-5 font-semibold text-teal-deep">
                      {flat.block}
                    </td>
                    <td className="py-3.5 px-5 font-mono text-sm font-semibold text-teal-deep">
                      {flat.number}
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-medium text-slate-700">
                          {flat.resident_count}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {flat.resident_count === 1 ? 'resident' : 'residents'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-slate-400 text-[11px]">
                      {new Date(flat.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0"
                          title="Edit flat"
                          onClick={() => handleOpenEdit(flat)}
                        >
                          <Pencil className="w-3.5 h-3.5 text-slate-600" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 hover:text-status-denied hover:bg-rose-50"
                          title="Delete flat"
                          onClick={() => setDeleteTarget(flat)}
                        >
                          <Trash2 className="w-3.5 h-3.5 text-slate-400 hover:text-status-denied" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Stack View (Shown on screens < 768px) */}
          <div className="md:hidden space-y-3">
            {flats.map((flat) => (
              <Card key={flat.id} className="p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">{flat.block}</span>
                    <h3 className="text-base font-bold text-teal-deep font-mono leading-tight">{flat.number}</h3>
                  </div>
                  <Badge variant={flat.resident_count > 0 ? 'approved' : 'default'} size="sm">
                    {flat.resident_count} {flat.resident_count === 1 ? 'Resident' : 'Residents'}
                  </Badge>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border/60">
                  <span className="text-[11px] text-slate-400">
                    Added {new Date(flat.created_at).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEdit(flat)}
                      leftIcon={<Pencil className="w-3.5 h-3.5" />}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-status-denied hover:bg-rose-50"
                      onClick={() => setDeleteTarget(flat)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          <p className="text-[11px] text-slate-400">
            Total {flats.length} flats configured in society directory.
          </p>
        </div>
      )}

      {/* Add Flat Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Add New Flat"
        description="Register a new apartment unit in the society."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIsAddOpen(false)} disabled={formLoading}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={formLoading}
              onClick={handleCreateFlat}
            >
              Save Flat
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateFlat} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {formError}
            </div>
          )}
          <Input
            label="Block / Tower Name"
            placeholder="e.g. Block B or Tower 2"
            required
            value={block}
            onChange={(e) => setBlock(e.target.value)}
          />
          <Input
            label="Flat / Unit Number"
            placeholder="e.g. 201 or B-201"
            required
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </form>
      </Modal>

      {/* Edit Flat Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit Flat Details"
        description={`Update details for ${editTarget?.block} - ${editTarget?.number}`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditTarget(null)} disabled={formLoading}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={formLoading}
              onClick={handleUpdateFlat}
            >
              Update Flat
            </Button>
          </>
        }
      >
        <form onSubmit={handleUpdateFlat} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {formError}
            </div>
          )}
          <Input
            label="Block / Tower Name"
            placeholder="e.g. Block A"
            required
            value={block}
            onChange={(e) => setBlock(e.target.value)}
          />
          <Input
            label="Flat / Unit Number"
            placeholder="e.g. 101"
            required
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Flat"
        description="Are you sure you want to remove this flat?"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)} disabled={formLoading}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              isLoading={formLoading}
              onClick={handleDeleteFlat}
            >
              Confirm Delete
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Flat: {deleteTarget?.block} - {deleteTarget?.number}</span>
              <p className="mt-0.5">
                Flats with existing registered residents, visitor passes, or logged visit history cannot be deleted.
              </p>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default FlatsPage;
