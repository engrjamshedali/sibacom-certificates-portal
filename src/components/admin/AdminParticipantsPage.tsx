import React, { useEffect, useState } from 'react';
import { Download, Edit2, Plus, Search, Trash2, Upload } from 'lucide-react';
import { apiDownloadBlob, apiFetch } from '../../lib/api.ts';
import type { CertificateCategory, EventRecord, ParticipantRecord } from '../../types.ts';
import type { DuplicateAnnotatedRow } from '../../utils/certificateLogic.ts';

interface AdminParticipantsPageProps {
  onNavigate: (path: string) => void;
}

export function AdminParticipantsPage({ onNavigate }: AdminParticipantsPageProps) {
  const [participantsList, setParticipantsList] = useState<ParticipantRecord[]>([]);
  const [eventsList, setEventsList] = useState<EventRecord[]>([]);
  const [categories, setCategories] = useState<CertificateCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [eventFilter, setEventFilter] = useState('');
  const [search, setSearch] = useState('');

  // Manual Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    registrationId: '',
    eventId: 0,
    categoryId: 0,
    participationStatus: 'completed' as ParticipantRecord['participationStatus'],
    designation: 'Participant',
    notes: '',
  });

  // Bulk Import Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importEventId, setImportEventId] = useState(0);
  const [importCategoryId, setImportCategoryId] = useState(0);
  const [importRows, setImportRows] = useState<DuplicateAnnotatedRow[]>([]);
  const [importLoading, setImportLoading] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<ParticipantRecord | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [evRes, catRes] = await Promise.all([
        apiFetch<{ events: EventRecord[] }>('/api/admin/events'),
        apiFetch<{ categories: CertificateCategory[] }>('/api/admin/categories'),
      ]);
      setEventsList(evRes.events);
      setCategories(catRes.categories);
      if (evRes.events.length > 0 && !form.eventId) {
        setForm((f) => ({ ...f, eventId: evRes.events[0].id }));
        setImportEventId(evRes.events[0].id);
      }
      if (catRes.categories.length > 0 && !form.categoryId) {
        setForm((f) => ({ ...f, categoryId: catRes.categories[0].id }));
        setImportCategoryId(catRes.categories[0].id);
      }

      const params = new URLSearchParams();
      if (eventFilter) params.set('eventId', eventFilter);
      if (search) params.set('search', search);
      const pRes = await apiFetch<{ participants: ParticipantRecord[] }>(
        `/api/admin/participants?${params.toString()}`,
      );
      setParticipantsList(pRes.participants);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load participants');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('eventId');
    if (q) setEventFilter(q);
  }, []);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventFilter, search]);

  const handleSaveParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingId) {
        await apiFetch(`/api/admin/participants/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        setSuccessMsg('Participant record updated.');
      } else {
        await apiFetch('/api/admin/participants', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        setSuccessMsg('Participant added.');
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save participant');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportLoading(true);
    setError(null);
    try {
      const isExcel = file.name.toLowerCase().endsWith('.xlsx');
      if (isExcel) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const xlsxBase64 = btoa(binary);
        const res = await apiFetch<{ rows: DuplicateAnnotatedRow[] }>(
          '/api/admin/participants/preview-import',
          {
            method: 'POST',
            body: JSON.stringify({
              eventId: importEventId,
              defaultCategoryId: importCategoryId,
              fileType: 'xlsx',
              xlsxBase64,
            }),
          },
        );
        setImportRows(res.rows);
      } else {
        const csvText = await file.text();
        const res = await apiFetch<{ rows: DuplicateAnnotatedRow[] }>(
          '/api/admin/participants/preview-import',
          {
            method: 'POST',
            body: JSON.stringify({
              eventId: importEventId,
              defaultCategoryId: importCategoryId,
              fileType: 'csv',
              csvText,
            }),
          },
        );
        setImportRows(res.rows);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse import file');
    } finally {
      setImportLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    const validRows = importRows.filter((r) => r.isValid);
    if (validRows.length === 0) return;
    setImportLoading(true);
    try {
      const res = await apiFetch<{ importedCount: number }>(
        '/api/admin/participants/bulk-import',
        {
          method: 'POST',
          body: JSON.stringify({
            eventId: importEventId,
            rows: validRows,
          }),
        },
      );
      setImportOpen(false);
      setImportRows([]);
      setSuccessMsg(`Imported ${res.importedCount} participants successfully.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk import failed');
    } finally {
      setImportLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/admin/participants/${id}`, { method: 'DELETE' });
      setConfirmDelete(null);
      setSuccessMsg('Participant removed.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
            Participants Registry
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Add attendees manually, bulk-import CSV or Excel (.xlsx) rosters with duplicate detection, and manage eligibility.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              apiDownloadBlob(
                `/api/admin/participants/export${eventFilter ? `?eventId=${eventFilter}` : ''}`,
                'sibacom-participants.csv',
              )
            }
            className="px-3.5 py-2 border border-slate-300 bg-white text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setImportRows([]);
              setImportOpen(true);
            }}
            className="px-3.5 py-2 border border-slate-300 bg-white text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import CSV / Excel
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm({
                fullName: '',
                email: '',
                registrationId: '',
                eventId: eventsList[0]?.id || 0,
                categoryId: categories[0]?.id || 0,
                participationStatus: 'completed',
                designation: 'Participant',
                notes: '',
              });
              setModalOpen(true);
            }}
            className="px-4 py-2 bg-[#0B2545] text-white text-xs font-semibold rounded-md hover:bg-[#133866] flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Participant
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="p-3.5 border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-md text-xs font-medium">
          {successMsg}
        </div>
      )}
      {error && (
        <div className="p-3.5 border border-red-200 bg-red-50 text-red-800 rounded-md text-xs font-medium">
          {error}
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by full name, email, or registration ID..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
          />
        </div>
        <select
          aria-label="Filter participants by event"
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
        >
          <option value="">All Events</option>
          {eventsList.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.name}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Full Name</th>
              <th className="py-3 px-4">Reg ID</th>
              <th className="py-3 px-4">Event</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Credential</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {participantsList.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70">
                <td className="py-3 px-4">
                  <div className="font-medium text-slate-900">{p.fullName}</div>
                  <div className="text-xs text-slate-500">
                    {p.email || 'No email'} · {p.designation}
                  </div>
                </td>
                <td className="py-3 px-4 font-mono-code text-xs text-slate-600">
                  <div>{p.registrationId || '—'}</div>
                  <div className="text-[11px] text-slate-400">Part ID: #{p.id}</div>
                </td>
                <td className="py-3 px-4 text-xs text-slate-700">{p.eventName}</td>
                <td className="py-3 px-4 text-xs text-slate-700">{p.categoryName}</td>
                <td className="py-3 px-4 text-xs capitalize text-slate-600">
                  {p.participationStatus}
                </td>
                <td className="py-3 px-4 text-xs">
                  {p.hasCertificate ? (
                    <span className="font-semibold text-[#16A34A]">Issued</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate('/admin/issue')}
                      className="font-semibold text-[#0B2545] hover:underline cursor-pointer"
                    >
                      Pending Issue
                    </button>
                  )}
                </td>
                <td className="py-3 px-4 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Edit ${p.fullName}`}
                      onClick={() => {
                        setEditingId(p.id);
                        setForm({
                          fullName: p.fullName,
                          email: p.email || '',
                          registrationId: p.registrationId || '',
                          eventId: p.eventId,
                          categoryId: p.categoryId,
                          participationStatus: p.participationStatus,
                          designation: p.designation,
                          notes: p.notes,
                        });
                        setModalOpen(true);
                      }}
                      className="p-1.5 text-slate-600 hover:text-[#0B2545] cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${p.fullName}`}
                      onClick={() => setConfirmDelete(p)}
                      className="p-1.5 text-slate-600 hover:text-[#8B1E2B] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && participantsList.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                  No participants match your current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-lg w-full p-6">
            <h2 className="font-editorial text-2xl font-bold text-[#0B2545]">
              {editingId ? 'Edit Participant' : 'Add Participant'}
            </h2>
            <form onSubmit={handleSaveParticipant} className="mt-4 space-y-4">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Registration ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.registrationId}
                    onChange={(e) => setForm({ ...form, registrationId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-code"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Event</label>
                  <select
                    value={form.eventId}
                    onChange={(e) => setForm({ ...form, eventId: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    {eventsList.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Certificate Category
                  </label>
                  <select
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Participation Status
                  </label>
                  <select
                    value={form.participationStatus}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        participationStatus: e.target.value as ParticipantRecord['participationStatus'],
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    <option value="registered">Registered</option>
                    <option value="attended">Attended</option>
                    <option value="completed">Completed</option>
                    <option value="awarded">Awarded</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Designation
                  </label>
                  <input
                    type="text"
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="pt-4 flex justify-end gap-3 border-t border-slate-200">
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
                  Save Participant
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV/Excel Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <h2 className="font-editorial text-2xl font-bold text-[#0B2545]">
              Bulk Import Participants (CSV / Excel)
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Expected columns: <span className="font-mono-code">Full Name, Email, Registration ID, Category, Designation</span>. Duplicate checks run automatically before saving.
            </p>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Event</label>
                <select
                  value={importEventId}
                  onChange={(e) => setImportEventId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                >
                  {eventsList.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Category
                </label>
                <select
                  value={importCategoryId}
                  onChange={(e) => setImportCategoryId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4">
              <label className="block border-2 border-dashed border-slate-300 rounded-md p-6 text-center cursor-pointer hover:border-[#0B2545]">
                <span className="text-xs font-semibold text-[#0B2545]">
                  Select CSV (.csv) or Excel (.xlsx) File to Preview
                </span>
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={handleImportFile}
                  className="sr-only"
                />
              </label>
            </div>

            {importRows.length > 0 && (
              <div className="mt-5">
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Preview ({importRows.filter((r) => r.isValid).length} ready ·{' '}
                  {importRows.filter((r) => r.isDuplicate).length} duplicates skipped)
                </div>
                <div className="border border-slate-200 rounded-md max-h-60 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Reg ID</th>
                        <th className="py-2 px-3">Category</th>
                        <th className="py-2 px-3">Check</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importRows.map((r) => (
                        <tr key={r.rowIndex} className={r.isValid ? '' : 'bg-red-50/50'}>
                          <td className="py-2 px-3 font-medium">{r.fullName || '—'}</td>
                          <td className="py-2 px-3 font-mono-code">{r.registrationId || '—'}</td>
                          <td className="py-2 px-3">{r.categoryCode}</td>
                          <td className="py-2 px-3">
                            {r.isValid ? (
                              <span className="text-[#16A34A] font-semibold">Ready</span>
                            ) : (
                              <span className="text-[#8B1E2B]">
                                {r.duplicateReason || r.validationError}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-md text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importLoading || importRows.filter((r) => r.isValid).length === 0}
                onClick={handleConfirmImport}
                className="px-5 py-2 bg-[#0B2545] text-white rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {importLoading
                  ? 'Importing...'
                  : `Confirm Import (${importRows.filter((r) => r.isValid).length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">Remove Participant?</h3>
            <p className="text-sm text-slate-600 mt-2">
              Delete <strong>{confirmDelete.fullName}</strong> from the participant registry?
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
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
