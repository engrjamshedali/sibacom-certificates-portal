import React, { useEffect, useState } from 'react';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { EventRecord } from '../../types.ts';

interface AdminEventsPageProps {
  onNavigate: (path: string) => void;
}

const EMPTY_FORM = {
  name: '',
  description: '',
  eventDate: new Date().toISOString().slice(0, 10),
  venue: 'Main Auditorium, Sukkur IBA University',
  organizerName: 'Department of Computer Science, Sukkur IBA University',
  status: 'active' as EventRecord['status'],
  idPrefix: 'SBC-2026',
  allowDuplicateIssuance: false,
  logoUrl: '' as string | null,
};

export function AdminEventsPage({ onNavigate }: AdminEventsPageProps) {
  const [eventsList, setEventsList] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<EventRecord | null>(null);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ events: EventRecord[] }>('/api/admin/events');
      setEventsList(res.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load events');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (ev: EventRecord) => {
    setEditingId(ev.id);
    setForm({
      name: ev.name,
      description: ev.description,
      eventDate: ev.eventDate,
      venue: ev.venue,
      organizerName: ev.organizerName,
      status: ev.status,
      idPrefix: ev.idPrefix,
      allowDuplicateIssuance: ev.allowDuplicateIssuance,
      logoUrl: ev.logoUrl,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await apiFetch(`/api/admin/events/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiFetch('/api/admin/events', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setModalOpen(false);
      await loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save event');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/admin/events/${id}`, { method: 'DELETE' });
      setConfirmDelete(null);
      await loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot delete event');
      setConfirmDelete(null);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, logoUrl: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">Events Management</h1>
          <p className="text-sm text-slate-600 mt-1">
            Configure SiBACom conferences, workshops, competitions, and certificate ID prefixes.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 bg-[#0B2545] text-white text-xs font-semibold rounded-md hover:bg-[#133866] flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create Event
        </button>
      </div>

      {error && (
        <div className="p-4 border border-red-200 bg-red-50 text-red-800 rounded-md text-sm">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Event Name</th>
              <th className="py-3 px-4">Date &amp; Venue</th>
              <th className="py-3 px-4">ID Prefix</th>
              <th className="py-3 px-4 text-right">Participants</th>
              <th className="py-3 px-4 text-right">Issued</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {eventsList.map((ev) => (
              <tr key={ev.id} className="hover:bg-slate-50/70">
                <td className="py-3.5 px-4">
                  <div className="font-semibold text-slate-900">{ev.name}</div>
                  <div className="text-xs text-slate-500">{ev.organizerName}</div>
                </td>
                <td className="py-3.5 px-4 text-xs text-slate-600">
                  <div className="tabular-nums font-medium">{ev.eventDate}</div>
                  <div className="text-slate-500">{ev.venue}</div>
                </td>
                <td className="py-3.5 px-4 font-mono-code text-xs text-[#0B2545]">
                  {ev.idPrefix}
                </td>
                <td className="py-3.5 px-4 text-right tabular-nums text-slate-700">
                  {ev.participantCount ?? 0}
                </td>
                <td className="py-3.5 px-4 text-right tabular-nums font-semibold text-[#0B2545]">
                  {ev.certificateCount ?? 0}
                </td>
                <td className="py-3.5 px-4 text-xs font-semibold capitalize text-slate-700">
                  {ev.status}
                </td>
                <td className="py-3.5 px-4 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/admin/participants?eventId=${ev.id}`)}
                      className="text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
                    >
                      Participants
                    </button>
                    <button
                      type="button"
                      aria-label={`Edit ${ev.name}`}
                      onClick={() => openEdit(ev)}
                      className="p-1.5 text-slate-600 hover:text-[#0B2545] cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${ev.name}`}
                      onClick={() => setConfirmDelete(ev)}
                      className="p-1.5 text-slate-600 hover:text-[#8B1E2B] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && eventsList.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                  No events configured. Create your first SiBACom event to begin issuing certificates.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Create/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <h2 className="font-editorial text-2xl font-bold text-[#0B2545]">
              {editingId ? 'Edit Event' : 'Create New SiBACom Event'}
            </h2>
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Event Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. SiBACom 2026 AI & Security Track"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Event Date</label>
                  <input
                    type="date"
                    required
                    value={form.eventDate}
                    onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Certificate ID Prefix</label>
                  <input
                    type="text"
                    required
                    value={form.idPrefix}
                    onChange={(e) => setForm({ ...form, idPrefix: e.target.value.toUpperCase() })}
                    placeholder="SBC-2026"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-code"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Venue</label>
                  <input
                    type="text"
                    required
                    value={form.venue}
                    onChange={(e) => setForm({ ...form, venue: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as EventRecord['status'] })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    <option value="upcoming">Upcoming</option>
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Organizer Name</label>
                <input
                  type="text"
                  required
                  value={form.organizerName}
                  onChange={(e) => setForm({ ...form, organizerName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Event Logo / Banner (Optional)
                </label>
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="text-xs" />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={form.allowDuplicateIssuance}
                  onChange={(e) => setForm({ ...form, allowDuplicateIssuance: e.target.checked })}
                />
                Allow duplicate certificate issuance for the same participant &amp; category
              </label>

              <div className="pt-4 flex justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-[#0B2545] text-white rounded-md text-xs font-semibold hover:bg-[#133866] cursor-pointer"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">Delete Event?</h3>
            <p className="text-sm text-slate-600 mt-2">
              Are you sure you want to delete <strong>{confirmDelete.name}</strong>? Events with issued certificates cannot be deleted.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 border border-slate-300 rounded-md text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDelete.id)}
                className="px-4 py-2 bg-[#8B1E2B] text-white rounded-md text-xs font-semibold cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
