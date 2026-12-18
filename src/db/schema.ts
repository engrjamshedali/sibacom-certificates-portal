import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface TemplateElement {
  id: string;
  type: 'text' | 'qr' | 'logo' | 'event_logo' | 'signature' | 'seal';
  label: string;
  content: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  width: number; // percentage 0..100
  height?: number; // percentage 0..100 (for image/qr elements)
  fontFamily: 'serif' | 'sans' | 'mono';
  fontSize: number; // px at 1000px base width
  fontWeight: '400' | '600' | '700';
  fontStyle?: 'normal' | 'italic';
  color: string;
  align: 'left' | 'center' | 'right';
  uppercase?: boolean;
  letterSpacing?: number;
}

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // 'Super Admin' | 'Event Admin' | 'Verification Officer'
  description: text('description').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(), // Firebase Auth UID (optional for password-only accounts)
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash'), // scrypt salt:hash
  roleId: integer('role_id')
    .references(() => roles.id)
    .notNull(),
  assignedEventIds: jsonb('assigned_event_ids').$type<number[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  avatarUrl: text('avatar_url'),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adminSessions = pgTable('admin_sessions', {
  id: serial('id').primaryKey(),
  tokenId: text('token_id').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  authMethod: text('auth_method').notNull().default('password'), // 'password' | 'google'
  userAgent: text('user_agent').notNull().default(''),
  ipAddress: text('ip_address').notNull().default(''),
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const events = pgTable('events', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  eventDate: text('event_date').notNull(), // YYYY-MM-DD
  venue: text('venue').notNull().default('Sukkur IBA University'),
  logoUrl: text('logo_url'),
  organizerName: text('organizer_name').notNull().default('SiBACom Organizing Committee'),
  status: text('status').notNull().default('active'), // 'upcoming' | 'active' | 'completed' | 'archived'
  idPrefix: text('id_prefix').notNull().default('SBC-2026'),
  allowDuplicateIssuance: boolean('allow_duplicate_issuance').notNull().default(false),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const certificateCategories = pgTable('certificate_categories', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // PART, APP, ACH, EXC, WIN, RUN, VOL, SPK, ORG
  name: text('name').notNull().unique(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const certificateTemplates = pgTable('certificate_templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  orientation: text('orientation').notNull().default('landscape'), // 'landscape' | 'portrait'
  width: integer('width').notNull().default(1123),
  height: integer('height').notNull().default(794),
  backgroundStyle: text('background_style').notNull().default('classic_ivory'), // 'classic_ivory' | 'modern_navy_crimson' | 'senate_gold' | 'custom_image'
  backgroundImageUrl: text('background_image_url'),
  universityLogoUrl: text('university_logo_url'),
  eventLogoUrl: text('event_logo_url'),
  signatureImageUrl: text('signature_image_url'),
  sealImageUrl: text('seal_image_url'),
  elements: jsonb('elements').$type<TemplateElement[]>().notNull().default([]),
  isDefault: boolean('is_default').notNull().default(false),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const participants = pgTable(
  'participants',
  {
    id: serial('id').primaryKey(),
    fullName: text('full_name').notNull(),
    email: text('email'),
    registrationId: text('registration_id'),
    eventId: integer('event_id')
      .references(() => events.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => certificateCategories.id)
      .notNull(),
    participationStatus: text('participation_status').notNull().default('completed'), // 'registered' | 'attended' | 'completed' | 'awarded'
    designation: text('designation').notNull().default('Participant'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('participants_event_reg_idx').on(table.eventId, table.registrationId),
  ],
);

export const certificates = pgTable('certificates', {
  id: serial('id').primaryKey(),
  certificateCode: text('certificate_code').notNull().unique(),
  participantId: integer('participant_id')
    .references(() => participants.id, { onDelete: 'set null' }),
  eventId: integer('event_id')
    .references(() => events.id, { onDelete: 'restrict' })
    .notNull(),
  categoryId: integer('category_id')
    .references(() => certificateCategories.id, { onDelete: 'restrict' })
    .notNull(),
  templateId: integer('template_id')
    .references(() => certificateTemplates.id, { onDelete: 'restrict' })
    .notNull(),
  recipientName: text('recipient_name').notNull(),
  recipientEmail: text('recipient_email'),
  eventName: text('event_name').notNull(),
  eventDate: text('event_date').notNull(),
  categoryName: text('category_name').notNull(),
  organizerName: text('organizer_name').notNull(),
  designation: text('designation').notNull().default('Participant'),
  issueDate: text('issue_date').notNull(), // YYYY-MM-DD
  issuedBy: integer('issued_by').references(() => users.id),
  verificationUrl: text('verification_url').notNull(),
  status: text('status').notNull().default('valid'), // 'valid' | 'revoked'
  revokedAt: timestamp('revoked_at'),
  revokedBy: integer('revoked_by').references(() => users.id),
  revocationReason: text('revocation_reason'),
  reissuedFromId: integer('reissued_from_id'),
  downloadCount: integer('download_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const certificateVerificationLogs = pgTable('certificate_verification_logs', {
  id: serial('id').primaryKey(),
  certificateId: integer('certificate_id').references(() => certificates.id, { onDelete: 'set null' }),
  queriedCode: text('queried_code').notNull(),
  resultStatus: text('result_status').notNull(), // 'valid' | 'revoked' | 'not_found'
  source: text('source').notNull().default('web'), // 'web' | 'qr' | 'api'
  ipAddress: text('ip_address').notNull().default(''),
  userAgent: text('user_agent').notNull().default(''),
  verifiedAt: timestamp('verified_at').defaultNow().notNull(),
});

export const adminActivityLogs = pgTable('admin_activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  ipAddress: text('ip_address').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailLogs = pgTable('email_logs', {
  id: serial('id').primaryKey(),
  certificateId: integer('certificate_id')
    .references(() => certificates.id, { onDelete: 'cascade' })
    .notNull(),
  recipientEmail: text('recipient_email').notNull(),
  subject: text('subject').notNull(),
  status: text('status').notNull().default('dispatched'), // 'dispatched' | 'failed'
  providerMessage: text('provider_message').notNull().default(''),
  sentBy: integer('sent_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const settings = pgTable('settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one }) => ({
  role: one(roles, {
    fields: [users.roleId],
    references: [roles.id],
  }),
}));

export const participantsRelations = relations(participants, ({ one }) => ({
  event: one(events, {
    fields: [participants.eventId],
    references: [events.id],
  }),
  category: one(certificateCategories, {
    fields: [participants.categoryId],
    references: [certificateCategories.id],
  }),
}));

export const certificatesRelations = relations(certificates, ({ one }) => ({
  event: one(events, {
    fields: [certificates.eventId],
    references: [events.id],
  }),
  category: one(certificateCategories, {
    fields: [certificates.categoryId],
    references: [certificateCategories.id],
  }),
  template: one(certificateTemplates, {
    fields: [certificates.templateId],
    references: [certificateTemplates.id],
  }),
  participant: one(participants, {
    fields: [certificates.participantId],
    references: [participants.id],
  }),
}));
