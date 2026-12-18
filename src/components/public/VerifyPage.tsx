import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  QrCode,
  Search,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { PublicVerificationResponse } from '../../types.ts';

interface VerifyPageProps {
  initialCode?: string;
  onNavigate: (path: string) => void;
}

export function VerifyPage({ initialCode = '', onNavigate }: VerifyPageProps) {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicVerificationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMessage, setScannerMessage] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const runVerify = async (rawCode: string, source = 'web') => {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<PublicVerificationResponse>(
        `/api/public/verify/${encodeURIComponent(cleaned)}?source=${encodeURIComponent(source)}`,
        {},
        false,
      );
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification check failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setCodeInput(initialCode);
      const urlParams = new URLSearchParams(window.location.search);
      const src = urlParams.get('source') || 'web';
      runVerify(initialCode, src);
    } else {
      setResult(null);
    }
  }, [initialCode]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const extractCodeFromQrText = (qrText: string): string => {
    try {
      const url = new URL(qrText);
      const parts = url.pathname.split('/').filter(Boolean);
      const verifyIdx = parts.indexOf('verify');
      if (verifyIdx >= 0 && parts[verifyIdx + 1]) {
        return decodeURIComponent(parts[verifyIdx + 1]);
      }
    } catch {
      // plain certificate ID string
    }
    return qrText.trim();
  };

  const startQrScanner = async () => {
    setScannerMessage(null);
    setScannerOpen(true);

    if (!('BarcodeDetector' in window)) {
      setScannerMessage(
        'Camera QR decoding is unavailable in this browser. Upload a QR image below or enter the Certificate ID directly.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
      const scanLoop = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0 && codes[0].rawValue) {
            const extracted = extractCodeFromQrText(codes[0].rawValue);
            stopCamera();
            setCodeInput(extracted);
            onNavigate(`/verify/${encodeURIComponent(extracted)}?source=qr`);
            return;
          }
        } catch {
          // continue scanning
        }
        if (streamRef.current) {
          requestAnimationFrame(scanLoop);
        }
      };
      requestAnimationFrame(scanLoop);
    } catch {
      setScannerMessage(
        'Camera access was declined or unavailable. You can upload a QR image or type the Certificate ID.',
      );
    }
  };

  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScannerMessage(null);
    if (!('BarcodeDetector' in window)) {
      setScannerMessage(
        'Browser QR image decoding is unavailable here. Please enter the printed Certificate ID directly.',
      );
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
      const codes = await detector.detect(bitmap);
      if (codes.length > 0 && codes[0].rawValue) {
        const extracted = extractCodeFromQrText(codes[0].rawValue);
        stopCamera();
        setCodeInput(extracted);
        onNavigate(`/verify/${encodeURIComponent(extracted)}?source=qr`);
      } else {
        setScannerMessage('No QR code was detected in the uploaded image.');
      }
    } catch {
      setScannerMessage('Could not decode the uploaded QR image.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;
    onNavigate(`/verify/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-12 lg:py-16">
      <div className="border-b border-slate-200 pb-8">
        <div className="text-xs tracking-widest uppercase font-semibold text-[#8B1E2B]">
          Sukkur IBA University · Credential Verification Desk
        </div>
        <h1 className="font-editorial text-3xl lg:text-4xl font-bold text-[#0B2545] mt-2">
          Verify a SiBACom Certificate
        </h1>
        <p className="text-sm text-slate-600 mt-2 max-w-2xl">
          Every authentic certificate issued by SiBACom is registered in our central university database. Enter the Certificate ID printed on the document or scan its QR code to confirm status.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="verify-code-input" className="sr-only">
              Certificate ID
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="verify-code-input"
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="e.g. SBC-2026-PART-0001"
              className="w-full pl-10 pr-4 py-3 text-sm bg-white border border-slate-300 rounded-md font-mono-code text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 bg-[#0B2545] text-white text-sm font-semibold rounded-md hover:bg-[#133866] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Checking Registry...' : 'Verify Status'}
          </button>
          <button
            type="button"
            onClick={() => (scannerOpen ? stopCamera() : startQrScanner())}
            className="px-4 py-3 border border-slate-300 text-slate-700 text-sm font-semibold rounded-md hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            {scannerOpen ? 'Close Scanner' : 'Scan QR'}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
          <span>Quick checks:</span>
          <button
            type="button"
            onClick={() => onNavigate('/verify/SBC-2026-PART-0001')}
            className="font-mono-code text-[#0B2545] hover:underline cursor-pointer"
          >
            SBC-2026-PART-0001 (Valid)
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onNavigate('/verify/SBC-2026-VOL-0001')}
            className="font-mono-code text-[#8B1E2B] hover:underline cursor-pointer"
          >
            SBC-2026-VOL-0001 (Revoked)
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onNavigate('/download')}
            className="text-[#0B2545] font-semibold hover:underline cursor-pointer"
          >
            Find &amp; Download by Name / Reg ID
          </button>
        </div>
      </div>

      {/* Optional QR Scanner Drawer */}
      {scannerOpen && (
        <div className="mt-8 p-6 border border-slate-200 rounded-lg bg-slate-50">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0B2545]">
              <QrCode className="w-4 h-4" />
              QR Code Scanner
            </div>
            <button
              type="button"
              onClick={stopCamera}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Close
            </button>
          </div>
          <video
            ref={videoRef}
            className="w-full max-w-md mx-auto rounded-md bg-slate-900 aspect-video object-cover"
            muted
            playsInline
          />
          {scannerMessage && (
            <p className="mt-3 text-xs text-slate-600 text-center">{scannerMessage}</p>
          )}
          <div className="mt-4 flex justify-center">
            <label className="px-4 py-2 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
              Upload QR Image Instead
              <input
                type="file"
                accept="image/*"
                onChange={handleQrImageUpload}
                className="sr-only"
              />
            </label>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-8 p-4 border border-red-200 bg-red-50 rounded-md text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Verification Result Section */}
      {result && (
        <div className="mt-8" data-testid="verification-result-panel">
          {result.status === 'valid' && result.certificate && (
            <div className="border border-emerald-200 rounded-lg overflow-hidden bg-white">
              <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[#16A34A] shrink-0" />
                  <div>
                    <div className="text-base font-bold text-emerald-950">
                      Valid &amp; Authentic Certificate
                    </div>
                    <div className="text-xs text-emerald-800">
                      Verified against Sukkur IBA University registry at{' '}
                      <span className="tabular-nums">
                        {new Date(result.verifiedAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                  Status: Valid
                </span>
              </div>

              <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
                <dl className="md:col-span-8 divide-y divide-slate-100 text-sm">
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Recipient Name</dt>
                    <dd className="col-span-2 font-semibold text-slate-900">
                      {result.certificate.recipientName}
                    </dd>
                  </div>
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Certificate ID</dt>
                    <dd className="col-span-2 font-mono-code font-semibold text-[#0B2545]">
                      {result.certificate.certificateCode}
                    </dd>
                  </div>
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Event Name</dt>
                    <dd className="col-span-2 text-slate-900">
                      {result.certificate.eventName}
                    </dd>
                  </div>
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Category</dt>
                    <dd className="col-span-2 text-slate-900">
                      {result.certificate.categoryName}
                    </dd>
                  </div>
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Designation</dt>
                    <dd className="col-span-2 text-slate-900">
                      {result.certificate.designation}
                    </dd>
                  </div>
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Issue Date</dt>
                    <dd className="col-span-2 tabular-nums text-slate-900">
                      {result.certificate.issueDate}
                    </dd>
                  </div>
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Issuing Organization</dt>
                    <dd className="col-span-2 text-slate-900">
                      {result.certificate.organizerName}
                    </dd>
                  </div>
                </dl>

                <div className="md:col-span-4 flex flex-col items-center text-center p-5 bg-slate-50 border border-slate-200 rounded-md">
                  <img
                    src={`/api/public/certificates/${encodeURIComponent(
                      result.certificate.certificateCode,
                    )}/qr`}
                    alt={`QR code for ${result.certificate.certificateCode}`}
                    className="w-36 h-36 bg-white p-2 border border-slate-200 rounded"
                  />
                  <p className="text-xs text-slate-500 mt-3">
                    Official QR Verification Seal
                  </p>

                  <div className="mt-5 w-full space-y-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(
                          `/certificate/${encodeURIComponent(
                            result.certificate!.certificateCode,
                          )}`,
                        )
                      }
                      className="w-full px-4 py-2.5 bg-[#0B2545] text-white text-xs font-semibold rounded-md hover:bg-[#133866] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View Certificate
                    </button>
                    <a
                      href={`/api/public/certificates/${encodeURIComponent(
                        result.certificate.certificateCode,
                      )}/pdf`}
                      className="w-full px-4 py-2.5 border border-slate-300 bg-white text-slate-800 text-xs font-semibold rounded-md hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Official PDF
                    </a>
                  </div>
                </div>
              </div>
            </div>
          )}

          {result.status === 'revoked' && result.certificate && (
            <div className="border border-red-200 rounded-lg overflow-hidden bg-white">
              <div className="bg-red-50 border-b border-red-200 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <XCircle className="w-6 h-6 text-[#8B1E2B] shrink-0" />
                  <div>
                    <div className="text-base font-bold text-red-950">
                      Certificate Revoked
                    </div>
                    <div className="text-xs text-red-800">
                      This credential is no longer valid and has been revoked by institutional administration.
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#8B1E2B]">
                  Status: Revoked
                </span>
              </div>

              <div className="p-6">
                <div className="p-4 bg-red-50/70 border border-red-200 rounded-md mb-6 text-sm text-red-900">
                  <span className="font-semibold">Revocation Reason: </span>
                  {result.certificate.revocationReason || 'Revoked by administrator'}
                </div>

                <dl className="divide-y divide-slate-100 text-sm">
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Certificate ID</dt>
                    <dd className="col-span-2 font-mono-code font-semibold text-slate-900">
                      {result.certificate.certificateCode}
                    </dd>
                  </div>
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Recipient Name</dt>
                    <dd className="col-span-2 text-slate-900">
                      {result.certificate.recipientName}
                    </dd>
                  </div>
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Event</dt>
                    <dd className="col-span-2 text-slate-900">
                      {result.certificate.eventName} · {result.certificate.categoryName}
                    </dd>
                  </div>
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Original Issue Date</dt>
                    <dd className="col-span-2 tabular-nums text-slate-900">
                      {result.certificate.issueDate}
                    </dd>
                  </div>
                  <div className="py-3 grid grid-cols-3 gap-4">
                    <dt className="text-slate-500 font-medium">Issuing Organization</dt>
                    <dd className="col-span-2 text-slate-900">
                      {result.certificate.organizerName}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}

          {result.status === 'not_found' && (
            <div className="border border-amber-200 rounded-lg bg-amber-50/50 p-6 flex items-start gap-4">
              <AlertTriangle className="w-6 h-6 text-[#D97706] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Certificate Not Found
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  No certificate matching{' '}
                  <span className="font-mono-code font-semibold text-slate-900">
                    {result.queriedCode}
                  </span>{' '}
                  exists in the Sukkur IBA University SiBACom registry. Please verify the exact alphanumeric code printed on the certificate.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
