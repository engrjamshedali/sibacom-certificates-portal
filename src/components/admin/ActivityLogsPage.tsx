import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';

interface ActivityLogRow {
  id: number;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress: string;
  createdAt: string;
}

interface VerificationLogRow {
  id: number;
  queriedCode: string;
  resultStatus: string;
  source: string;
  ipAddress: string;
  verifiedAt: string;
}

export function ActivityLogsPage() {
  const [tab, setTab] = useState<'activity' | 'verification'>('activity');
  const [search, setSearch] = useState('');
  const [activityLogs, setActivityLogs] = useState<ActivityLogRow[]>([]);
  const [verificationLogs, setVerificationLogs] = useState<VerificationLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ type: tab });
    if (search) params.set('search', search);
    apiFetch<{ logs: ActivityLogRow[] | VerificationLogRow[] }>(
      `/api/admin/logs?${params.toString()}`,
    )
      .then((res) => {
        if (tab === 'activity') {
          setActivityLogs(res.logs as ActivityLogRow[]);
        } else {
          setVerificationLogs(res.logs as VerificationLogRow[]);
        }
      })
      .finally(() => setLoading(false));
  }, [tab, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
            Audit &amp; Activity Logs
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect login events, certificate issuance/revocation actions, and public QR verification requests.
          </p>
        </div>

        <div className="flex gap-1 p-1 bg-slate-200/70 rounded-md w-fit">
          <button
            type="button"
            onClick={() => setTab('activity')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded cursor-pointer ${
              tab === 'activity' ? 'bg-white text-[#0B2545] shadow-sm' : 'text-slate-600'
            }`}
          >
            Admin Activity
          </button>
          <button
            type="button"
            onClick={() => setTab('verification')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded cursor-pointer ${
              tab === 'verification' ? 'bg-white text-[#0B2545] shadow-sm' : 'text-slate-600'
            }`}
          >
            Verification Requests
          </button>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search logs..."
          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading audit logs...</div>
        ) : tab === 'activity' ? (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {activityLogs.map((l) => (
                <tr key={l.id}>
                  <td className="py-3 px-4 tabular-nums text-slate-500">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900">{l.actorEmail}</td>
                  <td className="py-3 px-4 font-mono-code text-[#0B2545]">{l.action}</td>
                  <td className="py-3 px-4 text-slate-600">
                    {l.entityType} {l.entityId}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Queried Code</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Result Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {verificationLogs.map((v) => (
                <tr key={v.id}>
                  <td className="py-3 px-4 tabular-nums text-slate-500">
                    {new Date(v.verifiedAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 font-mono-code font-semibold text-[#0B2545]">
                    {v.queriedCode}
                  </td>
                  <td className="py-3 px-4 uppercase text-slate-600">{v.source}</td>
                  <td className="py-3 px-4 font-semibold uppercase">
                    <span
                      className={
                        v.resultStatus === 'valid'
                          ? 'text-[#16A34A]'
                          : v.resultStatus === 'revoked'
                            ? 'text-[#8B1E2B]'
                            : 'text-amber-700'
                      }
                    >
                      {v.resultStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
