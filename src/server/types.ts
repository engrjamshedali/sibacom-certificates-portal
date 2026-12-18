import type { TemplateElement } from '../db/schema.ts';

export interface CertificateTemplateRow {
  id: number;
  name: string;
  description: string;
  orientation: string;
  width: number;
  height: number;
  backgroundStyle: string;
  backgroundImageUrl: string | null;
  universityLogoUrl: string | null;
  eventLogoUrl: string | null;
  signatureImageUrl: string | null;
  sealImageUrl: string | null;
  elements: TemplateElement[];
  isDefault: boolean;
}
