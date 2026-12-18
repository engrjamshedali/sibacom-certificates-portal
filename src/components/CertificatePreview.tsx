import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { CertificateTemplate, TemplateElement } from '../types.ts';
import {
  interpolateTemplateText,
  type CertificateDataContext,
} from '../utils/certificateLogic.ts';

interface CertificatePreviewProps {
  template: CertificateTemplate;
  data: CertificateDataContext;
  verificationUrl: string;
  status?: 'valid' | 'revoked';
  selectedElementId?: string | null;
  interactive?: boolean;
  onSelectElement?: (id: string) => void;
  onMoveElement?: (id: string, nextX: number, nextY: number) => void;
}

export function CertificatePreview({
  template,
  data,
  verificationUrl,
  status = 'valid',
  selectedElementId = null,
  interactive = false,
  onSelectElement,
  onMoveElement,
}: CertificatePreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(verificationUrl || 'https://sibacom.iba-suk.edu.pk/verify', {
      width: 240,
      margin: 1,
      color: { dark: '#0B2545', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, [verificationUrl]);

  const handlePointerDown = (e: React.PointerEvent, el: TemplateElement) => {
    if (!interactive) return;
    e.stopPropagation();
    onSelectElement?.(el.id);
    setDraggingId(el.id);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      origX: el.x,
      origY: el.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent, el: TemplateElement) => {
    if (!interactive || draggingId !== el.id || !dragStartRef.current || !containerRef.current) {
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - dragStartRef.current.pointerX) / rect.width) * 100;
    const dyPct = ((e.clientY - dragStartRef.current.pointerY) / rect.height) * 100;
    const clampedX = Math.max(0, Math.min(95, Math.round((dragStartRef.current.origX + dxPct) * 10) / 10));
    const clampedY = Math.max(0, Math.min(95, Math.round((dragStartRef.current.origY + dyPct) * 10) / 10));
    onMoveElement?.(el.id, clampedX, clampedY);
  };

  const handlePointerUp = () => {
    setDraggingId(null);
    dragStartRef.current = null;
  };

  const isPortrait = template.orientation === 'portrait';
  const aspectRatio = isPortrait ? '794 / 1123' : '1123 / 794';

  const renderBackgroundLayer = () => {
    if (template.backgroundStyle === 'custom_image' && template.backgroundImageUrl) {
      return (
        <img
          src={template.backgroundImageUrl}
          alt="Certificate background"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
        />
      );
    }

    if (template.backgroundStyle === 'modern_navy_crimson') {
      return (
        <div className="absolute inset-0 bg-white pointer-events-none overflow-hidden">
          <svg
            viewBox="0 0 1123 794"
            preserveAspectRatio="none"
            className="w-full h-full"
            aria-hidden="true"
          >
            <polygon points="0,0 160,0 0,160" fill="#0B2545" />
            <polygon points="0,0 96,0 0,96" fill="#8B1E2B" />
            <polygon points="1123,0 963,0 1123,160" fill="#0B2545" />
            <polygon points="1123,0 1027,0 1123,96" fill="#8B1E2B" />
            <polygon points="0,794 160,794 0,634" fill="#0B2545" />
            <polygon points="0,794 96,794 0,698" fill="#8B1E2B" />
            <polygon points="1123,794 963,794 1123,634" fill="#0B2545" />
            <polygon points="1123,794 1027,794 1123,698" fill="#8B1E2B" />
            <rect
              x="32"
              y="32"
              width="1059"
              height="730"
              fill="none"
              stroke="#B48A3E"
              strokeWidth="2"
            />
          </svg>
        </div>
      );
    }

    if (template.backgroundStyle === 'senate_gold') {
      return (
        <div className="absolute inset-0 bg-[#FDFBF7] pointer-events-none">
          <div className="absolute inset-[2.6%] border-[3px] border-[#0B2545]" />
          <div className="absolute inset-[3.8%] border border-[#B48A3E]" />
          <div className="absolute inset-[4.8%] border border-[#8B1E2B]/50" />
        </div>
      );
    }

    return (
      <div className="absolute inset-0 bg-[#FAF8F2] pointer-events-none">
        <div className="absolute inset-[2.8%] border-[2.5px] border-[#0B2545]" />
        <div className="absolute inset-[3.8%] border border-[#B48A3E]" />
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      style={{ aspectRatio, containerType: 'inline-size' }}
      onClick={() => interactive && onSelectElement?.('')}
      className="print-certificate-sheet relative w-full overflow-hidden bg-white shadow-sm border border-slate-200 select-none"
      data-testid="certificate-preview-canvas"
    >
      {renderBackgroundLayer()}

      {template.elements.map((el) => {
        const isSelected = interactive && selectedElementId === el.id;
        const fontFamilyCss =
          el.fontFamily === 'serif'
            ? "'Cormorant Garamond', 'Playfair Display', Georgia, serif"
            : el.fontFamily === 'mono'
              ? "'JetBrains Mono', monospace"
              : "'Plus Jakarta Sans', sans-serif";

        return (
          <div
            key={el.id}
            onPointerDown={(e) => handlePointerDown(e, el)}
            onPointerMove={(e) => handlePointerMove(e, el)}
            onPointerUp={handlePointerUp}
            style={{
              left: `${el.x}%`,
              top: `${el.y}%`,
              width: `${el.width}%`,
              height: el.type === 'text' ? 'auto' : `${el.height ?? 12}%`,
              fontFamily: fontFamilyCss,
              fontSize: `clamp(7px, ${(el.fontSize / 1000) * 100}cqw, ${el.fontSize * 1.4}px)`,
              fontWeight: el.fontWeight,
              fontStyle: el.fontStyle || 'normal',
              color: el.color,
              textAlign: el.align,
              letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
              textTransform: el.uppercase ? 'uppercase' : undefined,
            }}
            className={`absolute transition-shadow ${
              interactive ? 'cursor-move hover:outline hover:outline-1 hover:outline-[#0B2545]/60' : ''
            } ${isSelected ? 'outline outline-2 outline-[#8B1E2B] bg-[#0B2545]/5 z-10' : ''}`}
          >
            {el.type === 'text' && (
              <div className="whitespace-pre-line leading-snug">
                {interpolateTemplateText(el.content, data)}
              </div>
            )}

            {el.type === 'qr' && (
              <div className="w-full h-full flex items-center justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR verification code for ${data.certificate_id}`}
                    className="max-w-full max-h-full aspect-square bg-white p-1 border border-slate-200"
                  />
                ) : (
                  <div className="w-12 h-12 bg-slate-100 border border-slate-300" />
                )}
              </div>
            )}

            {(el.type === 'logo' || el.type === 'event_logo') && (
              <div className="w-full h-full flex items-center justify-center">
                <img
                  src={
                    el.type === 'logo'
                      ? template.universityLogoUrl || el.content
                      : template.eventLogoUrl || el.content
                  }
                  alt={el.label}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain"
                />
              </div>
            )}

            {el.type === 'signature' && (
              <div className="w-full h-full flex flex-col items-center justify-end">
                {template.signatureImageUrl ? (
                  <img
                    src={template.signatureImageUrl}
                    alt="Authorized signature"
                    referrerPolicy="no-referrer"
                    className="max-h-[52%] object-contain mb-1"
                  />
                ) : (
                  <svg
                    viewBox="0 0 180 42"
                    className="w-[70%] h-[42%] text-[#0B2545]"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 30 C35 6, 62 38, 86 18 C108 2, 134 34, 166 15"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
                <div className="w-full border-t border-slate-500 pt-1 text-[10px] leading-tight whitespace-pre-line">
                  {interpolateTemplateText(el.content, data)}
                </div>
              </div>
            )}

            {el.type === 'seal' && (
              <div className="w-full h-full flex items-center justify-center">
                {template.sealImageUrl ? (
                  <img
                    src={template.sealImageUrl}
                    alt="Institutional seal"
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <div className="aspect-square h-full max-h-24 rounded-full border-2 border-[#B48A3E] flex items-center justify-center p-1 bg-white/70">
                    <div className="w-full h-full rounded-full border border-[#0B2545] flex flex-col items-center justify-center text-center px-1">
                      <span className="text-[7px] font-bold tracking-wider text-[#0B2545] leading-tight">
                        SIBACOM
                      </span>
                      <span className="text-[6px] tracking-widest text-[#8B1E2B] leading-tight">
                        VERIFIED
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {status === 'revoked' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="-rotate-12 border-4 border-[#8B1E2B]/50 px-8 py-2 text-3xl md:text-5xl font-bold tracking-[0.25em] text-[#8B1E2B]/40 uppercase">
            Revoked
          </div>
        </div>
      )}
    </div>
  );
}
