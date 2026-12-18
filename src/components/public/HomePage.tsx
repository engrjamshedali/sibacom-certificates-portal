import React, { useEffect, useState } from 'react';
import { ArrowRight, Search, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';

export interface PublicOverviewData {
  settings: {
    institutionName: string;
    portalName: string;
    universityLogoUrl: string;
    sibacomLogoUrl: string;
    portalIntro: string;
    contactEmail: string;
    showRecentPublic: boolean;
  };
  stats: {
    certificatesIssued: number;
    participantsCount: number;
    eventsCount: number;
  };
  recentCertificates: Array<{
    certificateCode: string;
    recipientName: string;
    eventName: string;
    categoryName: string;
    issueDate: string;
  }>;
  activeEvents: Array<{
    id: number;
    name: string;
    eventDate: string;
    venue: string;
    status: string;
  }>;
}

interface HomePageProps {
  onNavigate: (path: string) => void;
  onOverviewLoaded?: (overview: PublicOverviewData) => void;
}

export function HomePage({ onNavigate, onOverviewLoaded }: HomePageProps) {
  const [overview, setOverview] = useState<PublicOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchCode, setSearchCode] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<PublicOverviewData>('/api/public/overview', {}, false)
      .then((data) => {
        if (!active) return;
        setOverview(data);
        onOverviewLoaded?.(data);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load portal data');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onOverviewLoaded]);

  const handleQuickVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchCode.trim().toUpperCase();
    if (!cleaned) {
      onNavigate('/verify');
      return;
    }
    onNavigate(`/verify/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div>
      {/* Institutional Hero Split */}
      <section className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <div className="flex items-center gap-3 mb-5">
              <img
                src={
                  overview?.settings.universityLogoUrl ||
                  '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg'
                }
                alt="Sukkur IBA University Crest"
                referrerPolicy="no-referrer"
                className="w-11 h-11 object-contain border border-slate-200 rounded-md p-1 bg-white"
              />
              <div className="text-xs tracking-widest uppercase text-slate-600 font-semibold">
                Sukkur IBA University · Office of SiBACom
              </div>
            </div>

            <h1
              style={{ textWrap: 'balance' }}
              className="font-editorial text-4xl lg:text-5xl font-bold text-[#0B2545] tracking-tight leading-[1.12] max-w-2xl"
            >
              Official Academic Certificate Registry &amp; Online Verification
            </h1>

            <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-xl">
              {overview?.settings.portalIntro ||
                'Verify the authenticity of symposium, workshop, competition, and leadership credentials issued by SiBACom at Sukkur IBA University.'}
            </p>

            {/* Primary Focal Anchor: Direct Verification Form */}
            <form
              onSubmit={handleQuickVerify}
              className="mt-8 p-2 bg-slate-50 border border-slate-200 rounded-lg max-w-xl flex flex-col sm:flex-row gap-2"
            >
              <label htmlFor="hero-verify-input" className="sr-only">
                Certificate ID
              </label>
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="hero-verify-input"
                  type="text"
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value)}
                  placeholder="Enter Certificate ID (e.g. SBC-2026-PART-0001)"
                  className="w-full pl-10 pr-3 py-2.5 text-sm bg-white border border-slate-200 rounded-md font-mono-code text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#0B2545] text-white text-sm font-semibold rounded-md hover:bg-[#133866] transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Verify Certificate
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span>Sample IDs:</span>
              <button
                type="button"
                onClick={() => onNavigate('/verify/SBC-2026-PART-0001')}
                className="font-mono-code text-[#0B2545] underline underline-offset-4 hover:text-[#8B1E2B] cursor-pointer"
              >
                SBC-2026-PART-0001
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigate('/verify/SBC-CMP26-WIN-0001')}
                className="font-mono-code text-[#0B2545] underline underline-offset-4 hover:text-[#8B1E2B] cursor-pointer"
              >
                SBC-CMP26-WIN-0001
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigate('/verify')}
                className="text-slate-600 hover:text-[#0B2545] font-medium cursor-pointer"
              >
                Scan QR Code
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigate('/download')}
                className="text-[#8B1E2B] hover:underline font-semibold cursor-pointer"
              >
                Download by Name / Reg ID
              </button>
            </div>
          </div>

          {/* Right Split Visual: Campus Architecture */}
          <div className="lg:col-span-5 flex">
            <div className="relative w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100 min-h-[280px]">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_campus_ceremony_1797449267634.jpg"
                  alt="Sukkur IBA University academic courtyard"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-slate-100">
                  <ShieldCheck className="w-10 h-10 text-[#0B2545] mb-3" />
                  <p className="font-editorial text-xl font-semibold text-[#0B2545]">
                    Sukkur IBA University
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Merit · Quality · Excellence
                  </p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B2545]/90 via-[#0B2545]/45 to-transparent p-5 text-white">
                <p className="text-xs tracking-widest uppercase text-amber-200 font-semibold">
                  Sukkur IBA University
                </p>
                <p className="font-editorial text-lg font-medium mt-0.5">
                  Cryptographically Indexed Academic Credentials
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Registry Metrics Strip */}
      <section className="border-b border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-6 py-10 grid grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <div className="text-xs font-medium text-slate-500">Valid Certificates Issued</div>
            <div className="mt-1.5 text-3xl font-bold text-[#0B2545] tabular-nums">
              {loading ? (
                <span className="inline-block h-8 w-14 rounded bg-slate-200 animate-pulse align-middle" />
              ) : (
                overview?.stats.certificatesIssued ?? 0
              )}
            </div>
            <div className="text-xs text-slate-500 mt-1">Active verified records</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Registered Participants</div>
            <div className="mt-1.5 text-3xl font-bold text-[#0B2545] tabular-nums">
              {loading ? (
                <span className="inline-block h-8 w-14 rounded bg-slate-200 animate-pulse align-middle" />
              ) : (
                overview?.stats.participantsCount ?? 0
              )}
            </div>
            <div className="text-xs text-slate-500 mt-1">Delegates, speakers &amp; winners</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">SiBACom Events</div>
            <div className="mt-1.5 text-3xl font-bold text-[#0B2545] tabular-nums">
              {loading ? (
                <span className="inline-block h-8 w-14 rounded bg-slate-200 animate-pulse align-middle" />
              ) : (
                overview?.stats.eventsCount ?? 0
              )}
            </div>
            <div className="text-xs text-slate-500 mt-1">Symposiums &amp; workshops</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Verification Authority</div>
            <div className="mt-1.5 text-3xl font-bold text-[#8B1E2B] tabular-nums">100%</div>
            <div className="text-xs text-slate-500 mt-1">Server-backed QR registry</div>
          </div>
        </div>
      </section>

      {error && (
        <div className="max-w-7xl mx-auto px-6 pt-8">
          <div className="p-4 border border-red-200 bg-red-50 text-red-800 text-sm rounded-md">
            {error}
          </div>
        </div>
      )}

      {/* Active Events & Recent Verified Certificates */}
      <section className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5">
          <h2 className="font-editorial text-2xl font-bold text-[#0B2545]">
            SiBACom Academic Programs
          </h2>
          <p className="text-sm text-slate-600 mt-2">
            Credentials are issued per verified event track under Sukkur IBA University academic oversight.
          </p>

          <div className="mt-6 divide-y divide-slate-200 border-t border-b border-slate-200">
            {(overview?.activeEvents ?? []).map((ev) => (
              <div key={ev.id} className="py-4">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="text-base font-semibold text-slate-900">{ev.name}</h3>
                  <span className="text-xs font-mono-code text-slate-500 shrink-0 tabular-nums">
                    {ev.eventDate}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500 flex items-center gap-2">
                  <span>{ev.venue}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{ev.status}</span>
                </div>
              </div>
            ))}
            {!loading && (overview?.activeEvents.length ?? 0) === 0 && (
              <div className="py-6 text-sm text-slate-500">No events published yet.</div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="font-editorial text-2xl font-bold text-[#0B2545]">
                Recently Issued Public Credentials
              </h2>
              <p className="text-sm text-slate-600 mt-2">
                Public honor ledger excluding private contact or registration identifiers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/verify')}
              className="text-xs font-semibold text-[#0B2545] hover:text-[#8B1E2B] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Verifier <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-6 border border-slate-200 rounded-lg overflow-hidden bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Certificate ID</th>
                  <th className="py-3 px-4">Recipient</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Event &amp; Category</th>
                  <th className="py-3 px-4 text-right">Verify</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {(overview?.recentCertificates ?? []).map((cert) => (
                  <tr key={cert.certificateCode} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono-code text-xs font-medium text-[#0B2545] whitespace-nowrap">
                      {cert.certificateCode}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {cert.recipientName}
                      <div className="sm:hidden text-xs text-slate-500 mt-0.5">
                        {cert.eventName} · {cert.categoryName}
                      </div>
                    </td>
                    <td className="py-3 px-4 hidden sm:table-cell text-xs text-slate-600">
                      <div>{cert.eventName}</div>
                      <div className="text-slate-500">
                        {cert.categoryName} · {cert.issueDate}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(`/verify/${encodeURIComponent(cert.certificateCode)}`)
                        }
                        className="text-xs font-semibold text-[#8B1E2B] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && (overview?.recentCertificates.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 px-4 text-center text-sm text-slate-500">
                      Public ledger listing is currently hidden or empty. Use Certificate ID lookup to verify a credential.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Bottom CTA Strip */}
      <section className="border-t border-slate-200 bg-[#0B2545] text-white">
        <div className="max-w-7xl mx-auto px-6 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <h2 className="font-editorial text-2xl lg:text-3xl font-bold text-white">
              Need to authenticate an academic credential?
            </h2>
            <p className="text-sm text-slate-300 mt-1.5 max-w-xl">
              Employers, academic institutions, and third parties can verify any SiBACom certificate in seconds using its ID or printed QR code.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/download')}
              className="px-5 py-3 border border-slate-400/50 text-white text-sm font-semibold rounded-md hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
            >
              Student PDF Download
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/verify')}
              className="px-6 py-3 bg-[#B48A3E] text-[#0B2545] text-sm font-bold rounded-md hover:bg-[#c89d4e] transition-colors whitespace-nowrap cursor-pointer"
            >
              Go to Verification Desk
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
