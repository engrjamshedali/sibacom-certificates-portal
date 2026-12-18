import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, Printer, ShieldCheck, XCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { PublicVerificationResponse } from '../../types.ts';
import { CertificatePreview } from '../CertificatePreview.tsx';

interface PublicCertificateViewPageProps {
  code: string;
  onNavigate: (path: string) => void;
}

export function PublicCertificateViewPage({
  code,
  onNavigate,
}: PublicCertificateViewPageProps) {
  const [data, setData] = useState<PublicVerificationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<PublicVerificationResponse>(
      `/api/public/verify/${encodeURIComponent(code)}?source=view`,
      {},
      false,
    )
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  const handleCopyUrl = () => {
    if (!data?.certificate) return;
    navigator.clipboard.writeText(
      `${window.location.origin}/verify/${encodeURIComponent(
        data.certificate.certificateCode,
      )}`,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-16">
        <div className="h-96 bg-slate-100 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (!data || !data.certificate) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center">
        <h1 className="font-editorial text-3xl font-bold text-[#0B2545]">
          Certificate Unavailable
        </h1>
        <p className="text-sm text-slate-600 mt-2">
          We could not find an issued certificate for ID{' '}
          <span className="font-mono-code font-semibold">{code}</span>.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/verify')}
          className="mt-6 px-5 py-2.5 bg-[#0B2545] text-white text-sm font-semibold rounded-md cursor-pointer"
        >
          Return to Verification Desk
        </button>
      </div>
    );
  }

  const cert = data.certificate;

  return (
    <div className="max-w-6xl mx-auto px-6 py-10">
      <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate(`/verify/${encodeURIComponent(cert.certificateCode)}`)}
            className="p-2 border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700 cursor-pointer"
            aria-label="Back to verification summary"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              {cert.status === 'valid' ? (
                <span className="flex items-center gap-1 text-[#16A34A]">
                  <ShieldCheck className="w-4 h-4" /> Verified Authentic Credential
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[#8B1E2B]">
                  <XCircle className="w-4 h-4" /> Revoked Credential
                </span>
              )}
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-mono-code text-slate-600">{cert.certificateCode}</span>
            </div>
            <h1 className="font-editorial text-2xl font-bold text-[#0B2545] mt-0.5">
              {cert.recipientName} — {cert.categoryName}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="px-3.5 py-2 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Link Copied' : 'Copy Verification Link'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>

          {cert.status === 'valid' && (
            <a
              href={`/api/public/certificates/${encodeURIComponent(cert.certificateCode)}/pdf`}
              className="px-4 py-2 bg-[#0B2545] text-white rounded-md text-xs font-semibold hover:bg-[#133866] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </a>
          )}
        </div>
      </div>

      <div className="mt-8 bg-slate-100 p-4 md:p-8 rounded-lg border border-slate-200 flex justify-center">
        <div className={cert.template.orientation === 'portrait' ? 'w-full max-w-xl' : 'w-full max-w-4xl'}>
          <CertificatePreview
            template={cert.template}
            status={cert.status}
            verificationUrl={cert.verificationUrl}
            data={{
              recipient_name: cert.recipientName,
              certificate_id: cert.certificateCode,
              event_name: cert.eventName,
              event_date: cert.eventDate,
              issue_date: cert.issueDate,
              certificate_type: cert.categoryName,
              organizer_name: cert.organizerName,
              designation: cert.designation,
            }}
          />
        </div>
      </div>
    </div>
  );
}
