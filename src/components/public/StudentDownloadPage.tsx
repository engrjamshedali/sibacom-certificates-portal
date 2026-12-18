import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSearch,
  Hash,
  Search,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { StudentCertificateLookupResponse, StudentCertificateMatch } from '../../types.ts';

interface StudentDownloadPageProps {
  onNavigate: (path: string) => void;
}

export function StudentDownloadPage({ onNavigate }: StudentDownloadPageProps) {
  const [nameInput, setNameInput] = useState('');
  const [identifierInput, setIdentifierInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<StudentCertificateMatch[] | null>(null);
  const [lastQuerySummary, setLastQuerySummary] = useState('');

  const runSearch = async (rawName: string, rawIdentifier: string) => {
    const trimmedName = rawName.trim();
    const trimmedId = rawIdentifier.trim();

    if (!trimmedName && !trimmedId) {
      setError('Enter your Full Name, Registration ID, or Participant ID to find your certificate.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (trimmedName) params.set('name', trimmedName);
      if (trimmedId) params.set('identifier', trimmedId);

      const res = await apiFetch<StudentCertificateLookupResponse>(
        `/api/public/student-certificates?${params.toString()}`,
        {},
        false,
      );
      setResults(res.results);
      const parts: string[] = [];
      if (trimmedName) parts.push(`Name: "${trimmedName}"`);
      if (trimmedId) parts.push(`ID: "${trimmedId}"`);
      setLastQuerySummary(parts.join(' · '));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search certificates right now.');
      setResults(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qName = params.get('name') || '';
    const qId = params.get('identifier') || params.get('regId') || params.get('participantId') || '';
    if (qName || qId) {
      setNameInput(qName);
      setIdentifierInput(qId);
      runSearch(qName, qId);
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(nameInput, identifierInput);
  };

  const handleQuickExample = (name: string, identifier: string) => {
    setNameInput(name);
    setIdentifierInput(identifier);
    runSearch(name, identifier);
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-12 lg:py-16">
      <div className="border-b border-slate-200 pb-8">
        <div className="text-xs tracking-widest uppercase font-semibold text-[#8B1E2B]">
          Sukkur IBA University · Student Credential Desk
        </div>
        <h1 className="font-editorial text-3xl lg:text-4xl font-bold text-[#0B2545] mt-2">
          Download Student Certificate (PDF)
        </h1>
        <p className="text-sm text-slate-600 mt-2 max-w-2xl">
          Retrieve and download your official SiBACom certificate in PDF format using your{' '}
          <span className="font-semibold text-slate-800">Full Name</span>,{' '}
          <span className="font-semibold text-slate-800">Registration ID</span>, or{' '}
          <span className="font-semibold text-slate-800">Participant ID</span>.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-6 p-5 bg-slate-50 border border-slate-200 rounded-lg space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="student-name-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Student Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="student-name-input"
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="e.g. Ayesha Siddiqui"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="student-identifier-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Registration ID or Participant ID
              </label>
              <div className="relative">
                <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="student-identifier-input"
                  type="text"
                  value={identifierInput}
                  onChange={(e) => setIdentifierInput(e.target.value)}
                  placeholder="e.g. SIBA-2026-0142 or 1"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md font-mono-code text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500">
              Enter either field or both together to narrow down matching records.
            </p>
            <div className="flex items-center gap-2.5 shrink-0">
              {(nameInput || identifierInput || results !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setNameInput('');
                    setIdentifierInput('');
                    setResults(null);
                    setError(null);
                  }}
                  className="px-4 py-2.5 border border-slate-300 bg-white text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 bg-[#0B2545] text-white text-sm font-semibold rounded-md hover:bg-[#133866] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Search className="w-4 h-4" />
                {loading ? 'Searching Registry...' : 'Find My Certificate'}
              </button>
            </div>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500">
          <span>Quick examples:</span>
          <button
            type="button"
            onClick={() => handleQuickExample('Ayesha Siddiqui', '')}
            className="text-[#0B2545] hover:underline font-medium cursor-pointer"
          >
            Ayesha Siddiqui (Name)
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => handleQuickExample('', 'SIBA-2026-0188')}
            className="font-mono-code text-[#0B2545] hover:underline cursor-pointer"
          >
            SIBA-2026-0188 (Reg ID)
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => handleQuickExample('', '1')}
            className="font-mono-code text-[#0B2545] hover:underline cursor-pointer"
          >
            Participant ID #1
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onNavigate('/verify')}
            className="text-slate-600 hover:text-[#0B2545] font-medium cursor-pointer"
          >
            Verify by Certificate ID
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-8 p-4 border border-red-200 bg-red-50 rounded-md text-sm text-red-800 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {results !== null && (
        <div className="mt-8 space-y-4" data-testid="student-lookup-results">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="font-editorial text-xl font-bold text-[#0B2545]">
              Matching Credentials ({results.length})
            </h2>
            {lastQuerySummary && (
              <span className="text-xs text-slate-500 font-mono-code">{lastQuerySummary}</span>
            )}
          </div>

          {results.length === 0 ? (
            <div className="border border-slate-200 rounded-lg bg-slate-50/70 p-8 text-center">
              <FileSearch className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-slate-900">
                No Matching Certificates Found
              </h3>
              <p className="text-sm text-slate-600 mt-1 max-w-lg mx-auto">
                No issued certificate matched your search. Confirm the spelling of your full name or check your exact Registration ID or Participant ID.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {results.map((cert) => (
                <div
                  key={cert.certificateCode}
                  className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      {cert.status === 'valid' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#16A34A]">
                          <CheckCircle2 className="w-4 h-4" />
                          Valid Credential
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#8B1E2B]">
                          <XCircle className="w-4 h-4" />
                          Revoked Credential
                        </span>
                      )}
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono-code font-semibold text-[#0B2545]">
                        {cert.certificateCode}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-slate-500 tabular-nums">Issued {cert.issueDate}</span>
                    </div>

                    <h3 className="font-editorial text-2xl font-bold text-slate-900 truncate">
                      {cert.recipientName}
                    </h3>

                    <div className="text-sm text-slate-700">
                      <span className="font-medium">{cert.categoryName}</span>
                      <span className="text-slate-400 mx-2">·</span>
                      <span>{cert.eventName}</span>
                      {cert.designation && (
                        <>
                          <span className="text-slate-400 mx-2">·</span>
                          <span className="text-slate-600">{cert.designation}</span>
                        </>
                      )}
                    </div>

                    {cert.status === 'revoked' && cert.revocationReason && (
                      <p className="text-xs text-[#8B1E2B] pt-1">
                        Revocation Reason: {cert.revocationReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(`/verify/${encodeURIComponent(cert.certificateCode)}`)
                      }
                      className="px-3.5 py-2 border border-slate-300 bg-white text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Verify
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(`/certificate/${encodeURIComponent(cert.certificateCode)}`)
                      }
                      className="px-3.5 py-2 border border-slate-300 bg-white text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View Certificate
                    </button>

                    {cert.status === 'valid' && cert.pdfUrl && (
                      <a
                        href={cert.pdfUrl}
                        download={`${cert.certificateCode}.pdf`}
                        className="px-4 py-2 bg-[#0B2545] text-white text-xs font-semibold rounded-md hover:bg-[#133866] transition-colors flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download PDF
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
