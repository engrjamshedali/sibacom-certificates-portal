import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import * as archiverNs from 'archiver';
import type { CertificateTemplateRow } from './types.ts';
import type { TemplateElement } from '../db/schema.ts';
import {
  interpolateTemplateText,
  type CertificateDataContext,
} from '../utils/certificateLogic.ts';

export interface PrintableCertificateRecord {
  certificateCode: string;
  recipientName: string;
  eventName: string;
  eventDate: string;
  issueDate: string;
  categoryName: string;
  organizerName: string;
  designation: string;
  verificationUrl: string;
  status: string;
  template: CertificateTemplateRow;
}

const PUBLIC_ROOT = path.resolve(process.cwd());

function resolveSafeLocalAsset(assetUrl: string | null | undefined): Buffer | null {
  if (!assetUrl) return null;

  if (assetUrl.startsWith('data:image/')) {
    const commaIndex = assetUrl.indexOf(',');
    if (commaIndex === -1) return null;
    const base64Data = assetUrl.slice(commaIndex + 1);
    try {
      return Buffer.from(base64Data, 'base64');
    } catch {
      return null;
    }
  }

  if (assetUrl.startsWith('/src/assets/')) {
    const candidate = path.resolve(PUBLIC_ROOT, `.${assetUrl}`);
    if (
      candidate.startsWith(path.join(PUBLIC_ROOT, 'src', 'assets') + path.sep) &&
      fs.existsSync(candidate)
    ) {
      return fs.readFileSync(candidate);
    }
  }

  return null;
}

function mapPdfFont(
  family: TemplateElement['fontFamily'],
  weight: TemplateElement['fontWeight'],
  style?: TemplateElement['fontStyle'],
): string {
  const isBold = weight === '600' || weight === '700';
  const isItalic = style === 'italic';

  if (family === 'serif') {
    if (isBold && isItalic) return 'Times-BoldItalic';
    if (isBold) return 'Times-Bold';
    if (isItalic) return 'Times-Italic';
    return 'Times-Roman';
  }
  if (family === 'mono') {
    if (isBold) return 'Courier-Bold';
    return 'Courier';
  }
  if (isBold && isItalic) return 'Helvetica-BoldOblique';
  if (isBold) return 'Helvetica-Bold';
  if (isItalic) return 'Helvetica-Oblique';
  return 'Helvetica';
}

function drawVectorBackground(
  doc: PDFKit.PDFDocument,
  pageWidth: number,
  pageHeight: number,
  style: string,
  customBgBuffer: Buffer | null,
) {
  if (customBgBuffer && style === 'custom_image') {
    try {
      doc.image(customBgBuffer, 0, 0, { width: pageWidth, height: pageHeight });
      return;
    } catch {
      // Fall through to clean vector frame if custom image fails to decode
    }
  }

  if (style === 'modern_navy_crimson') {
    doc.rect(0, 0, pageWidth, pageHeight).fill('#FFFFFF');
    // Subtle corner geometric triangles in Navy, Crimson, and Gold
    doc.save();
    doc.polygon([0, 0], [120, 0], [0, 120]).fill('#0B2545');
    doc.polygon([0, 0], [72, 0], [0, 72]).fill('#8B1E2B');
    doc.polygon([pageWidth, 0], [pageWidth - 120, 0], [pageWidth, 120]).fill('#0B2545');
    doc.polygon([pageWidth, 0], [pageWidth - 72, 0], [pageWidth, 72]).fill('#8B1E2B');

    doc.polygon([0, pageHeight], [120, pageHeight], [0, pageHeight - 120]).fill('#0B2545');
    doc.polygon([0, pageHeight], [72, pageHeight], [0, pageHeight - 72]).fill('#8B1E2B');
    doc
      .polygon(
        [pageWidth, pageHeight],
        [pageWidth - 120, pageHeight],
        [pageWidth, pageHeight - 120],
      )
      .fill('#0B2545');
    doc
      .polygon(
        [pageWidth, pageHeight],
        [pageWidth - 72, pageHeight],
        [pageWidth, pageHeight - 72],
      )
      .fill('#8B1E2B');

    doc
      .rect(24, 24, pageWidth - 48, pageHeight - 48)
      .lineWidth(1.5)
      .strokeColor('#B48A3E')
      .stroke();
    doc.restore();
    return;
  }

  if (style === 'senate_gold') {
    doc.rect(0, 0, pageWidth, pageHeight).fill('#FDFBF7');
    doc
      .rect(22, 22, pageWidth - 44, pageHeight - 44)
      .lineWidth(2.5)
      .strokeColor('#0B2545')
      .stroke();
    doc
      .rect(30, 30, pageWidth - 60, pageHeight - 60)
      .lineWidth(1)
      .strokeColor('#B48A3E')
      .stroke();
    doc
      .rect(36, 36, pageWidth - 72, pageHeight - 72)
      .lineWidth(0.5)
      .strokeColor('#8B1E2B')
      .stroke();
    return;
  }

  // Default: classic_ivory
  doc.rect(0, 0, pageWidth, pageHeight).fill('#FAF8F2');
  doc
    .rect(24, 24, pageWidth - 48, pageHeight - 48)
    .lineWidth(2)
    .strokeColor('#0B2545')
    .stroke();
  doc
    .rect(31, 31, pageWidth - 62, pageHeight - 62)
    .lineWidth(1)
    .strokeColor('#B48A3E')
    .stroke();
}

export async function renderCertificateToPdfStream(
  doc: PDFKit.PDFDocument,
  cert: PrintableCertificateRecord,
  isFirstPage: boolean,
) {
  const isPortrait = cert.template.orientation === 'portrait';
  const pageWidth = isPortrait ? 595.28 : 841.89;
  const pageHeight = isPortrait ? 841.89 : 595.28;

  if (!isFirstPage) {
    doc.addPage({ size: [pageWidth, pageHeight], margin: 0 });
  }

  const customBg = resolveSafeLocalAsset(cert.template.backgroundImageUrl);
  drawVectorBackground(doc, pageWidth, pageHeight, cert.template.backgroundStyle, customBg);

  const context: CertificateDataContext = {
    recipient_name: cert.recipientName,
    certificate_id: cert.certificateCode,
    event_name: cert.eventName,
    event_date: cert.eventDate,
    issue_date: cert.issueDate,
    certificate_type: cert.categoryName,
    organizer_name: cert.organizerName,
    designation: cert.designation,
  };

  const scaleFactor = pageWidth / 1000;
  const elements = cert.template.elements ?? [];

  for (const el of elements) {
    const xPt = (el.x / 100) * pageWidth;
    const yPt = (el.y / 100) * pageHeight;
    const wPt = (el.width / 100) * pageWidth;
    const hPt = ((el.height ?? 12) / 100) * pageHeight;

    if (el.type === 'text') {
      let text = interpolateTemplateText(el.content, context);
      if (el.uppercase) {
        text = text.toUpperCase();
      }
      const fontName = mapPdfFont(el.fontFamily, el.fontWeight, el.fontStyle);
      const fontSizePt = Math.max(7, el.fontSize * scaleFactor);

      doc.save();
      doc
        .font(fontName)
        .fontSize(fontSizePt)
        .fillColor(el.color || '#0B2545')
        .text(text, xPt, yPt, {
          width: wPt,
          align: el.align || 'center',
          lineGap: 3,
        });
      doc.restore();
    } else if (el.type === 'qr') {
      const qrSize = Math.min(wPt, hPt);
      const qrBuffer = await QRCode.toBuffer(cert.verificationUrl, {
        width: 320,
        margin: 1,
        color: {
          dark: '#0B2545',
          light: '#FFFFFF',
        },
      });
      const centeredX = xPt + (wPt - qrSize) / 2;
      doc.save();
      doc.rect(centeredX - 3, yPt - 3, qrSize + 6, qrSize + 6).fill('#FFFFFF');
      doc.image(qrBuffer, centeredX, yPt, { width: qrSize, height: qrSize });
      doc.restore();
    } else if (el.type === 'logo' || el.type === 'event_logo') {
      const assetUrl =
        el.type === 'logo'
          ? cert.template.universityLogoUrl || el.content
          : cert.template.eventLogoUrl || el.content;
      const imgBuffer = resolveSafeLocalAsset(assetUrl);
      if (imgBuffer) {
        try {
          const boxSize = Math.min(wPt, hPt);
          const centeredX = xPt + (wPt - boxSize) / 2;
          doc.image(imgBuffer, centeredX, yPt, { fit: [boxSize, boxSize], align: 'center' });
        } catch {
          // ignore invalid image
        }
      }
    } else if (el.type === 'signature') {
      const sigBuffer = resolveSafeLocalAsset(cert.template.signatureImageUrl);
      if (sigBuffer) {
        try {
          doc.image(sigBuffer, xPt + wPt * 0.15, yPt, {
            fit: [wPt * 0.7, hPt * 0.55],
            align: 'center',
          });
        } catch {
          // fallback signature flourish line
        }
      } else {
        // Clean calligraphic stroke above signature line
        doc.save();
        doc
          .moveTo(xPt + wPt * 0.25, yPt + hPt * 0.35)
          .bezierCurveTo(
            xPt + wPt * 0.4,
            yPt + hPt * 0.05,
            xPt + wPt * 0.55,
            yPt + hPt * 0.5,
            xPt + wPt * 0.75,
            yPt + hPt * 0.22,
          )
          .lineWidth(1.3)
          .strokeColor('#0B2545')
          .stroke();
        doc.restore();
      }
      doc.save();
      doc
        .moveTo(xPt + 8, yPt + hPt * 0.58)
        .lineTo(xPt + wPt - 8, yPt + hPt * 0.58)
        .lineWidth(0.75)
        .strokeColor('#64748B')
        .stroke();
      const caption = interpolateTemplateText(el.content, context);
      doc
        .font('Helvetica')
        .fontSize(Math.max(7.5, el.fontSize * scaleFactor))
        .fillColor(el.color || '#0B2545')
        .text(caption, xPt, yPt + hPt * 0.64, { width: wPt, align: 'center' });
      doc.restore();
    } else if (el.type === 'seal') {
      const sealBuffer = resolveSafeLocalAsset(cert.template.sealImageUrl);
      if (sealBuffer) {
        try {
          const size = Math.min(wPt, hPt);
          doc.image(sealBuffer, xPt + (wPt - size) / 2, yPt, { fit: [size, size] });
          continue;
        } catch {
          // fallback to vector seal
        }
      }
      const radius = Math.min(wPt, hPt) * 0.44;
      const cx = xPt + wPt / 2;
      const cy = yPt + hPt / 2;
      doc.save();
      doc.circle(cx, cy, radius).lineWidth(1.8).strokeColor('#B48A3E').stroke();
      doc.circle(cx, cy, radius - 5).lineWidth(0.7).strokeColor('#0B2545').stroke();
      doc
        .font('Times-Bold')
        .fontSize(Math.max(6, radius * 0.24))
        .fillColor('#0B2545')
        .text('SIBACOM\nVERIFIED', cx - radius, cy - radius * 0.3, {
          width: radius * 2,
          align: 'center',
        });
      doc.restore();
    }
  }

  if (cert.status === 'revoked') {
    doc.save();
    doc.rotate(-25, { origin: [pageWidth / 2, pageHeight / 2] });
    doc
      .font('Helvetica-Bold')
      .fontSize(64)
      .fillOpacity(0.18)
      .fillColor('#8B1E2B')
      .text('REVOKED', 0, pageHeight / 2 - 32, {
        width: pageWidth,
        align: 'center',
      });
    doc.restore();
  }
}

export async function generateCertificatePdfBuffer(
  cert: PrintableCertificateRecord,
): Promise<Buffer> {
  const isPortrait = cert.template.orientation === 'portrait';
  const pageWidth = isPortrait ? 595.28 : 841.89;
  const pageHeight = isPortrait ? 841.89 : 595.28;

  const doc = new PDFDocument({
    size: [pageWidth, pageHeight],
    margin: 0,
    info: {
      Title: `${cert.categoryName} - ${cert.recipientName}`,
      Author: 'SiBACom — Sukkur IBA University',
      Subject: `Certificate ID ${cert.certificateCode}`,
    },
  });

  const chunks: Buffer[] = [];
  const bufferPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  await renderCertificateToPdfStream(doc, cert, true);
  doc.end();
  return bufferPromise;
}

export async function generateBulkCertificatesZipBuffer(
  certs: PrintableCertificateRecord[],
): Promise<Buffer> {
  type ArchiverFactory = (
    format: 'zip' | 'tar',
    options?: archiverNs.ArchiverOptions,
  ) => archiverNs.Archiver;
  const mod = archiverNs as unknown as { default?: ArchiverFactory } & ArchiverFactory;
  const createArchiver: ArchiverFactory = mod.default ?? mod;
  const archive = createArchiver('zip', { zlib: { level: 6 } });
  const chunks: Buffer[] = [];

  const zipPromise = new Promise<Buffer>((resolve, reject) => {
    archive.on('data', (chunk: Buffer | Uint8Array) => chunks.push(Buffer.from(chunk)));
    archive.on('end', () => resolve(Buffer.concat(chunks)));
    archive.on('error', reject);
  });

  for (const cert of certs) {
    const pdfBuf = await generateCertificatePdfBuffer(cert);
    const safeName = cert.recipientName.replace(/[^a-zA-Z0-9_-]+/g, '_');
    archive.append(pdfBuf, { name: `${cert.certificateCode}_${safeName}.pdf` });
  }

  await archive.finalize();
  return zipPromise;
}
