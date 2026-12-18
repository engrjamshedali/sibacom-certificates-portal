import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
} from 'recharts';
import { apiFetch } from '../../lib/api.ts';
import type { CertificateRecord, EventRecord } from '../../types.ts';

interface DashboardData {
  stats: {
    totalCertificates: number;
    totalParticipants: number;
    totalEvents: number;
    issuedThisMonth: number;
    validCertificates: number;
    revokedCertificates: number;
  };
  charts: {
    issuedOverTime: Array<{ month: string; valid: number; revoked: number }>;
    eventWise: Array<{ event: string; count: number }>;
    categoryWise: Array<{ category: string; count: number }>;
  };
  latestCertificates: CertificateRecord[];
  recentActions: Array<{
    id: number;
    actorEmail: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }>;
  recentVerifications: Array<{
    id: number;
    queriedCode: string;
    resultStatus: string;
    source: string;
    verifiedAt: string;
  }>;
  events: EventRecord[];
}

interface AdminDashboardPageProps {
  onNavigate: (path: string) => void;
}

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [eventId, setEventId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (eventId) params.set('eventId', eventId);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const res = await apiFetch<DashboardData>(`/api/admin/dashboard?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, fromDate, toDate]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
            Institutional Operations Overview
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time issuance metrics, event breakdowns, and verification audit feed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by event"
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700"
          >
            <option value="">All Events</option>
            {(data?.events ?? []).map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700"
          />
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700"
          />
          {(eventId || fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setEventId('');
                setFromDate('');
                setToDate('');
              }}
              className="px-3 py-2 text-xs font-semibold text-[#8B1E2B] hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 border border-red-200 bg-red-50 rounded-md text-sm text-red-800">
          {error}
        </div>
      )}

      {/* 6 KPI Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          { label: 'Total Issued', value: data?.stats.totalCertificates ?? 0, tone: 'text-[#0B2545]' },
          { label: 'Participants', value: data?.stats.totalParticipants ?? 0, tone: 'text-[#0B2545]' },
          { label: 'Events', value: data?.stats.totalEvents ?? 0, tone: 'text-[#0B2545]' },
          { label: 'Issued This Month', value: data?.stats.issuedThisMonth ?? 0, tone: 'text-[#B48A3E]' },
          { label: 'Valid Certificates', value: data?.stats.validCertificates ?? 0, tone: 'text-[#16A34A]' },
          { label: 'Revoked', value: data?.stats.revokedCertificates ?? 0, tone: 'text-[#8B1E2B]' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-slate-200 rounded-lg p-4"
          >
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div className={`mt-2 text-2xl font-bold tabular-nums ${kpi.tone}`}>
              {loading ? '—' : kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-[#0B2545] mb-4">
            Certificates Issued Over Time
          </h2>
          {loading ? (
            <div className="h-56 bg-slate-100 rounded animate-pulse" />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.charts.issuedOverTime ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="valid"
                    name="Valid"
                    stroke="#0B2545"
                    fill="#0B2545"
                    fillOpacity={0.15}
                  />
                  <Area
                    type="monotone"
                    dataKey="revoked"
                    name="Revoked"
                    stroke="#8B1E2B"
                    fill="#8B1E2B"
                    fillOpacity={0.15}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-[#0B2545] mb-4">
            Event-Wise Certificate Distribution
          </h2>
          {loading ? (
            <div className="h-56 bg-slate-100 rounded animate-pulse" />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.charts.eventWise ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="event" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Certificates" fill="#0B2545" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-[#0B2545] mb-4">
            Category Distribution
          </h2>
          {loading ? (
            <div className="h-56 bg-slate-100 rounded animate-pulse" />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.charts.categoryWise ?? []} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis dataKey="category" type="category" width={120} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Count" fill="#8B1E2B" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity Columns */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0B2545]">Latest Issued Certificates</h2>
            <button
              type="button"
              onClick={() => onNavigate('/admin/certificates')}
              className="text-xs font-semibold text-[#8B1E2B] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.latestCertificates ?? []).map((c) => (
              <div key={c.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {c.recipientName}
                  </div>
                  <div className="text-[11px] font-mono-code text-slate-500">
                    {c.certificateCode} · {c.issueDate}
                  </div>
                </div>
                <span
                  className={`text-[11px] font-semibold uppercase ${
                    c.status === 'valid' ? 'text-[#16A34A]' : 'text-[#8B1E2B]'
                  }`}
                >
                  {c.status}
                </span>
              </div>
            ))}
            {!loading && (data?.latestCertificates.length ?? 0) === 0 && (
              <div className="p-6 text-xs text-slate-500 text-center">No certificates issued yet.</div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0B2545]">Recent Admin Actions</h2>
            <button
              type="button"
              onClick={() => onNavigate('/admin/logs')}
              className="text-xs font-semibold text-[#8B1E2B] hover:underline cursor-pointer"
            >
              Logs
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.recentActions ?? []).map((a) => (
              <div key={a.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">{a.action}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {new Date(a.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                  {a.actorEmail} · {a.entityType} {a.entityId}
                </div>
              </div>
            ))}
            {!loading && (data?.recentActions.length ?? 0) === 0 && (
              <div className="p-6 text-xs text-slate-500 text-center">No recent administrative actions.</div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0B2545]">Recent Verification Checks</h2>
            <button
              type="button"
              onClick={() => onNavigate('/admin/logs')}
              className="text-xs font-semibold text-[#8B1E2B] hover:underline cursor-pointer"
            >
              Audit
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.recentVerifications ?? []).map((v) => (
              <div key={v.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-mono-code font-semibold text-[#0B2545] truncate">
                    {v.queriedCode}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    Source: {v.source} · {new Date(v.verifiedAt).toLocaleString()}
                  </div>
                </div>
                <span
                  className={`text-[11px] font-semibold uppercase ${
                    v.resultStatus === 'valid'
                      ? 'text-[#16A34A]'
                      : v.resultStatus === 'revoked'
                        ? 'text-[#8B1E2B]'
                        : 'text-amber-700'
                  }`}
                >
                  {v.resultStatus}
                </span>
              </div>
            ))}
            {!loading && (data?.recentVerifications.length ?? 0) === 0 && (
              <div className="p-6 text-xs text-slate-500 text-center">No verification logs recorded yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
