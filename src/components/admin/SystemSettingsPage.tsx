import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';

export function SystemSettingsPage() {
  const [form, setForm] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ settings: Record<string, string> }>('/api/admin/settings')
      .then((res) => setForm(res.settings))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load settings'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiFetch<{ settings: Record<string, string> }>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setForm(res.settings);
      setNotice('System branding and portal settings updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings');
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = (key: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, [key]: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

  if (loading) {
    return <div className="h-64 bg-slate-100 rounded-lg animate-pulse" />;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
          System &amp; Branding Settings
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Configure Sukkur IBA University identity, SiBACom logo, default ID patterns, and public ledger visibility.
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

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Institution Name
            </label>
            <input
              type="text"
              value={form['institution_name'] || ''}
              onChange={(e) => setForm({ ...form, institution_name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Portal Title
            </label>
            <input
              type="text"
              value={form['portal_name'] || ''}
              onChange={(e) => setForm({ ...form, portal_name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Certificate ID Prefix
            </label>
            <input
              type="text"
              value={form['default_id_prefix'] || ''}
              onChange={(e) => setForm({ ...form, default_id_prefix: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono-code"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Official Contact Email
            </label>
            <input
              type="email"
              value={form['contact_email'] || ''}
              onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Public Portal Introduction
          </label>
          <textarea
            rows={3}
            value={form['portal_intro'] || ''}
            onChange={(e) => setForm({ ...form, portal_intro: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              University Crest / Logo
            </label>
            {form['university_logo_url'] && (
              <img
                src={form['university_logo_url']}
                alt="University Logo"
                referrerPolicy="no-referrer"
                className="w-16 h-16 object-contain border border-slate-200 rounded p-1 mb-2"
              />
            )}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleImageUpload('university_logo_url', e)}
              className="text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              SiBACom Event Logo
            </label>
            {form['sibacom_logo_url'] && (
              <img
                src={form['sibacom_logo_url']}
                alt="SiBACom Logo"
                referrerPolicy="no-referrer"
                className="w-16 h-16 object-contain border border-slate-200 rounded p-1 mb-2"
              />
            )}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleImageUpload('sibacom_logo_url', e)}
              className="text-xs"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700 pt-2">
          <input
            type="checkbox"
            checked={form['show_recent_public'] !== 'false'}
            onChange={(e) =>
              setForm({ ...form, show_recent_public: e.target.checked ? 'true' : 'false' })
            }
          />
          Display privacy-safe recent valid credentials table on the public Home Page
        </label>

        <div className="pt-4 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-[#0B2545] text-white text-xs font-semibold rounded-md hover:bg-[#133866] flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
