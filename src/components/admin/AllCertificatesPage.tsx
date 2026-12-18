import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  FileArchive,
  Mail,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { apiDownloadBlob, apiFetch } from '../../lib/api.ts';
import type { CertificateCategory, CertificateRecord, EventRecord } from '../../types.ts';
import { CertificatePreview } from '../CertificatePreview.tsx';

interface AllCertificatesPageProps {
  onlyRevoked?: boolean;
  onNavigate: (path: string) => void;
}

export function AllCertificatesPage({
  onlyRevoked = false,
  onNavigate,
}: AllCertificatesPageProps) {
  const [certs, setCerts] = useState<CertificateRecord[]>([]);
  const [eventsList, setEventsList] = useState<EventRecord[]>([]);
  const [categories, setCategories] = useState<CertificateCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [eventId, setEventId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [statusFilter, setStatusFilter] = useState(onlyRevoked ? 'revoked' : '');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [viewCert, setViewCert] = useState<CertificateRecord | null>(null);
  const [revokeCert, setRevokeCert] = useState<CertificateRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    setStatusFilter(onlyRevoked ? 'revoked' : '');
    setPage(1);
  }, [onlyRevoked]);

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        sort: sortBy,
      });
      if (search) params.set('search', search);
      if (eventId) params.set('eventId', eventId);
      if (categoryId) params.set('categoryId', categoryId);
      if (statusFilter) params.set('status', statusFilter);

      const [cRes, evRes, catRes] = await Promise.all([
        apiFetch<{
          certificates: CertificateRecord[];
          pagination: { totalPages: number };
        }>(`/api/admin/certificates?${params.toString()}`),
        apiFetch<{ events: EventRecord[] }>('/api/admin/events'),
        apiFetch<{ categories: CertificateCategory[] }>('/api/admin/categories'),
      ]);
      setCerts(cRes.certificates);
      setTotalPages(cRes.pagination.totalPages);
      setEventsList(evRes.events);
      setCategories(catRes.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load certificates');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, sortBy, search, eventId, categoryId, statusFilter]);

  const handleRevokeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeCert) return;
    setError(null);
    try {
      await apiFetch(`/api/admin/certificates/${revokeCert.id}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: revokeReason }),
      });
      setNotice(`Certificate ${revokeCert.certificateCode} has been revoked.`);
      setRevokeCert(null);
      setRevokeReason('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke certificate');
    }
  };

  const handleReissue = async (cert: CertificateRecord) => {
    setError(null);
    try {
      const res = await apiFetch<{ certificate: CertificateRecord }>(
        `/api/admin/certificates/${cert.id}/reissue`,
        { method: 'POST' },
      );
      setNotice(`Reissued as ${res.certificate.certificateCode}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reissue certificate');
    }
  };

  const handleSendEmail = async (cert: CertificateRecord) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/certificates/${cert.id}/email`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setNotice(`Verification notice dispatched to ${cert.recipientEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email dispatch failed');
    }
  };

  const handleCopyUrl = (cert: CertificateRecord) => {
    const url = `${window.location.origin}/verify/${encodeURIComponent(cert.certificateCode)}`;
    navigator.clipboard.writeText(url);
    setCopiedId(cert.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
            {onlyRevoked ? 'Revoked Certificates Audit' : 'All Issued Certificates'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {onlyRevoked
              ? 'Permanent audit record of revoked credentials and mandatory revocation reasons.'
              : 'Search, filter, download PDFs, dispatch notifications, revoke, or reissue certificates.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() =>
                apiDownloadBlob(
                  '/api/admin/certificates/bulk-zip',
                  'sibacom-selected-certificates.zip',
                  {
                    method: 'POST',
                    body: JSON.stringify({ certificateIds: selectedIds }),
                  },
                )
              }
              className="px-3.5 py-2 bg-[#8B1E2B] text-white text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer"
            >
              <FileArchive className="w-3.5 h-3.5" />
              Download ZIP ({selectedIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('/admin/issue')}
            className="px-4 py-2 bg-[#0B2545] text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            Issue New
          </button>
        </div>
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

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search ID, recipient, event..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
          />
        </div>
        <select
          aria-label="Filter by event"
          value={eventId}
          onChange={(e) => {
            setPage(1);
            setEventId(e.target.value);
          }}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
        >
          <option value="">All Events</option>
          {eventsList.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by category"
          value={categoryId}
          onChange={(e) => {
            setPage(1);
            setCategoryId(e.target.value);
          }}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort certificates"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="name">Recipient Name (A-Z)</option>
          <option value="code">Certificate ID</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 px-3 w-10">
                <input
                  type="checkbox"
                  aria-label="Select all visible certificates"
                  checked={certs.length > 0 && certs.every((c) => selectedIds.includes(c.id))}
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? certs.map((c) => c.id) : [])
                  }
                />
              </th>
              <th className="py-3 px-4">Certificate ID</th>
              <th className="py-3 px-4">Recipient</th>
              <th className="py-3 px-4">Event</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Issue Date</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {certs.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50/70">
                <td className="py-3 px-3">
                  <input
                    type="checkbox"
                    aria-label={`Select ${c.certificateCode}`}
                    checked={selectedIds.includes(c.id)}
                    onChange={() =>
                      setSelectedIds((prev) =>
                        prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id],
                      )
                    }
                  />
                </td>
                <td className="py-3 px-4 font-mono-code text-xs font-semibold text-[#0B2545] whitespace-nowrap">
                  {c.certificateCode}
                </td>
                <td className="py-3 px-4">
                  <div className="font-medium text-slate-900">{c.recipientName}</div>
                  <div className="text-[11px] text-slate-500">{c.designation}</div>
                </td>
                <td className="py-3 px-4 text-xs text-slate-700">{c.eventName}</td>
                <td className="py-3 px-4 text-xs text-slate-700">{c.categoryName}</td>
                <td className="py-3 px-4 text-xs tabular-nums text-slate-600">{c.issueDate}</td>
                <td className="py-3 px-4 text-xs">
                  {c.status === 'valid' ? (
                    <span className="font-semibold text-[#16A34A]">Valid</span>
                  ) : (
                    <div>
                      <span className="font-semibold text-[#8B1E2B]">Revoked</span>
                      {c.revocationReason && (
                        <div className="text-[11px] text-slate-500 max-w-[180px] truncate">
                          {c.revocationReason}
                        </div>
                      )}
                    </div>
                  )}
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      title="View Certificate"
                      aria-label={`View ${c.certificateCode}`}
                      onClick={() => setViewCert(c)}
                      className="p-1.5 text-slate-600 hover:text-[#0B2545] cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="Download PDF"
                      aria-label={`Download PDF ${c.certificateCode}`}
                      onClick={() =>
                        apiDownloadBlob(
                          `/api/admin/certificates/${c.id}/pdf`,
                          `${c.certificateCode}.pdf`,
                        )
                      }
                      className="p-1.5 text-slate-600 hover:text-[#0B2545] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="Copy Verification URL"
                      aria-label={`Copy URL for ${c.certificateCode}`}
                      onClick={() => handleCopyUrl(c)}
                      className="p-1.5 text-slate-600 hover:text-[#0B2545] cursor-pointer"
                    >
                      {copiedId === c.id ? (
                        <Check className="w-4 h-4 text-[#16A34A]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                    {c.recipientEmail && (
                      <button
                        type="button"
                        title="Email Verification Notice"
                        aria-label={`Email ${c.certificateCode}`}
                        onClick={() => handleSendEmail(c)}
                        className="p-1.5 text-slate-600 hover:text-[#0B2545] cursor-pointer"
                      >
                        <Mail className="w-4 h-4" />
                      </button>
                    )}
                    {c.status === 'valid' && (
                      <button
                        type="button"
                        title="Revoke Certificate"
                        aria-label={`Revoke ${c.certificateCode}`}
                        onClick={() => {
                          setRevokeCert(c);
                          setRevokeReason('');
                        }}
                        className="p-1.5 text-slate-600 hover:text-[#8B1E2B] cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Reissue Certificate"
                      aria-label={`Reissue ${c.certificateCode}`}
                      onClick={() => handleReissue(c)}
                      className="p-1.5 text-slate-600 hover:text-[#B48A3E] cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && certs.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                  No certificates found matching the active filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>
          Page <strong className="tabular-nums">{page}</strong> of{' '}
          <strong className="tabular-nums">{totalPages}</strong>
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1.5 border border-slate-300 rounded disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 border border-slate-300 rounded disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      </div>

      {/* View Modal */}
      {viewCert && viewCert.template && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-4xl w-full p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <h2 className="font-editorial text-xl font-bold text-[#0B2545]">
                  {viewCert.recipientName} — {viewCert.certificateCode}
                </h2>
                <p className="text-xs text-slate-500">
                  {viewCert.eventName} · {viewCert.categoryName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewCert(null)}
                className="px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="mt-5">
              <CertificatePreview
                template={viewCert.template}
                status={viewCert.status}
                verificationUrl={`${window.location.origin}/verify/${encodeURIComponent(
                  viewCert.certificateCode,
                )}`}
                data={{
                  recipient_name: viewCert.recipientName,
                  certificate_id: viewCert.certificateCode,
                  event_name: viewCert.eventName,
                  event_date: viewCert.eventDate,
                  issue_date: viewCert.issueDate,
                  certificate_type: viewCert.categoryName,
                  organizer_name: viewCert.organizerName,
                  designation: viewCert.designation,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Revoke Confirmation Modal */}
      {revokeCert && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-6">
            <h2 className="font-editorial text-2xl font-bold text-[#8B1E2B]">
              Revoke Certificate
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Revoking{' '}
              <span className="font-mono-code font-semibold text-slate-900">
                {revokeCert.certificateCode}
              </span>{' '}
              ({revokeCert.recipientName}) preserves the record for audit and marks all future public verifications as Revoked.
            </p>
            <form onSubmit={handleRevokeSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mandatory Revocation Reason
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="State the institutional reason for revocation..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRevokeCert(null)}
                  className="px-4 py-2 border border-slate-300 rounded-md text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#8B1E2B] text-white rounded-md text-xs font-semibold cursor-pointer"
                >
                  Confirm Revocation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
