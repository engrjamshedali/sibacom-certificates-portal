import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Download, FileArchive } from 'lucide-react';
import { apiDownloadBlob, apiFetch } from '../../lib/api.ts';
import type {
  CertificateCategory,
  CertificateRecord,
  CertificateTemplate,
  EventRecord,
  ParticipantRecord,
} from '../../types.ts';
import { CertificatePreview } from '../CertificatePreview.tsx';

interface IssueCertificatesPageProps {
  onNavigate: (path: string) => void;
}

export function IssueCertificatesPage({ onNavigate }: IssueCertificatesPageProps) {
  const [eventsList, setEventsList] = useState<EventRecord[]>([]);
  const [templates, setTemplates] = useState<CertificateTemplate[]>([]);
  const [categories, setCategories] = useState<CertificateCategory[]>([]);
  const [participantsList, setParticipantsList] = useState<ParticipantRecord[]>([]);

  const [eventId, setEventId] = useState<number>(0);
  const [templateId, setTemplateId] = useState<number>(0);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState<'bulk' | 'manual'>('bulk');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [allowDuplicate, setAllowDuplicate] = useState(false);

  const [manualRecipient, setManualRecipient] = useState({
    fullName: '',
    email: '',
    designation: 'Participant',
  });

  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issuedResult, setIssuedResult] = useState<{
    issued: CertificateRecord[];
    skippedDuplicates: string[];
  } | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ events: EventRecord[] }>('/api/admin/events'),
      apiFetch<{ templates: CertificateTemplate[] }>('/api/admin/templates'),
      apiFetch<{ categories: CertificateCategory[] }>('/api/admin/categories'),
    ])
      .then(([evRes, tplRes, catRes]) => {
        setEventsList(evRes.events);
        setTemplates(tplRes.templates);
        setCategories(catRes.categories);
        if (evRes.events[0]) setEventId(evRes.events[0].id);
        const defTpl = tplRes.templates.find((t) => t.isDefault) ?? tplRes.templates[0];
        if (defTpl) setTemplateId(defTpl.id);
        if (catRes.categories[0]) setCategoryId(catRes.categories[0].id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load setup data'));
  }, []);

  useEffect(() => {
    if (!eventId) return;
    apiFetch<{ participants: ParticipantRecord[] }>(
      `/api/admin/participants?eventId=${eventId}`,
    )
      .then((res) => {
        setParticipantsList(res.participants);
        setSelectedIds(res.participants.filter((p) => !p.hasCertificate).map((p) => p.id));
      })
      .catch(() => setParticipantsList([]));
  }, [eventId]);

  const activeEvent = eventsList.find((e) => e.id === eventId);
  const activeTemplate = templates.find((t) => t.id === templateId);
  const activeCategory = categories.find((c) => c.id === categoryId);

  const previewParticipant =
    mode === 'bulk'
      ? participantsList.find((p) => selectedIds.includes(p.id)) ?? participantsList[0]
      : null;

  const previewContext = {
    recipient_name:
      mode === 'manual'
        ? manualRecipient.fullName || 'Recipient Name'
        : previewParticipant?.fullName || 'Sample Recipient',
    certificate_id: `${activeEvent?.idPrefix || 'SBC-2026'}-${activeCategory?.code || 'PART'}-0001`,
    event_name: activeEvent?.name || 'SiBACom 2026',
    event_date: activeEvent?.eventDate || issueDate,
    issue_date: issueDate,
    certificate_type: activeCategory?.name || 'Certificate of Participation',
    organizer_name: activeEvent?.organizerName || 'Sukkur IBA University',
    designation:
      mode === 'manual'
        ? manualRecipient.designation || 'Participant'
        : previewParticipant?.designation || 'Participant',
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleIssue = async () => {
    setIssuing(true);
    setError(null);
    setIssuedResult(null);
    try {
      const payload =
        mode === 'bulk'
          ? {
              eventId,
              templateId,
              categoryId,
              issueDate,
              allowDuplicate,
              participantIds: selectedIds,
            }
          : {
              eventId,
              templateId,
              categoryId,
              issueDate,
              allowDuplicate,
              manualRecipient,
            };

      const res = await apiFetch<{
        issued: CertificateRecord[];
        skippedDuplicates: string[];
      }>('/api/admin/certificates/issue', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setIssuedResult(res);
      // Refresh participant statuses
      const pRes = await apiFetch<{ participants: ParticipantRecord[] }>(
        `/api/admin/participants?eventId=${eventId}`,
      );
      setParticipantsList(pRes.participants);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Issuance failed');
    } finally {
      setIssuing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
            Issue Certificates
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Issue individual or bulk certificates with sequential IDs, QR verification URLs, and ZIP PDF bundles.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
          <button
            type="button"
            onClick={() => setMode('bulk')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              mode === 'bulk' ? 'bg-white text-[#0B2545] shadow-sm' : 'text-slate-600'
            }`}
          >
            Select Participants (Bulk)
          </button>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              mode === 'manual' ? 'bg-white text-[#0B2545] shadow-sm' : 'text-slate-600'
            }`}
          >
            Individual Recipient
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 border border-red-200 bg-red-50 text-red-800 rounded-md text-sm">
          {error}
        </div>
      )}

      {issuedResult && (
        <div className="p-5 border border-emerald-200 bg-emerald-50 rounded-lg space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-emerald-950 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
              Issued {issuedResult.issued.length} Certificate(s) Successfully
            </div>
            <div className="flex flex-wrap gap-2">
              {issuedResult.issued.length === 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    apiDownloadBlob(
                      `/api/admin/certificates/${issuedResult.issued[0].id}/pdf`,
                      `${issuedResult.issued[0].certificateCode}.pdf`,
                    )
                  }
                  className="px-3.5 py-1.5 bg-[#0B2545] text-white text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    apiDownloadBlob(
                      '/api/admin/certificates/bulk-zip',
                      'sibacom-issued-certificates.zip',
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          certificateIds: issuedResult.issued.map((c) => c.id),
                        }),
                      },
                    )
                  }
                  className="px-3.5 py-1.5 bg-[#0B2545] text-white text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer"
                >
                  <FileArchive className="w-3.5 h-3.5" />
                  Download All as ZIP
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('/admin/certificates')}
                className="px-3.5 py-1.5 border border-emerald-300 bg-white text-emerald-900 text-xs font-semibold rounded-md cursor-pointer"
              >
                Manage All Certificates
              </button>
            </div>
          </div>
          {issuedResult.skippedDuplicates.length > 0 && (
            <div className="text-xs text-amber-800">
              Skipped existing recipients: {issuedResult.skippedDuplicates.join(', ')}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Issuance Controls */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Event</label>
              <select
                value={eventId}
                onChange={(e) => setEventId(Number(e.target.value))}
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
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Certificate Template
              </label>
              <select
                value={templateId}
                onChange={(e) => setTemplateId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              >
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Issue Date
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          {mode === 'bulk' ? (
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700">
                  Participants ({selectedIds.length} selected)
                </span>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(participantsList.map((p) => p.id))}
                    className="text-[#0B2545] hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="border border-slate-200 rounded-md max-h-64 overflow-y-auto divide-y divide-slate-100">
                {participantsList.map((p) => (
                  <label
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={() => toggleSelect(p.id)}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{p.fullName}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {p.designation} · {p.registrationId || 'No Reg ID'}
                        </div>
                      </div>
                    </div>
                    {p.hasCertificate && (
                      <span className="text-[10px] font-semibold text-[#16A34A] shrink-0">
                        Issued
                      </span>
                    )}
                  </label>
                ))}
                {participantsList.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No participants registered for this event yet.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Recipient Full Name
                </label>
                <input
                  type="text"
                  value={manualRecipient.fullName}
                  onChange={(e) =>
                    setManualRecipient({ ...manualRecipient, fullName: e.target.value })
                  }
                  placeholder="e.g. Dr. Sanaullah Memon"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Recipient Email (Optional)
                </label>
                <input
                  type="email"
                  value={manualRecipient.email}
                  onChange={(e) =>
                    setManualRecipient({ ...manualRecipient, email: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Designation / Citation Role
                </label>
                <input
                  type="text"
                  value={manualRecipient.designation}
                  onChange={(e) =>
                    setManualRecipient({ ...manualRecipient, designation: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
            <input
              type="checkbox"
              checked={allowDuplicate}
              onChange={(e) => setAllowDuplicate(e.target.checked)}
            />
            Authorize duplicate issuance if recipient already holds a certificate
          </label>

          <button
            type="button"
            disabled={
              issuing ||
              !eventId ||
              !templateId ||
              (mode === 'bulk' ? selectedIds.length === 0 : !manualRecipient.fullName.trim())
            }
            onClick={handleIssue}
            className="w-full px-5 py-3 bg-[#0B2545] text-white text-sm font-semibold rounded-md hover:bg-[#133866] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Award className="w-4 h-4" />
            {issuing
              ? 'Generating Certificates & QR Codes...'
              : mode === 'bulk'
                ? `Issue ${selectedIds.length} Certificate(s)`
                : 'Issue Individual Certificate'}
          </button>
        </div>

        {/* Right: Live Template Preview */}
        <div className="xl:col-span-7 bg-slate-100 border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Pre-Issuance Certificate Preview
            </h2>
            <span className="text-xs text-slate-500">{activeTemplate?.name}</span>
          </div>
          {activeTemplate ? (
            <div className={activeTemplate.orientation === 'portrait' ? 'max-w-md mx-auto' : 'w-full'}>
              <CertificatePreview
                template={activeTemplate}
                data={previewContext}
                verificationUrl={`${window.location.origin}/verify/${previewContext.certificate_id}`}
              />
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              Select a certificate template to preview.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
