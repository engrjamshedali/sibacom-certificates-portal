import React, { useEffect, useState } from 'react';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { CertificateTemplate } from '../../types.ts';
import { CertificatePreview } from '../CertificatePreview.tsx';

interface AdminTemplatesPageProps {
  onNavigate: (path: string) => void;
}

const SAMPLE_DATA = {
  recipient_name: 'Ayesha Siddiqui',
  certificate_id: 'SBC-2026-PART-0001',
  event_name: 'SiBACom 2026 Annual Symposium',
  event_date: '2026-11-18',
  issue_date: '2026-11-22',
  certificate_type: 'Certificate of Participation',
  organizer_name: 'Sukkur IBA University',
  designation: 'Research Delegate',
};

export function AdminTemplatesPage({ onNavigate }: AdminTemplatesPageProps) {
  const [templates, setTemplates] = useState<CertificateTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CertificateTemplate | null>(null);

  const loadTemplates = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ templates: CertificateTemplate[] }>('/api/admin/templates');
      setTemplates(res.templates);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load templates');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/admin/templates/${id}`, { method: 'DELETE' });
      setConfirmDelete(null);
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot delete template');
      setConfirmDelete(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
            Certificate Templates
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Manage reusable academic certificate layouts for landscape and portrait issuance.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/admin/templates/new')}
          className="px-4 py-2.5 bg-[#0B2545] text-white text-xs font-semibold rounded-md hover:bg-[#133866] flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Open Template Designer
        </button>
      </div>

      {error && (
        <div className="p-4 border border-red-200 bg-red-50 text-red-800 rounded-md text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col"
            >
              <div className="p-4 bg-slate-100 border-b border-slate-200 flex items-center justify-center h-56 overflow-hidden">
                <div className={tpl.orientation === 'portrait' ? 'w-32' : 'w-full max-w-[270px]'}>
                  <CertificatePreview
                    template={tpl}
                    data={SAMPLE_DATA}
                    verificationUrl="https://sibacom.iba-suk.edu.pk/verify/SBC-2026-PART-0001"
                  />
                </div>
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#0B2545] truncate">{tpl.name}</h2>
                    {tpl.isDefault && (
                      <span className="text-[11px] font-semibold text-[#16A34A] shrink-0">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 capitalize">
                    {tpl.orientation} · {tpl.width}×{tpl.height}px · {tpl.elements.length} elements
                  </div>
                  <p className="mt-2 text-xs text-slate-600 line-clamp-2">{tpl.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/admin/templates/${tpl.id}/edit`)}
                    className="text-xs font-semibold text-[#0B2545] hover:underline flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit in Designer
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${tpl.name}`}
                    onClick={() => setConfirmDelete(tpl)}
                    className="p-1.5 text-slate-500 hover:text-[#8B1E2B] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-6">
            <h3 className="text-base font-bold text-slate-900">Delete Template?</h3>
            <p className="text-sm text-slate-600 mt-2">
              Delete <strong>{confirmDelete.name}</strong>? Templates used by issued certificates cannot be removed.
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
