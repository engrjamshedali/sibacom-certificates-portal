export interface TemplateElement {
  id: string;
  type: 'text' | 'qr' | 'logo' | 'event_logo' | 'signature' | 'seal';
  label: string;
  content: string;
  x: number;
  y: number;
  width: number;
  height?: number;
  fontFamily: 'serif' | 'sans' | 'mono';
  fontSize: number;
  fontWeight: '400' | '600' | '700';
  fontStyle?: 'normal' | 'italic';
  color: string;
  align: 'left' | 'center' | 'right';
  uppercase?: boolean;
  letterSpacing?: number;
}

export interface CertificateTemplate {
  id: number;
  name: string;
  description: string;
  orientation: 'landscape' | 'portrait';
  width: number;
  height: number;
  backgroundStyle: 'classic_ivory' | 'modern_navy_crimson' | 'senate_gold' | 'custom_image';
  backgroundImageUrl?: string | null;
  universityLogoUrl?: string | null;
  eventLogoUrl?: string | null;
  signatureImageUrl?: string | null;
  sealImageUrl?: string | null;
  elements: TemplateElement[];
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminUserProfile {
  id: number;
  uid: string | null;
  email: string;
  fullName: string;
  roleName: 'Super Admin' | 'Event Admin' | 'Verification Officer';
  permissions: string[];
  assignedEventIds: number[];
  authMethod: 'google' | 'password';
}

export interface EventRecord {
  id: number;
  slug: string;
  name: string;
  description: string;
  eventDate: string;
  venue: string;
  logoUrl: string | null;
  organizerName: string;
  status: 'upcoming' | 'active' | 'completed' | 'archived';
  idPrefix: string;
  allowDuplicateIssuance: boolean;
  participantCount?: number;
  certificateCount?: number;
  createdAt?: string;
}

export interface CertificateCategory {
  id: number;
  code: string;
  name: string;
  description: string;
}

export interface ParticipantRecord {
  id: number;
  fullName: string;
  email: string | null;
  registrationId: string | null;
  eventId: number;
  eventName?: string;
  categoryId: number;
  categoryName?: string;
  categoryCode?: string;
  participationStatus: 'registered' | 'attended' | 'completed' | 'awarded';
  designation: string;
  notes: string;
  hasCertificate?: boolean;
  createdAt?: string;
}

export interface CertificateRecord {
  id: number;
  certificateCode: string;
  participantId: number | null;
  eventId: number;
  categoryId: number;
  templateId: number;
  recipientName: string;
  recipientEmail: string | null;
  eventName: string;
  eventDate: string;
  categoryName: string;
  organizerName: string;
  designation: string;
  issueDate: string;
  verificationUrl: string;
  status: 'valid' | 'revoked';
  revokedAt: string | null;
  revocationReason: string | null;
  reissuedFromId: number | null;
  downloadCount: number;
  createdAt: string;
  template?: CertificateTemplate;
}

export interface PublicVerificationResponse {
  status: 'valid' | 'revoked' | 'not_found';
  queriedCode: string;
  verifiedAt: string;
  certificate?: {
    certificateCode: string;
    recipientName: string;
    eventName: string;
    eventDate: string;
    categoryName: string;
    organizerName: string;
    designation: string;
    issueDate: string;
    status: 'valid' | 'revoked';
    revokedAt: string | null;
    revocationReason: string | null;
    verificationUrl: string;
    template: CertificateTemplate;
  };
}

export interface StudentCertificateMatch {
  certificateCode: string;
  recipientName: string;
  eventName: string;
  eventDate: string;
  categoryName: string;
  organizerName: string;
  designation: string;
  issueDate: string;
  status: 'valid' | 'revoked';
  revocationReason: string | null;
  pdfUrl: string | null;
}

export interface StudentCertificateLookupResponse {
  results: StudentCertificateMatch[];
}

