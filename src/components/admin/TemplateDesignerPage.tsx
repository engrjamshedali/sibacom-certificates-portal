import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, Plus, Save, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { CertificateTemplate, TemplateElement } from '../../types.ts';
import { CertificatePreview } from '../CertificatePreview.tsx';

interface TemplateDesignerPageProps {
  templateId?: number;
  onNavigate: (path: string) => void;
}

const PLACEHOLDERS = [
  '{{recipient_name}}',
  '{{certificate_id}}',
  '{{event_name}}',
  '{{event_date}}',
  '{{issue_date}}',
  '{{certificate_type}}',
  '{{organizer_name}}',
  '{{designation}}',
];

const INITIAL_ELEMENTS: TemplateElement[] = [
  {
    id: 'el_logo',
    type: 'logo',
    label: 'University Logo',
    content: '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
    x: 45,
    y: 7,
    width: 10,
    height: 12,
    fontFamily: 'serif',
    fontSize: 14,
    fontWeight: '700',
    color: '#0B2545',
    align: 'center',
  },
  {
    id: 'el_heading',
    type: 'text',
    label: 'Institution Heading',
    content: 'SUKKUR IBA UNIVERSITY · SIBACOM',
    x: 10,
    y: 21,
    width: 80,
    fontFamily: 'sans',
    fontSize: 13,
    fontWeight: '700',
    color: '#0B2545',
    align: 'center',
    uppercase: true,
    letterSpacing: 3,
  },
  {
    id: 'el_type',
    type: 'text',
    label: 'Certificate Type',
    content: '{{certificate_type}}',
    x: 10,
    y: 27,
    width: 80,
    fontFamily: 'serif',
    fontSize: 38,
    fontWeight: '700',
    color: '#8B1E2B',
    align: 'center',
  },
  {
    id: 'el_recipient',
    type: 'text',
    label: 'Recipient Name',
    content: '{{recipient_name}}',
    x: 10,
    y: 44,
    width: 80,
    fontFamily: 'serif',
    fontSize: 42,
    fontWeight: '700',
    color: '#0B2545',
    align: 'center',
  },
  {
    id: 'el_body',
    type: 'text',
    label: 'Citation Text',
    content:
      'In recognition of achievement as {{designation}} at {{event_name}} held on {{event_date}}, organized by {{organizer_name}}.',
    x: 14,
    y: 59,
    width: 72,
    fontFamily: 'sans',
    fontSize: 14,
    fontWeight: '400',
    color: '#334155',
    align: 'center',
  },
  {
    id: 'el_sig',
    type: 'signature',
    label: 'Authorized Signature',
    content: 'Prof. Dr. Asif Ahmed Shaikh\nPatron-in-Chief, SiBACom',
    x: 12,
    y: 77,
    width: 26,
    height: 12,
    fontFamily: 'sans',
    fontSize: 12,
    fontWeight: '600',
    color: '#0B2545',
    align: 'center',
  },
  {
    id: 'el_seal',
    type: 'seal',
    label: 'Official Seal',
    content: 'OFFICIAL SEAL',
    x: 44,
    y: 76,
    width: 12,
    height: 14,
    fontFamily: 'serif',
    fontSize: 10,
    fontWeight: '700',
    color: '#B48A3E',
    align: 'center',
  },
  {
    id: 'el_qr',
    type: 'qr',
    label: 'QR Verification',
    content: '{{certificate_id}}',
    x: 78,
    y: 73,
    width: 11,
    height: 15,
    fontFamily: 'mono',
    fontSize: 10,
    fontWeight: '400',
    color: '#0B2545',
    align: 'center',
  },
  {
    id: 'el_id',
    type: 'text',
    label: 'ID & Issue Date',
    content: 'ID: {{certificate_id}}  |  Issued: {{issue_date}}',
    x: 56,
    y: 90,
    width: 36,
    fontFamily: 'mono',
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
    align: 'right',
  },
];

const SAMPLE_PREVIEW_CONTEXT = {
  recipient_name: 'Ayesha Siddiqui',
  certificate_id: 'SBC-2026-PART-0001',
  event_name: 'SiBACom 2026',
  event_date: '2026-11-18',
  issue_date: '2026-11-22',
  certificate_type: 'Certificate of Achievement',
  organizer_name: 'Sukkur IBA University',
  designation: 'Keynote Track Winner',
};

export function TemplateDesignerPage({ templateId, onNavigate }: TemplateDesignerPageProps) {
  const [template, setTemplate] = useState<CertificateTemplate>({
    id: 0,
    name: 'Untitled SiBACom Template',
    description: 'Custom institutional certificate layout.',
    orientation: 'landscape',
    width: 1123,
    height: 794,
    backgroundStyle: 'classic_ivory',
    backgroundImageUrl: null,
    universityLogoUrl: '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
    eventLogoUrl: null,
    signatureImageUrl: null,
    sealImageUrl: null,
    elements: INITIAL_ELEMENTS,
    isDefault: false,
  });

  const [selectedId, setSelectedId] = useState<string>(INITIAL_ELEMENTS[0].id);
  const [previewMode, setPreviewMode] = useState(false);
  const [loading, setLoading] = useState(Boolean(templateId));
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!templateId) return;
    let active = true;
    setLoading(true);
    apiFetch<{ template: CertificateTemplate }>(`/api/admin/templates/${templateId}`)
      .then((res) => {
        if (!active) return;
        setTemplate(res.template);
        setSelectedId(res.template.elements[0]?.id ?? '');
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load template');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [templateId]);

  const selectedElement = template.elements.find((e) => e.id === selectedId) ?? null;

  const updateElement = (id: string, patch: Partial<TemplateElement>) => {
    setTemplate((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    }));
  };

  const handleMoveElement = (id: string, nextX: number, nextY: number) => {
    updateElement(id, { x: nextX, y: nextY });
  };

  const handleAddElement = (type: TemplateElement['type']) => {
    const newId = `el_${Date.now().toString(36)}`;
    const defaults: Record<TemplateElement['type'], TemplateElement> = {
      text: {
        id: newId,
        type: 'text',
        label: 'Custom Text Block',
        content: 'New Text Element',
        x: 20,
        y: 35,
        width: 60,
        fontFamily: 'serif',
        fontSize: 22,
        fontWeight: '600',
        color: '#0B2545',
        align: 'center',
      },
      qr: {
        id: newId,
        type: 'qr',
        label: 'QR Verification Box',
        content: '{{certificate_id}}',
        x: 80,
        y: 74,
        width: 11,
        height: 14,
        fontFamily: 'mono',
        fontSize: 10,
        fontWeight: '400',
        color: '#0B2545',
        align: 'center',
      },
      logo: {
        id: newId,
        type: 'logo',
        label: 'University Crest',
        content: '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
        x: 45,
        y: 8,
        width: 10,
        height: 12,
        fontFamily: 'sans',
        fontSize: 12,
        fontWeight: '400',
        color: '#0B2545',
        align: 'center',
      },
      event_logo: {
        id: newId,
        type: 'event_logo',
        label: 'Event Logo',
        content: '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
        x: 10,
        y: 8,
        width: 10,
        height: 12,
        fontFamily: 'sans',
        fontSize: 12,
        fontWeight: '400',
        color: '#0B2545',
        align: 'center',
      },
      signature: {
        id: newId,
        type: 'signature',
        label: 'Signatory',
        content: 'Authorized Signatory\nSukkur IBA University',
        x: 12,
        y: 76,
        width: 26,
        height: 12,
        fontFamily: 'sans',
        fontSize: 12,
        fontWeight: '600',
        color: '#0B2545',
        align: 'center',
      },
      seal: {
        id: newId,
        type: 'seal',
        label: 'Official Seal',
        content: 'OFFICIAL SEAL',
        x: 44,
        y: 76,
        width: 12,
        height: 14,
        fontFamily: 'serif',
        fontSize: 10,
        fontWeight: '700',
        color: '#B48A3E',
        align: 'center',
      },
    };
    setTemplate((prev) => ({
      ...prev,
      elements: [...prev.elements, defaults[type]],
    }));
    setSelectedId(newId);
  };

  const handleDeleteElement = (id: string) => {
    setTemplate((prev) => ({
      ...prev,
      elements: prev.elements.filter((e) => e.id !== id),
    }));
    setSelectedId('');
  };

  const handleUploadAsset = (
    field: 'backgroundImageUrl' | 'universityLogoUrl' | 'eventLogoUrl' | 'signatureImageUrl' | 'sealImageUrl',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setTemplate((prev) => ({
        ...prev,
        [field]: dataUrl,
        ...(field === 'backgroundImageUrl' ? { backgroundStyle: 'custom_image' } : {}),
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleOrientationChange = (orientation: 'landscape' | 'portrait') => {
    setTemplate((prev) => ({
      ...prev,
      orientation,
      width: orientation === 'landscape' ? 1123 : 794,
      height: orientation === 'landscape' ? 794 : 1123,
    }));
  };

  const handleSaveTemplate = async () => {
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      if (templateId) {
        const res = await apiFetch<{ template: CertificateTemplate }>(
          `/api/admin/templates/${templateId}`,
          { method: 'PUT', body: JSON.stringify(template) },
        );
        setTemplate(res.template);
        setStatusMsg('Template saved successfully.');
      } else {
        const res = await apiFetch<{ template: CertificateTemplate }>('/api/admin/templates', {
          method: 'POST',
          body: JSON.stringify(template),
        });
        setStatusMsg('Template created.');
        onNavigate(`/admin/templates/${res.template.id}/edit`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-96 bg-slate-100 rounded-lg animate-pulse" />;
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/admin/templates')}
            className="p-2 border border-slate-200 rounded-md hover:bg-white text-slate-700 cursor-pointer"
            aria-label="Back to templates"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-editorial text-2xl font-bold text-[#0B2545]">
              Certificate Template Designer
            </h1>
            <p className="text-xs text-slate-500">
              Drag elements directly on the canvas or configure exact typography and placeholders.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPreviewMode((v) => !v)}
            className={`px-3.5 py-2 border rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              previewMode
                ? 'bg-[#8B1E2B] text-white border-[#8B1E2B]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {previewMode ? 'Exit Live Preview' : 'Preview Certificate'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveTemplate}
            className="px-4 py-2 bg-[#0B2545] text-white rounded-md text-xs font-semibold hover:bg-[#133866] flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Template'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-md text-xs font-medium">
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="p-3 border border-red-200 bg-red-50 text-red-800 rounded-md text-xs font-medium">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Template Settings & Add Elements */}
        <div className="xl:col-span-3 space-y-5 bg-white border border-slate-200 rounded-lg p-4">
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Canvas &amp; Layout
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Template Name
              </label>
              <input
                type="text"
                value={template.name}
                onChange={(e) => setTemplate({ ...template, name: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleOrientationChange('landscape')}
                className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                  template.orientation === 'landscape'
                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Landscape
              </button>
              <button
                type="button"
                onClick={() => handleOrientationChange('portrait')}
                className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                  template.orientation === 'portrait'
                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                Portrait
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Width (px)</label>
                <input
                  type="number"
                  value={template.width}
                  onChange={(e) => setTemplate({ ...template, width: Number(e.target.value) })}
                  className="w-full px-2 py-1 text-xs border border-slate-300 rounded font-mono-code"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Height (px)</label>
                <input
                  type="number"
                  value={template.height}
                  onChange={(e) => setTemplate({ ...template, height: Number(e.target.value) })}
                  className="w-full px-2 py-1 text-xs border border-slate-300 rounded font-mono-code"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Background Theme
              </label>
              <select
                value={template.backgroundStyle}
                onChange={(e) =>
                  setTemplate({
                    ...template,
                    backgroundStyle: e.target.value as CertificateTemplate['backgroundStyle'],
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
              >
                <option value="classic_ivory">Classic Ivory &amp; Navy</option>
                <option value="modern_navy_crimson">Modern Geometric Crimson</option>
                <option value="senate_gold">Senate Gold Parchment</option>
                <option value="custom_image">Custom Background Image</option>
              </select>
            </div>

            <div className="space-y-2 pt-1 text-xs">
              <label className="block font-medium text-slate-700">
                Upload Background Image
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadAsset('backgroundImageUrl', e)}
                  className="mt-1 block w-full text-[11px]"
                />
              </label>
              <label className="block font-medium text-slate-700">
                Upload University Logo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadAsset('universityLogoUrl', e)}
                  className="mt-1 block w-full text-[11px]"
                />
              </label>
              <label className="block font-medium text-slate-700">
                Upload Event Logo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadAsset('eventLogoUrl', e)}
                  className="mt-1 block w-full text-[11px]"
                />
              </label>
              <label className="block font-medium text-slate-700">
                Upload Signature Image
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadAsset('signatureImageUrl', e)}
                  className="mt-1 block w-full text-[11px]"
                />
              </label>
              <label className="block font-medium text-slate-700">
                Upload Seal Image
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadAsset('sealImageUrl', e)}
                  className="mt-1 block w-full text-[11px]"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
              <input
                type="checkbox"
                checked={template.isDefault}
                onChange={(e) => setTemplate({ ...template, isDefault: e.target.checked })}
              />
              Set as default issuance template
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Add Elements
            </h2>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['text', 'Text Field'],
                  ['qr', 'QR Code'],
                  ['logo', 'Uni Logo'],
                  ['event_logo', 'Event Logo'],
                  ['signature', 'Signature'],
                  ['seal', 'Official Seal'],
                ] as const
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleAddElement(type)}
                  className="px-2 py-1.5 text-[11px] font-semibold border border-slate-300 rounded hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Center: Live Drag-and-Drop Canvas */}
        <div className="xl:col-span-6 bg-slate-200/70 border border-slate-300 rounded-lg p-4 lg:p-6 flex flex-col items-center justify-center">
          <div className={template.orientation === 'portrait' ? 'w-full max-w-md' : 'w-full'}>
            <CertificatePreview
              template={template}
              data={SAMPLE_PREVIEW_CONTEXT}
              verificationUrl="https://sibacom.iba-suk.edu.pk/verify/SBC-2026-PART-0001"
              interactive={!previewMode}
              selectedElementId={selectedId}
              onSelectElement={(id) => setSelectedId(id)}
              onMoveElement={handleMoveElement}
            />
          </div>
          <p className="mt-3 text-[11px] text-slate-600">
            {previewMode
              ? 'Previewing rendered output with sample recipient data.'
              : 'Click any element to select and drag it to reposition.'}
          </p>
        </div>

        {/* Right: Selected Element Inspector & Dynamic Placeholders */}
        <div className="xl:col-span-3 bg-white border border-slate-200 rounded-lg p-4 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Element Properties
          </h2>

          {selectedElement ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0B2545]">{selectedElement.label}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteElement(selectedElement.id)}
                  className="p-1 text-slate-500 hover:text-[#8B1E2B] cursor-pointer"
                  aria-label="Remove selected element"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Element Label
                </label>
                <input
                  type="text"
                  value={selectedElement.label}
                  onChange={(e) => updateElement(selectedElement.id, { label: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
              </div>

              {(selectedElement.type === 'text' || selectedElement.type === 'signature') && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Text / Placeholders
                  </label>
                  <textarea
                    rows={3}
                    value={selectedElement.content}
                    onChange={(e) =>
                      updateElement(selectedElement.id, { content: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded font-mono-code"
                  />
                  <div className="mt-2">
                    <div className="text-[11px] font-medium text-slate-500 mb-1">
                      Insert Placeholder:
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {PLACEHOLDERS.map((ph) => (
                        <button
                          key={ph}
                          type="button"
                          onClick={() =>
                            updateElement(selectedElement.id, {
                              content: `${selectedElement.content}${
                                selectedElement.content ? ' ' : ''
                              }${ph}`,
                            })
                          }
                          className="px-1.5 py-0.5 text-[10px] font-mono-code bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded text-[#0B2545] cursor-pointer"
                        >
                          {ph}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">X (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={selectedElement.x}
                    onChange={(e) =>
                      updateElement(selectedElement.id, { x: Number(e.target.value) })
                    }
                    className="w-full px-2 py-1 text-xs border border-slate-300 rounded font-mono-code"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Y (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={selectedElement.y}
                    onChange={(e) =>
                      updateElement(selectedElement.id, { y: Number(e.target.value) })
                    }
                    className="w-full px-2 py-1 text-xs border border-slate-300 rounded font-mono-code"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Width (%)</label>
                  <input
                    type="number"
                    step="1"
                    value={selectedElement.width}
                    onChange={(e) =>
                      updateElement(selectedElement.id, { width: Number(e.target.value) })
                    }
                    className="w-full px-2 py-1 text-xs border border-slate-300 rounded font-mono-code"
                  />
                </div>
              </div>

              {selectedElement.type === 'text' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Font Family</label>
                      <select
                        value={selectedElement.fontFamily}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            fontFamily: e.target.value as TemplateElement['fontFamily'],
                          })
                        }
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded"
                      >
                        <option value="serif">Academic Serif</option>
                        <option value="sans">Modern Sans</option>
                        <option value="mono">Monospace ID</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Font Size</label>
                      <input
                        type="number"
                        value={selectedElement.fontSize}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            fontSize: Number(e.target.value),
                          })
                        }
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded font-mono-code"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Weight</label>
                      <select
                        value={selectedElement.fontWeight}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            fontWeight: e.target.value as TemplateElement['fontWeight'],
                          })
                        }
                        className="w-full px-1.5 py-1 text-xs border border-slate-300 rounded"
                      >
                        <option value="400">Regular</option>
                        <option value="600">SemiBold</option>
                        <option value="700">Bold</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Align</label>
                      <select
                        value={selectedElement.align}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            align: e.target.value as TemplateElement['align'],
                          })
                        }
                        className="w-full px-1.5 py-1 text-xs border border-slate-300 rounded"
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Color</label>
                      <input
                        type="color"
                        value={selectedElement.color}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { color: e.target.value })
                        }
                        className="w-full h-7 border border-slate-300 rounded cursor-pointer"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedElement.uppercase)}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { uppercase: e.target.checked })
                      }
                    />
                    Uppercase transform
                  </label>
                </>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-4">
              Click an element on the certificate canvas to edit its properties.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
