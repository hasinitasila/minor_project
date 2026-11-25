import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import {
  Users,
  Shield,
  Plus,
  Search,
  Pencil,
  KeyRound,
  RefreshCw,
  Inbox,
  AlertCircle,
  Home,
  Check,
  X,
  Phone,
  Mail,
  Lock,
  UserCheck,
  UserX,
} from 'lucide-react';

export const PeoplePage = () => {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('resident'); // 'resident' | 'guard'
  const [users, setUsers] = useState([]);
  const [flats, setFlats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('resident');

  useEffect(() => {
    document.title = 'People & Residents — SmartSociety';
  }, []);
  const [flatId, setFlatId] = useState('');
  const [password, setPassword] = useState('');
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  // Fetch users
  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (activeTab) params.append('role', activeTab);
      if (searchTerm.trim()) params.append('search', searchTerm.trim());

      const data = await api.get(`/api/admin/users?${params.toString()}`);
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message || 'Failed to load people directory.');
      toast.error(err.message || 'Error fetching users');
    } finally {
      setLoading(false);
    }
  }, [activeTab, searchTerm, toast]);

  // Fetch flats for dropdown
  const fetchFlats = useCallback(async () => {
    try {
      const data = await api.get('/api/admin/flats');
      setFlats(data.flats || []);
    } catch (err) {
      console.error('Error fetching flats for dropdown:', err);
    }
  }, []);

  useEffect(() => {
    fetchFlats();
  }, [fetchFlats]);

  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      fetchUsers();
    }, 250);
    return () => clearTimeout(debounceTimer);
  }, [fetchUsers]);

  // Open Add Modal
  const handleOpenAdd = () => {
    setName('');
    setEmail('');
    setPhone('');
    setRole(activeTab);
    setFlatId(flats.length > 0 ? flats[0].id : '');
    setPassword('');
    setFormError('');
    setIsAddOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (u) => {
    setEditTarget(u);
    setName(u.name);
    setEmail(u.email);
    setPhone(u.phone || '');
    setRole(u.role);
    setFlatId(u.flat_id || (flats.length > 0 ? flats[0].id : ''));
    setFormError('');
  };

  // Open Reset Password Modal
  const handleOpenReset = (u) => {
    setResetTarget(u);
    setPassword('');
    setFormError('');
  };

  // Create User
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setFormError('Name and email are required.');
      return;
    }
    if (role === 'resident' && !flatId) {
      setFormError('Please select a flat for this resident.');
      return;
    }
    if (!password || password.length < 8) {
      setFormError('Temporary password must be at least 8 characters long.');
      return;
    }

    setFormLoading(true);
    setFormError('');
    try {
      const payload = {
        name,
        email,
        phone,
        role,
        password,
        flat_id: role === 'resident' ? flatId : null,
      };
      const res = await api.post('/api/admin/users', payload);
      toast.success(res.message || 'Account created successfully');
      setIsAddOpen(false);
      fetchUsers();
    } catch (err) {
      setFormError(err.message || 'Failed to create user');
      toast.error(err.message || 'Creation failed');
    } finally {
      setFormLoading(false);
    }
  };

  // Update User
  const handleUpdateUser = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setFormError('Name and email are required.');
      return;
    }

    setFormLoading(true);
    setFormError('');
    try {
      const payload = {
        name,
        email,
        phone,
        flat_id: editTarget.role === 'resident' ? flatId : null,
      };
      const res = await api.put(`/api/admin/users/${editTarget.id}`, payload);
      toast.success(res.message || 'User details updated');
      setEditTarget(null);
      fetchUsers();
    } catch (err) {
      setFormError(err.message || 'Failed to update user');
      toast.error(err.message || 'Update failed');
    } finally {
      setFormLoading(false);
    }
  };

  // Toggle Status
  const handleToggleStatus = async (targetUser) => {
    const nextStatus = !targetUser.is_active;
    try {
      const res = await api.patch(`/api/admin/users/${targetUser.id}/status`, {
        is_active: nextStatus,
      });
      toast.success(res.message || `Account ${nextStatus ? 'activated' : 'deactivated'}`);
      fetchUsers();
    } catch (err) {
      toast.error(err.message || 'Cannot change account status');
    }
  };

  // Reset Password
  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!password || password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }

    setFormLoading(true);
    setFormError('');
    try {
      const res = await api.post(`/api/admin/users/${resetTarget.id}/reset-password`, {
        password,
      });
      toast.success(res.message || 'Password reset successfully');
      setResetTarget(null);
    } catch (err) {
      setFormError(err.message || 'Failed to reset password');
      toast.error(err.message || 'Reset failed');
    } finally {
      setFormLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Users className="w-5 h-5 text-accent" />
            <h1 className="text-2xl font-bold text-teal-deep tracking-tight">People Directory</h1>
          </div>
          <p className="text-xs text-slate-500">
            Manage society residents, security guards, account activations, and credentials.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            onClick={fetchUsers}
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
            Add {activeTab === 'resident' ? 'Resident' : 'Guard'}
          </Button>
        </div>
      </div>

      {/* Tabs & Search Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Role Filter Tabs */}
        <div className="flex items-center p-1 bg-white border border-border rounded-xl shadow-subtle w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('resident')}
            className={`
              flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all
              ${activeTab === 'resident'
                ? 'bg-teal-deep text-white shadow-sm'
                : 'text-slate-600 hover:text-teal-deep'
              }
            `}
          >
            <Home className="w-3.5 h-3.5" />
            <span>Residents</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('guard')}
            className={`
              flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all
              ${activeTab === 'guard'
                ? 'bg-teal-deep text-white shadow-sm'
                : 'text-slate-600 hover:text-teal-deep'
              }
            `}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Security Guards</span>
          </button>
        </div>

        {/* Search Bar */}
        <div className="w-full sm:max-w-xs">
          <Input
            placeholder={`Search ${activeTab === 'resident' ? 'residents, flat...' : 'guards...'}`}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {/* Main Content Area */}
      {loading && users.length === 0 ? (
        <Card className="p-12 text-center flex flex-col items-center justify-center">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-xs font-medium text-slate-600">Loading {activeTab}s...</p>
        </Card>
      ) : error ? (
        <Card className="border-rose-200 bg-rose-50/40 p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-rose-900">Error loading directory</h4>
              <p className="text-xs text-rose-700 mt-1">{error}</p>
              <div className="mt-3">
                <Button variant="danger" size="sm" onClick={fetchUsers}>
                  Retry
                </Button>
              </div>
            </div>
          </div>
        </Card>
      ) : users.length === 0 ? (
        <Card className="p-12 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-border text-slate-400 flex items-center justify-center mb-3">
            <Inbox className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-teal-deep">
            No {activeTab === 'resident' ? 'Residents' : 'Guards'} Found
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-5">
            {searchTerm
              ? `No ${activeTab} records matched "${searchTerm}".`
              : `No ${activeTab} accounts exist in the society database yet.`}
          </p>
          {searchTerm ? (
            <Button variant="outline" size="sm" onClick={() => setSearchTerm('')}>
              Clear Search
            </Button>
          ) : (
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={handleOpenAdd}>
              Add First {activeTab === 'resident' ? 'Resident' : 'Guard'}
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Desktop Table View */}
          <div className="hidden md:block bg-white rounded-xl border border-border shadow-card overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-border text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-5">Name & Email</th>
                  <th className="py-3 px-5">Contact</th>
                  {activeTab === 'resident' && <th className="py-3 px-5">Assigned Flat</th>}
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5">Registered</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  const isAdminUser = u.role === 'admin';
                  const disableToggle = isSelf || isAdminUser;

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-border flex items-center justify-center text-xs font-bold text-teal-deep shrink-0">
                            {u.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-semibold text-teal-deep block">{u.name}</span>
                            <span className="text-[11px] text-slate-400 font-mono">{u.email}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-5 text-slate-600 font-mono text-[11px]">
                        {u.phone || '—'}
                      </td>

                      {activeTab === 'resident' && (
                        <td className="py-3.5 px-5">
                          {u.block && u.flat_number ? (
                            <Badge variant="teal" size="sm">
                              {u.block} - {u.flat_number}
                            </Badge>
                          ) : (
                            <span className="text-slate-400 text-[11px] italic">Unassigned</span>
                          )}
                        </td>
                      )}

                      <td className="py-3.5 px-5">
                        <Badge variant={u.is_active ? 'approved' : 'denied'} dot size="sm">
                          {u.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>

                      <td className="py-3.5 px-5 text-slate-400 text-[11px]">
                        {new Date(u.created_at).toLocaleDateString()}
                      </td>

                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Status Toggle Button */}
                          <Button
                            variant="outline"
                            size="sm"
                            className={`h-7 px-2 text-[11px] ${
                              u.is_active
                                ? 'hover:border-rose-300 hover:text-status-denied'
                                : 'hover:border-emerald-300 hover:text-emerald-700'
                            }`}
                            disabled={disableToggle}
                            title={
                              disableToggle
                                ? 'Admin accounts cannot be deactivated'
                                : u.is_active
                                ? 'Deactivate account'
                                : 'Activate account'
                            }
                            onClick={() => handleToggleStatus(u)}
                          >
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </Button>

                          {/* Edit Details */}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            title="Edit user details"
                            onClick={() => handleOpenEdit(u)}
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-600" />
                          </Button>

                          {/* Reset Password */}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            title="Reset password"
                            onClick={() => handleOpenReset(u)}
                          >
                            <KeyRound className="w-3.5 h-3.5 text-slate-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Stack View */}
          <div className="md:hidden space-y-3">
            {users.map((u) => {
              const isSelf = u.id === currentUser?.id;
              const isAdminUser = u.role === 'admin';
              const disableToggle = isSelf || isAdminUser;

              return (
                <Card key={u.id} className="p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-slate-100 border border-border flex items-center justify-center text-xs font-bold text-teal-deep shrink-0">
                        {u.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-teal-deep leading-tight">{u.name}</h4>
                        <span className="text-[11px] text-slate-500 font-mono">{u.email}</span>
                      </div>
                    </div>
                    <Badge variant={u.is_active ? 'approved' : 'denied'} dot size="sm">
                      {u.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1 border-t border-border/60">
                    {u.phone && (
                      <span className="flex items-center gap-1 font-mono text-[11px]">
                        <Phone className="w-3 h-3 text-slate-400" />
                        {u.phone}
                      </span>
                    )}
                    {activeTab === 'resident' && u.block && u.flat_number && (
                      <span className="flex items-center gap-1 text-[11px]">
                        <Home className="w-3 h-3 text-accent" />
                        {u.block} - {u.flat_number}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border/60">
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-[11px] py-1"
                      disabled={disableToggle}
                      onClick={() => handleToggleStatus(u)}
                    >
                      {u.is_active ? 'Deactivate' : 'Activate'}
                    </Button>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEdit(u)}
                        leftIcon={<Pencil className="w-3.5 h-3.5" />}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenReset(u)}
                        leftIcon={<KeyRound className="w-3.5 h-3.5" />}
                      >
                        Pass
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400">
            Showing {users.length} registered {activeTab}s.
          </p>
        </div>
      )}

      {/* Add Person Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title={`Add New ${role === 'resident' ? 'Resident' : 'Security Guard'}`}
        description="Register an account and assign society access credentials."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIsAddOpen(false)} disabled={formLoading}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={formLoading}
              onClick={handleCreateUser}
            >
              Create Account
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {formError}
            </div>
          )}

          {/* Role Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-teal-deep tracking-wide">Account Role</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole('resident')}
                className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                  role === 'resident'
                    ? 'border-teal-deep bg-teal-deep text-white shadow-subtle'
                    : 'border-border bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Home className="w-3.5 h-3.5" />
                <span>Resident</span>
              </button>

              <button
                type="button"
                onClick={() => setRole('guard')}
                className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                  role === 'guard'
                    ? 'border-teal-deep bg-teal-deep text-white shadow-subtle'
                    : 'border-border bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Security Guard</span>
              </button>
            </div>
          </div>

          <Input
            label="Full Name"
            placeholder="e.g. Rahul Verma"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <Input
            label="Email Address (Login ID)"
            type="email"
            placeholder="e.g. rahul.verma@example.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <Input
            label="Phone Number"
            type="tel"
            placeholder="+91 98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />

          {/* Flat dropdown appears ONLY for residents */}
          {role === 'resident' && (
            <div className="w-full flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-teal-deep tracking-wide flex items-center gap-1">
                Assigned Flat <span className="text-status-denied">*</span>
              </label>
              <select
                required
                value={flatId}
                onChange={(e) => setFlatId(e.target.value)}
                className="w-full bg-white text-teal-deep text-sm rounded-xl border border-border py-2.5 px-3.5 outline-none focus:border-teal-deep focus:ring-1 focus:ring-teal-deep"
              >
                <option value="">Select an apartment unit...</option>
                {flats.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.block} - {f.number} ({f.resident_count} current occupants)
                  </option>
                ))}
              </select>
            </div>
          )}

          <Input
            label="Temporary Password"
            type="password"
            placeholder="Min 8 characters"
            required
            helperText="The user will use this password to sign in initially."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </form>
      </Modal>

      {/* Edit Person Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit ${editTarget?.role === 'resident' ? 'Resident' : 'Guard'} Details`}
        description={`Update account profile for ${editTarget?.name}`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditTarget(null)} disabled={formLoading}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={formLoading}
              onClick={handleUpdateUser}
            >
              Save Changes
            </Button>
          </>
        }
      >
        <form onSubmit={handleUpdateUser} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {formError}
            </div>
          )}

          <Input
            label="Full Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <Input
            label="Email Address"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <Input
            label="Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />

          {editTarget?.role === 'resident' && (
            <div className="w-full flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-teal-deep tracking-wide">
                Assigned Flat
              </label>
              <select
                value={flatId}
                onChange={(e) => setFlatId(e.target.value)}
                className="w-full bg-white text-teal-deep text-sm rounded-xl border border-border py-2.5 px-3.5 outline-none focus:border-teal-deep focus:ring-1 focus:ring-teal-deep"
              >
                <option value="">Select an apartment unit...</option>
                {flats.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.block} - {f.number}
                  </option>
                ))}
              </select>
            </div>
          )}
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset Account Password"
        description={`Set a new temporary password for ${resetTarget?.name} (${resetTarget?.email})`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setResetTarget(null)} disabled={formLoading}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={formLoading}
              onClick={handleResetPassword}
            >
              Reset Password
            </Button>
          </>
        }
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {formError}
            </div>
          )}

          <Input
            label="New Temporary Password"
            type="password"
            placeholder="At least 8 characters"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            helperText="The user must enter this new password on their next login attempt."
          />
        </form>
      </Modal>
    </div>
  );
};

export default PeoplePage;
