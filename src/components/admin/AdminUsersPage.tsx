import React, { useEffect, useState } from 'react';
import { Plus, Shield } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { EventRecord } from '../../types.ts';

interface AdminUserRow {
  id: number;
  email: string;
  fullName: string;
  roleId: number;
  roleName: string;
  assignedEventIds: number[];
  isActive: boolean;
  lastLoginAt: string | null;
}

interface RoleRow {
  id: number;
  name: string;
  description: string;
}

export function AdminUsersPage() {
  const [usersList, setUsersList] = useState<AdminUserRow[]>([]);
  const [rolesList, setRolesList] = useState<RoleRow[]>([]);
  const [eventsList, setEventsList] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    email: '',
    fullName: '',
    roleId: 0,
    password: '',
    assignedEventIds: [] as number[],
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [uRes, rRes, evRes] = await Promise.all([
        apiFetch<{ users: AdminUserRow[] }>('/api/admin/users'),
        apiFetch<{ roles: RoleRow[] }>('/api/admin/roles'),
        apiFetch<{ events: EventRecord[] }>('/api/admin/events'),
      ]);
      setUsersList(uRes.users);
      setRolesList(rRes.roles);
      setEventsList(evRes.events);
      if (rRes.roles[0] && !form.roleId) {
        setForm((f) => ({ ...f, roleId: rRes.roles[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setModalOpen(false);
      setForm({
        email: '',
        fullName: '',
        roleId: rolesList[0]?.id || 0,
        password: '',
        assignedEventIds: [],
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
    }
  };

  const toggleActive = async (user: AdminUserRow) => {
    try {
      await apiFetch(`/api/admin/users/${user.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: user.fullName,
          roleId: user.roleId,
          isActive: !user.isActive,
          assignedEventIds: user.assignedEventIds,
        }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const updateRole = async (user: AdminUserRow, newRoleId: number) => {
    try {
      await apiFetch(`/api/admin/users/${user.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: user.fullName,
          roleId: newRoleId,
          isActive: user.isActive,
          assignedEventIds: user.assignedEventIds,
        }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role update failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
            Admin Users &amp; Roles
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Assign Super Admin, Event Admin, and Verification Officer privileges.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="px-4 py-2.5 bg-[#0B2545] text-white text-xs font-semibold rounded-md flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Administrator
        </button>
      </div>

      {error && (
        <div className="p-3.5 border border-red-200 bg-red-50 text-red-800 rounded-md text-xs">
          {error}
        </div>
      )}

      {/* Role Definitions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {rolesList.map((r) => (
          <div key={r.id} className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0B2545]">
              <Shield className="w-4 h-4 text-[#8B1E2B]" />
              {r.name}
            </div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{r.description}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Administrator</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Last Login</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {usersList.map((u) => (
              <tr key={u.id}>
                <td className="py-3 px-4">
                  <div className="font-semibold text-slate-900">{u.fullName}</div>
                  <div className="text-xs text-slate-500">{u.email}</div>
                </td>
                <td className="py-3 px-4">
                  <select
                    aria-label={`Role for ${u.email}`}
                    value={u.roleId}
                    onChange={(e) => updateRole(u, Number(e.target.value))}
                    className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white"
                  >
                    {rolesList.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                  {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                </td>
                <td className="py-3 px-4 text-xs font-semibold">
                  <span className={u.isActive ? 'text-[#16A34A]' : 'text-[#8B1E2B]'}>
                    {u.isActive ? 'Active' : 'Suspended'}
                  </span>
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleActive(u)}
                    className="text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
                  >
                    {u.isActive ? 'Suspend' : 'Reactivate'}
                  </button>
                </td>
              </tr>
            ))}
            {!loading && usersList.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                  No administrator accounts found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-6">
            <h2 className="font-editorial text-2xl font-bold text-[#0B2545]">
              Add Administrator
            </h2>
            <form onSubmit={handleCreateUser} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
                <select
                  value={form.roleId}
                  onChange={(e) => setForm({ ...form, roleId: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                >
                  {rolesList.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Initial Password (Optional if using Google SSO)
                </label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Min 8 characters"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              {eventsList.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-1">
                    Assigned Events (Optional scoping for Event Admins)
                  </div>
                  <div className="max-h-28 overflow-y-auto border border-slate-200 rounded p-2 space-y-1 text-xs">
                    {eventsList.map((ev) => (
                      <label key={ev.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={form.assignedEventIds.includes(ev.id)}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              assignedEventIds: e.target.checked
                                ? [...f.assignedEventIds, ev.id]
                                : f.assignedEventIds.filter((id) => id !== ev.id),
                            }))
                          }
                        />
                        {ev.name}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div className="pt-3 flex justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-md text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0B2545] text-white rounded-md text-xs font-semibold cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
