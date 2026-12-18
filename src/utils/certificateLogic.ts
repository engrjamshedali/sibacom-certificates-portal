export interface CertificateDataContext {
  recipient_name: string;
  certificate_id: string;
  event_name: string;
  event_date: string;
  issue_date: string;
  certificate_type: string;
  organizer_name: string;
  designation: string;
}

export interface ParsedParticipantRow {
  fullName: string;
  email: string;
  registrationId: string;
  categoryCode: string;
  participationStatus: string;
  designation: string;
}

export interface ExistingParticipantKey {
  id: number;
  fullName: string;
  email: string | null;
  registrationId: string | null;
}

export interface DuplicateAnnotatedRow extends ParsedParticipantRow {
  rowIndex: number;
  isDuplicate: boolean;
  duplicateReason: string | null;
  isValid: boolean;
  validationError: string | null;
}

export function formatCertificateCode(
  prefix: string,
  categoryCode: string,
  sequence: number,
): string {
  const cleanPrefix = prefix.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'SBC-2026';
  const cleanCategory = categoryCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'CERT';
  const paddedSeq = String(Math.max(1, Math.floor(sequence))).padStart(4, '0');
  return `${cleanPrefix}-${cleanCategory}-${paddedSeq}`;
}

export function interpolateTemplateText(
  rawText: string,
  context: CertificateDataContext,
): string {
  return rawText.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const typedKey = key as keyof CertificateDataContext;
    if (typedKey in context) {
      return context[typedKey] ?? '';
    }
    return match;
  });
}

export function slugifyEventName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'sibacom-event';
}

export function parseCsvRows(csvText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const normalized = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    const nextChar = normalized[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  if (rows.length < 2) {
    return [];
  }

  const headers = rows[0].map((h) =>
    h
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, ''),
  );

  return rows.slice(1).map((values) => {
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (header) {
        record[header] = values[idx] ?? '';
      }
    });
    return record;
  });
}

export function detectParticipantDuplicates(
  incoming: ParsedParticipantRow[],
  existing: ExistingParticipantKey[],
): DuplicateAnnotatedRow[] {
  const existingRegIds = new Set(
    existing
      .map((p) => p.registrationId?.trim().toLowerCase())
      .filter((v): v is string => Boolean(v)),
  );
  const existingEmails = new Set(
    existing
      .map((p) => p.email?.trim().toLowerCase())
      .filter((v): v is string => Boolean(v)),
  );
  const existingNames = new Set(
    existing.map((p) => p.fullName.trim().toLowerCase()).filter(Boolean),
  );

  const seenRegIds = new Set<string>();
  const seenEmails = new Set<string>();
  const seenNames = new Set<string>();

  return incoming.map((row, idx) => {
    const fullName = row.fullName.trim();
    const email = row.email.trim().toLowerCase();
    const regId = row.registrationId.trim().toLowerCase();
    const nameKey = fullName.toLowerCase();

    if (!fullName) {
      return {
        ...row,
        rowIndex: idx + 1,
        isDuplicate: false,
        duplicateReason: null,
        isValid: false,
        validationError: 'Full name is required',
      };
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return {
        ...row,
        rowIndex: idx + 1,
        isDuplicate: false,
        duplicateReason: null,
        isValid: false,
        validationError: 'Invalid email format',
      };
    }

    let duplicateReason: string | null = null;
    if (regId && (existingRegIds.has(regId) || seenRegIds.has(regId))) {
      duplicateReason = `Duplicate Registration ID (${row.registrationId})`;
    } else if (email && (existingEmails.has(email) || seenEmails.has(email))) {
      duplicateReason = `Duplicate Email (${row.email})`;
    } else if (!regId && !email && (existingNames.has(nameKey) || seenNames.has(nameKey))) {
      duplicateReason = `Duplicate Participant Name (${row.fullName})`;
    }

    if (regId) seenRegIds.add(regId);
    if (email) seenEmails.add(email);
    if (nameKey) seenNames.add(nameKey);

    return {
      ...row,
      rowIndex: idx + 1,
      isDuplicate: Boolean(duplicateReason),
      duplicateReason,
      isValid: !duplicateReason,
      validationError: null,
    };
  });
}

export function extractSequenceNumber(certificateCode: string): number {
  const parts = certificateCode.split('-');
  const last = parts[parts.length - 1];
  const parsed = Number.parseInt(last ?? '0', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export interface ParsedStudentLookup {
  nameQuery: string;
  registrationIdQuery: string;
  participantId: number | null;
}

export function parseStudentLookupInput(
  rawName: string,
  rawIdentifier: string,
): ParsedStudentLookup {
  const nameQuery = rawName.trim().replace(/\s+/g, ' ');
  const registrationIdQuery = rawIdentifier.trim().replace(/\s+/g, ' ');

  let participantId: number | null = null;
  if (registrationIdQuery) {
    const idMatch = registrationIdQuery.match(/^(?:#|p-|part-)?(\d+)$/i);
    if (idMatch?.[1]) {
      const parsed = Number.parseInt(idMatch[1], 10);
      if (Number.isSafeInteger(parsed) && parsed > 0) {
        participantId = parsed;
      }
    }
  }

  return {
    nameQuery,
    registrationIdQuery,
    participantId,
  };
}

