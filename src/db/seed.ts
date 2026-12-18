import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminActivityLogs,
  certificateCategories,
  certificateTemplates,
  certificates,
  events,
  participants,
  roles,
  settings,
  users,
  type TemplateElement,
} from './schema.ts';

export const DEFAULT_LANDSCAPE_ELEMENTS: TemplateElement[] = [
  {
    id: 'el_logo',
    type: 'logo',
    label: 'University Crest',
    content: '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
    x: 45,
    y: 7,
    width: 10,
    height: 12,
    fontFamily: 'serif',
    fontSize: 14,
    fontWeight: '700',
    color: '#0B2545',
    align: 'center',
  },
  {
    id: 'el_institution',
    type: 'text',
    label: 'Institution Header',
    content: 'SUKKUR IBA UNIVERSITY · SIBACOM',
    x: 10,
    y: 21,
    width: 80,
    fontFamily: 'sans',
    fontSize: 13,
    fontWeight: '700',
    color: '#0B2545',
    align: 'center',
    uppercase: true,
    letterSpacing: 3,
  },
  {
    id: 'el_title',
    type: 'text',
    label: 'Certificate Type Title',
    content: '{{certificate_type}}',
    x: 10,
    y: 27,
    width: 80,
    fontFamily: 'serif',
    fontSize: 38,
    fontWeight: '700',
    color: '#8B1E2B',
    align: 'center',
  },
  {
    id: 'el_intro',
    type: 'text',
    label: 'Presentation Line',
    content: 'This prestigious academic credential is proudly presented to',
    x: 15,
    y: 37,
    width: 70,
    fontFamily: 'sans',
    fontSize: 14,
    fontWeight: '400',
    fontStyle: 'italic',
    color: '#475569',
    align: 'center',
  },
  {
    id: 'el_recipient',
    type: 'text',
    label: 'Recipient Name',
    content: '{{recipient_name}}',
    x: 10,
    y: 44,
    width: 80,
    fontFamily: 'serif',
    fontSize: 42,
    fontWeight: '700',
    color: '#0B2545',
    align: 'center',
  },
  {
    id: 'el_designation',
    type: 'text',
    label: 'Role / Designation',
    content: 'Serving as {{designation}}',
    x: 15,
    y: 54,
    width: 70,
    fontFamily: 'sans',
    fontSize: 13,
    fontWeight: '600',
    color: '#B48A3E',
    align: 'center',
    uppercase: true,
    letterSpacing: 1.5,
  },
  {
    id: 'el_body',
    type: 'text',
    label: 'Citation Body',
    content:
      'In formal recognition of exemplary participation and contribution at {{event_name}}, convened on {{event_date}} by {{organizer_name}}.',
    x: 14,
    y: 61,
    width: 72,
    fontFamily: 'sans',
    fontSize: 14,
    fontWeight: '400',
    color: '#334155',
    align: 'center',
  },
  {
    id: 'el_sig',
    type: 'signature',
    label: 'Authorized Signature',
    content: 'Prof. Dr. Asif Ahmed Shaikh\nPatron-in-Chief, SiBACom',
    x: 12,
    y: 77,
    width: 26,
    height: 12,
    fontFamily: 'sans',
    fontSize: 12,
    fontWeight: '600',
    color: '#0B2545',
    align: 'center',
  },
  {
    id: 'el_seal',
    type: 'seal',
    label: 'Institutional Seal',
    content: 'OFFICIAL ACADEMIC SEAL',
    x: 44,
    y: 76,
    width: 12,
    height: 14,
    fontFamily: 'serif',
    fontSize: 10,
    fontWeight: '700',
    color: '#B48A3E',
    align: 'center',
  },
  {
    id: 'el_qr',
    type: 'qr',
    label: 'Verification QR Code',
    content: '{{certificate_id}}',
    x: 78,
    y: 73,
    width: 11,
    height: 15,
    fontFamily: 'mono',
    fontSize: 10,
    fontWeight: '400',
    color: '#0B2545',
    align: 'center',
  },
  {
    id: 'el_cert_id',
    type: 'text',
    label: 'Certificate ID & Issue Date',
    content: 'ID: {{certificate_id}}  |  Issued: {{issue_date}}',
    x: 58,
    y: 90,
    width: 34,
    fontFamily: 'mono',
    fontSize: 10,
    fontWeight: '600',
    color: '#475569',
    align: 'right',
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runIdempotentSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runIdempotentSeed(): Promise<void> {
  // 1. Seed Roles
  const existingRoles = await db.select().from(roles);
  if (existingRoles.length === 0) {
    await db
      .insert(roles)
      .values([
        {
          name: 'Super Admin',
          description: 'Full institutional authority over events, templates, issuance, revocation, users, and system settings.',
          permissions: [
            'dashboard:view',
            'events:manage',
            'participants:manage',
            'templates:manage',
            'certificates:issue',
            'certificates:revoke',
            'certificates:reissue',
            'certificates:view',
            'reports:export',
            'users:manage',
            'logs:view',
            'settings:manage',
          ],
        },
        {
          name: 'Event Admin',
          description: 'Manage assigned SiBACom events, participants, templates, and certificate issuance.',
          permissions: [
            'dashboard:view',
            'events:manage_assigned',
            'participants:manage',
            'templates:manage',
            'certificates:issue',
            'certificates:revoke',
            'certificates:view',
            'reports:export',
          ],
        },
        {
          name: 'Verification Officer',
          description: 'Inspect certificate registry, verify authenticity, and export verification audit reports.',
          permissions: ['dashboard:view', 'certificates:view', 'reports:export'],
        },
      ])
      .onConflictDoNothing();
  }

  const allRoles = await db.select().from(roles);
  const superAdminRole = allRoles.find((r) => r.name === 'Super Admin') ?? allRoles[0];

  // 2. Ensure Initial Super Admin user (from environment metadata)
  const existingUsers = await db.select().from(users);
  if (existingUsers.length === 0 && superAdminRole) {
    await db
      .insert(users)
      .values({
        email: 'engr.jamshed.ali.rind@gmail.com',
        fullName: 'Dr. Jamshed Ali (SiBACom Administrator)',
        roleId: superAdminRole.id,
        assignedEventIds: [],
        isActive: true,
      })
      .onConflictDoNothing();
  }

  // 3. Seed Certificate Categories (all 9 required categories)
  const existingCategories = await db.select().from(certificateCategories);
  if (existingCategories.length === 0) {
    await db
      .insert(certificateCategories)
      .values([
        { code: 'PART', name: 'Certificate of Participation', description: 'Standard participation credential for registered delegates and attendees.' },
        { code: 'APP', name: 'Certificate of Appreciation', description: 'Recognition for valued contributions, sessions, and institutional support.' },
        { code: 'ACH', name: 'Certificate of Achievement', description: 'Recognition for milestone completion and technical distinction.' },
        { code: 'EXC', name: 'Certificate of Excellence', description: 'Highest academic merit recognition for outstanding performance.' },
        { code: 'WIN', name: 'Winner Certificate', description: 'First place winner recognition in SiBACom competitions.' },
        { code: 'RUN', name: 'Runner-up Certificate', description: 'Second place distinction in SiBACom competitive tracks.' },
        { code: 'VOL', name: 'Volunteer Certificate', description: 'Recognition of dedicated student volunteer service during SiBACom.' },
        { code: 'SPK', name: 'Speaker Certificate', description: 'Recognition for invited keynote speakers, panelists, and workshop leads.' },
        { code: 'ORG', name: 'Organizer Certificate', description: 'Recognition for SiBACom organizing committee executives and coordinators.' },
      ])
      .onConflictDoNothing();
  }

  // 4. Seed Default System Settings
  const defaultSettings: Record<string, string> = {
    institution_name: 'Sukkur IBA University',
    portal_name: 'SiBACom Certificate Portal',
    university_logo_url: '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
    sibacom_logo_url: '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
    default_id_prefix: 'SBC-2026',
    default_organizer_name: 'Office of SiBACom, Sukkur IBA University',
    default_signatory_name: 'Prof. Dr. Asif Ahmed Shaikh',
    default_signatory_title: 'Patron-in-Chief, SiBACom',
    show_recent_public: 'true',
    contact_email: 'sibacom@iba-suk.edu.pk',
    portal_intro:
      'Official credential registry for the Sukkur IBA University Computing & Innovation Symposium (SiBACom). Every certificate is cryptographically indexed and verifiable online.',
  };

  const existingSettings = await db.select().from(settings);
  if (existingSettings.length === 0) {
    await db
      .insert(settings)
      .values(Object.entries(defaultSettings).map(([key, value]) => ({ key, value })))
      .onConflictDoNothing();
  }

  // 5. Seed Default Templates
  const [{ value: templateCount }] = await db.select({ value: count() }).from(certificateTemplates);
  if (Number(templateCount) === 0) {
    await db.insert(certificateTemplates).values([
      {
        name: 'SiBACom Classic Archival Ivory (Landscape)',
        description: 'Traditional academic parchment framing in deep navy and burnished gold for official university credentials.',
        orientation: 'landscape',
        width: 1123,
        height: 794,
        backgroundStyle: 'classic_ivory',
        universityLogoUrl: '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
        elements: DEFAULT_LANDSCAPE_ELEMENTS,
        isDefault: true,
      },
      {
        name: 'SiBACom Modern Crimson & Navy (Landscape)',
        description: 'Crisp contemporary academic design with Sukkur IBA navy and crimson geometric corner accents.',
        orientation: 'landscape',
        width: 1123,
        height: 794,
        backgroundStyle: 'modern_navy_crimson',
        universityLogoUrl: '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
        elements: DEFAULT_LANDSCAPE_ELEMENTS,
        isDefault: false,
      },
      {
        name: 'SiBACom Honor Citation (Portrait)',
        description: 'Vertical honor certificate formatted for keynote speakers, competition winners, and organizing chairs.',
        orientation: 'portrait',
        width: 794,
        height: 1123,
        backgroundStyle: 'senate_gold',
        universityLogoUrl: '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
        elements: [
          {
            ...DEFAULT_LANDSCAPE_ELEMENTS[0],
            x: 42,
            y: 6,
            width: 16,
            height: 11,
          },
          { ...DEFAULT_LANDSCAPE_ELEMENTS[1], x: 8, y: 19, width: 84 },
          { ...DEFAULT_LANDSCAPE_ELEMENTS[2], x: 8, y: 26, width: 84, fontSize: 34 },
          { ...DEFAULT_LANDSCAPE_ELEMENTS[3], x: 10, y: 35, width: 80 },
          { ...DEFAULT_LANDSCAPE_ELEMENTS[4], x: 8, y: 42, width: 84, fontSize: 38 },
          { ...DEFAULT_LANDSCAPE_ELEMENTS[5], x: 10, y: 50, width: 80 },
          { ...DEFAULT_LANDSCAPE_ELEMENTS[6], x: 12, y: 57, width: 76 },
          { ...DEFAULT_LANDSCAPE_ELEMENTS[7], x: 10, y: 78, width: 35, height: 10 },
          { ...DEFAULT_LANDSCAPE_ELEMENTS[8], x: 43, y: 76, width: 14, height: 11 },
          { ...DEFAULT_LANDSCAPE_ELEMENTS[9], x: 75, y: 75, width: 14, height: 11 },
          { ...DEFAULT_LANDSCAPE_ELEMENTS[10], x: 10, y: 90, width: 80, align: 'center' },
        ],
        isDefault: false,
      },
    ]);
  }

  // 6. Seed Events, Participants & Sample Certificates (if empty)
  const [{ value: eventCount }] = await db.select({ value: count() }).from(events);
  if (Number(eventCount) === 0) {
    const insertedEvents = await db
      .insert(events)
      .values([
        {
          slug: 'sibacom-2026',
          name: 'SiBACom 2026',
          description: 'Annual Computing, AI & Systems Innovation Symposium hosted by the Department of Computer Science, Sukkur IBA University.',
          eventDate: '2026-11-18',
          venue: 'Main Auditorium, Sukkur IBA University',
          organizerName: 'Department of Computer Science, Sukkur IBA University',
          status: 'active',
          idPrefix: 'SBC-2026',
        },
        {
          slug: 'sibacom-workshops-2026',
          name: 'SiBACom Technical Workshops',
          description: 'Hands-on intensive technical workshops covering Distributed Systems, Applied ML, and Cloud Security.',
          eventDate: '2026-11-19',
          venue: 'Academic Block III Labs, Sukkur IBA University',
          organizerName: 'SiBACom Technical Directorate',
          status: 'active',
          idPrefix: 'SBC-WS26',
        },
        {
          slug: 'sibacom-competitions-2026',
          name: 'SiBACom National Competitions',
          description: 'Inter-university programming, software engineering, and research poster competitions.',
          eventDate: '2026-11-20',
          venue: 'Knowledge Center, Sukkur IBA University',
          organizerName: 'SiBACom Competition Board',
          status: 'completed',
          idPrefix: 'SBC-CMP26',
        },
      ])
      .returning();

    const cats = await db.select().from(certificateCategories);
    const catByCode = new Map(cats.map((c) => [c.code, c]));
    const templates = await db.select().from(certificateTemplates);
    const defaultTpl = templates.find((t) => t.isDefault) ?? templates[0];
    const modernTpl = templates[1] ?? defaultTpl;

    const mainEvent = insertedEvents[0];
    const wsEvent = insertedEvents[1];
    const compEvent = insertedEvents[2];

    const partCat = catByCode.get('PART')!;
    const winCat = catByCode.get('WIN')!;
    const spkCat = catByCode.get('SPK')!;
    const volCat = catByCode.get('VOL')!;

    if (mainEvent && wsEvent && compEvent && defaultTpl) {
      const insertedParticipants = await db
        .insert(participants)
        .values([
          {
            fullName: 'Ayesha Siddiqui',
            email: 'ayesha.siddiqui@iba-suk.edu.pk',
            registrationId: 'SIBA-2026-0142',
            eventId: mainEvent.id,
            categoryId: partCat.id,
            participationStatus: 'completed',
            designation: 'Research Delegate',
          },
          {
            fullName: 'Muhammad Bilal Soomro',
            email: 'bilal.soomro@iba-suk.edu.pk',
            registrationId: 'SIBA-2026-0188',
            eventId: compEvent.id,
            categoryId: winCat.id,
            participationStatus: 'awarded',
            designation: '1st Place — Competitive Programming',
          },
          {
            fullName: 'Dr. Kamran Taj Pathan',
            email: 'kamran.pathan@iba-suk.edu.pk',
            registrationId: 'SIBA-SPK-0012',
            eventId: wsEvent.id,
            categoryId: spkCat.id,
            participationStatus: 'completed',
            designation: 'Keynote Workshop Speaker',
          },
          {
            fullName: 'Zainab Mahar',
            email: 'zainab.mahar@iba-suk.edu.pk',
            registrationId: 'SIBA-VOL-0031',
            eventId: mainEvent.id,
            categoryId: volCat.id,
            participationStatus: 'completed',
            designation: 'Lead Student Coordinator',
          },
          {
            fullName: 'Hamza Qureshi',
            email: 'hamza.qureshi@iba-suk.edu.pk',
            registrationId: 'SIBA-2026-0215',
            eventId: mainEvent.id,
            categoryId: partCat.id,
            participationStatus: 'attended',
            designation: 'Symposium Attendee',
          },
        ])
        .returning();

      const appBaseUrl = (process.env['APP_URL'] || 'http://localhost:3000').replace(/\/$/, '');

      await db.insert(certificates).values([
        {
          certificateCode: 'SBC-2026-PART-0001',
          participantId: insertedParticipants[0].id,
          eventId: mainEvent.id,
          categoryId: partCat.id,
          templateId: defaultTpl.id,
          recipientName: insertedParticipants[0].fullName,
          recipientEmail: insertedParticipants[0].email,
          eventName: mainEvent.name,
          eventDate: mainEvent.eventDate,
          categoryName: partCat.name,
          organizerName: mainEvent.organizerName,
          designation: insertedParticipants[0].designation,
          issueDate: '2026-11-22',
          verificationUrl: `${appBaseUrl}/verify/SBC-2026-PART-0001`,
          status: 'valid',
          downloadCount: 3,
        },
        {
          certificateCode: 'SBC-CMP26-WIN-0001',
          participantId: insertedParticipants[1].id,
          eventId: compEvent.id,
          categoryId: winCat.id,
          templateId: modernTpl.id,
          recipientName: insertedParticipants[1].fullName,
          recipientEmail: insertedParticipants[1].email,
          eventName: compEvent.name,
          eventDate: compEvent.eventDate,
          categoryName: winCat.name,
          organizerName: compEvent.organizerName,
          designation: insertedParticipants[1].designation,
          issueDate: '2026-11-23',
          verificationUrl: `${appBaseUrl}/verify/SBC-CMP26-WIN-0001`,
          status: 'valid',
          downloadCount: 7,
        },
        {
          certificateCode: 'SBC-WS26-SPK-0001',
          participantId: insertedParticipants[2].id,
          eventId: wsEvent.id,
          categoryId: spkCat.id,
          templateId: defaultTpl.id,
          recipientName: insertedParticipants[2].fullName,
          recipientEmail: insertedParticipants[2].email,
          eventName: wsEvent.name,
          eventDate: wsEvent.eventDate,
          categoryName: spkCat.name,
          organizerName: wsEvent.organizerName,
          designation: insertedParticipants[2].designation,
          issueDate: '2026-11-24',
          verificationUrl: `${appBaseUrl}/verify/SBC-WS26-SPK-0001`,
          status: 'valid',
          downloadCount: 2,
        },
        {
          certificateCode: 'SBC-2026-VOL-0001',
          participantId: insertedParticipants[3].id,
          eventId: mainEvent.id,
          categoryId: volCat.id,
          templateId: defaultTpl.id,
          recipientName: insertedParticipants[3].fullName,
          recipientEmail: insertedParticipants[3].email,
          eventName: mainEvent.name,
          eventDate: mainEvent.eventDate,
          categoryName: volCat.name,
          organizerName: mainEvent.organizerName,
          designation: insertedParticipants[3].designation,
          issueDate: '2026-11-25',
          verificationUrl: `${appBaseUrl}/verify/SBC-2026-VOL-0001`,
          status: 'revoked',
          revokedAt: new Date('2026-12-01T10:00:00Z'),
          revocationReason: 'Superseded by updated Organizing Committee credential after role correction.',
          downloadCount: 1,
        },
      ]);
    }
  }
}

export async function logAdminActivity(params: {
  userId?: number | null;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details?: Record<string, unknown>;
  ipAddress?: string;
}) {
  try {
    await db.insert(adminActivityLogs).values({
      userId: params.userId ?? null,
      actorEmail: params.actorEmail,
      action: params.action,
      entityType: params.entityType,
      entityId: String(params.entityId ?? ''),
      details: params.details ?? {},
      ipAddress: params.ipAddress ?? '',
    });
  } catch (err) {
    console.error('Failed to write admin activity log:', err);
  }
}

export async function getSettingMap(): Promise<Record<string, string>> {
  const rows = await db.select().from(settings);
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

export async function getUserWithRoleByEmail(email: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
  if (!user) return null;
  const [role] = await db.select().from(roles).where(eq(roles.id, user.roleId));
  return { user, role };
}
