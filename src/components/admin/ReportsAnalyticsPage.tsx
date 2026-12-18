import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiDownloadBlob, apiFetch } from '../../lib/api.ts';
import type { CertificateRecord, EventRecord } from '../../types.ts';

interface ReportsSummary {
  eventReport: Array<{ eventName: string; total: number; valid: number; revoked: number }>;
  categoryReport: Array<{ categoryName: string; total: number; valid: number; revoked: number }>;
  monthlyReport: Array<{ month: string; total: number; valid: number; revoked: number }>;
  revokedReport: CertificateRecord[];
  participantReportCount: number;
}

export function ReportsAnalyticsPage() {
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [eventsList, setEventsList] = useState<EventRecord[]>([]);
  const [eventId, setEventId] = useState('');
  const [tab, setTab] = useState<'events' | 'categories' | 'monthly' | 'participants' | 'revoked'>(
    'events',
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ events: EventRecord[] }>('/api/admin/events')
      .then((res) => setEventsList(res.events))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    apiFetch<ReportsSummary>(
      `/api/admin/reports/summary${eventId ? `?eventId=${eventId}` : ''}`,
    )
      .then((res) => setSummary(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load reports'))
      .finally(() => setLoading(false));
  }, [eventId]);

  const handleExport = (format: 'csv' | 'xlsx' | 'pdf') => {
    apiDownloadBlob(
      `/api/admin/reports/export?type=${tab}&format=${format}`,
      `sibacom-${tab}-report.${format}`,
    ).catch((err) => setError(err instanceof Error ? err.message : 'Export failed'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
            Reports &amp; Institutional Exports
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Generate event-wise, participant-wise, category-wise, monthly, and revoked audit exports in PDF, Excel, or CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter report by event"
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="">All Events</option>
            {eventsList.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="px-3.5 py-2 bg-[#0B2545] text-white text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="px-3.5 py-2 border border-slate-300 bg-white text-slate-800 text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="px-3.5 py-2 border border-slate-300 bg-white text-slate-800 text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 border border-red-200 bg-red-50 text-red-800 rounded-md text-xs">
          {error}
        </div>
      )}

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-md w-fit">
        {(
          [
            ['events', 'Event-Wise'],
            ['categories', 'Category-Wise'],
            ['monthly', 'Monthly Issuance'],
            ['participants', 'Participant Roster'],
            ['revoked', 'Revoked Audit'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              tab === key ? 'bg-white text-[#0B2545] shadow-sm' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Compiling report...</div>
        ) : (
          <>
            {tab === 'events' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Event Name</th>
                    <th className="py-3 px-4 text-right">Total Issued</th>
                    <th className="py-3 px-4 text-right">Valid</th>
                    <th className="py-3 px-4 text-right">Revoked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {(summary?.eventReport ?? []).map((r) => (
                    <tr key={r.eventName}>
                      <td className="py-3 px-4 font-medium text-slate-900">{r.eventName}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{r.total}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#16A34A] font-semibold">
                        {r.valid}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#8B1E2B] font-semibold">
                        {r.revoked}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tab === 'categories' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Certificate Category</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Valid</th>
                    <th className="py-3 px-4 text-right">Revoked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {(summary?.categoryReport ?? []).map((r) => (
                    <tr key={r.categoryName}>
                      <td className="py-3 px-4 font-medium text-slate-900">{r.categoryName}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{r.total}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#16A34A] font-semibold">
                        {r.valid}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#8B1E2B] font-semibold">
                        {r.revoked}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tab === 'monthly' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Month</th>
                    <th className="py-3 px-4 text-right">Total Issued</th>
                    <th className="py-3 px-4 text-right">Valid</th>
                    <th className="py-3 px-4 text-right">Revoked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {(summary?.monthlyReport ?? []).map((r) => (
                    <tr key={r.month}>
                      <td className="py-3 px-4 font-mono-code font-medium text-slate-900">{r.month}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{r.total}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#16A34A] font-semibold">
                        {r.valid}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#8B1E2B] font-semibold">
                        {r.revoked}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {tab === 'participants' && (
              <div className="p-8 text-center">
                <div className="text-3xl font-bold text-[#0B2545] tabular-nums">
                  {summary?.participantReportCount ?? 0}
                </div>
                <p className="text-sm text-slate-600 mt-1">
                  Registered participants in scope. Use the Export PDF, Excel (.xlsx), or CSV buttons above to download the full participant roster report.
                </p>
              </div>
            )}

            {tab === 'revoked' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Certificate ID</th>
                    <th className="py-3 px-4">Recipient</th>
                    <th className="py-3 px-4">Event</th>
                    <th className="py-3 px-4">Revocation Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {(summary?.revokedReport ?? []).map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 px-4 font-mono-code text-xs text-[#8B1E2B] font-semibold">
                        {c.certificateCode}
                      </td>
                      <td className="py-3 px-4">{c.recipientName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{c.eventName}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">{c.revocationReason || '—'}</td>
                    </tr>
                  ))}
                  {(summary?.revokedReport.length ?? 0) === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-sm text-slate-500">
                        No revoked certificates in the selected scope.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>
    </div>
  );
}
