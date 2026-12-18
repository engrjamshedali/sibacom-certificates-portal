import React, { useEffect, useState } from 'react';
import { KeyRound, Save, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';

interface SessionRow {
  id: number;
  tokenId: string;
  authMethod: string;
  userAgent: string;
  ipAddress: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  isCurrent: boolean;
}

export function AdminProfilePage() {
  const { admin, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(admin?.fullName || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = async () => {
    try {
      const res = await apiFetch<{ sessions: SessionRow[] }>('/api/auth/sessions');
      setSessions(res.sessions);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (admin) setFullName(admin.fullName);
    loadSessions();
  }, [admin]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName }),
      });
      await refreshProfile();
      setNotice('Profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setNotice('Password updated securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change password');
    }
  };

  const handleRevokeSession = async (tokenId: string) => {
    try {
      await apiFetch(`/api/auth/sessions/${encodeURIComponent(tokenId)}`, {
        method: 'DELETE',
      });
      await loadSessions();
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
          Administrator Profile &amp; Security
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage your profile details, update password credentials, and review active sessions.
        </p>
      </div>

      {notice && (
        <div className="p-3.5 border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-md text-xs font-medium">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3.5 border border-red-200 bg-red-50 text-red-800 rounded-md text-xs font-medium">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSaveProfile}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <h2 className="text-base font-bold text-[#0B2545]">Profile Information</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email &amp; Role</label>
            <div className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-600">
              {admin?.email} · {admin?.roleName}
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 bg-[#0B2545] text-white text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Update Profile
          </button>
        </div>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <h2 className="text-base font-bold text-[#0B2545] flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#8B1E2B]" />
          Change Password
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Current Password (if set)
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              New Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 bg-[#0B2545] text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            Update Password
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-[#0B2545]">Session Management</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {sessions.map((s) => (
            <div key={s.id} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 flex items-center gap-2">
                  <span>{s.authMethod.toUpperCase()} Session</span>
                  {s.isCurrent && <span className="text-[#16A34A]">· Current</span>}
                  {s.revokedAt && <span className="text-[#8B1E2B]">· Revoked</span>}
                </div>
                <div className="text-slate-500 truncate mt-0.5">{s.userAgent || 'Browser'}</div>
                <div className="text-slate-400 tabular-nums mt-0.5">
                  Created {new Date(s.createdAt).toLocaleString()}
                </div>
              </div>
              {!s.revokedAt && !s.isCurrent && (
                <button
                  type="button"
                  onClick={() => handleRevokeSession(s.tokenId)}
                  className="p-1.5 text-slate-500 hover:text-[#8B1E2B] cursor-pointer"
                  aria-label="Revoke session"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
          {sessions.length === 0 && (
            <div className="p-6 text-xs text-slate-500 text-center">
              No password-based sessions logged yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
