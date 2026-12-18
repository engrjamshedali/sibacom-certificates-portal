import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import * as dotenv from 'dotenv';
import { and, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import QRCode from 'qrcode';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { db } from './src/db/index.ts';
import {
  adminActivityLogs,
  adminSessions,
  certificateCategories,
  certificateTemplates,
  certificateVerificationLogs,
  certificates,
  emailLogs,
  events,
  participants,
  roles,
  settings,
  users,
} from './src/db/schema.ts';
import { ensureSeedData, getSettingMap, logAdminActivity } from './src/db/seed.ts';
import { hashPassword, signSessionToken, verifyPassword } from './src/lib/auth-crypto.ts';
import {
  canAccessEvent,
  requireAuth,
  requirePermission,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  generateBulkCertificatesZipBuffer,
  generateCertificatePdfBuffer,
} from './src/server/pdfGenerator.ts';
import {
  detectParticipantDuplicates,
  escapeLikePattern,
  extractSequenceNumber,
  formatCertificateCode,
  parseCsvRows,
  parseStudentLookupInput,
  slugifyEventName,
} from './src/utils/certificateLogic.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

function getBaseAppUrl(req: express.Request): string {
  const configured = process.env['APP_URL'];
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function isHttpsRequest(req: express.Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || '');
  return req.secure || proto.includes('https');
}

function setSessionCookie(
  req: express.Request,
  res: express.Response,
  token: string,
  expiresAt: Date,
) {
  const secure = isHttpsRequest(req);
  res.cookie('sbc_session', token, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    ...(secure ? { partitioned: true } : {}),
    path: '/',
    expires: expiresAt,
  });
}

function clearSessionCookie(req: express.Request, res: express.Response) {
  const secure = isHttpsRequest(req);
  res.clearCookie('sbc_session', {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    ...(secure ? { partitioned: true } : {}),
    path: '/',
  });
}

// ==========================================
// PUBLIC ENDPOINTS
// ==========================================

app.get('/api/public/overview', async (_req, res) => {
  try {
    await ensureSeedData();

    const [
      settingMap,
      [{ value: issuedCount }],
      [{ value: participantCount }],
      [{ value: eventCount }],
      activeEvents,
    ] = await Promise.all([
      getSettingMap(),
      db.select({ value: count() }).from(certificates).where(eq(certificates.status, 'valid')),
      db.select({ value: count() }).from(participants),
      db.select({ value: count() }).from(events),
      db
        .select({
          id: events.id,
          name: events.name,
          eventDate: events.eventDate,
          venue: events.venue,
          status: events.status,
        })
        .from(events)
        .orderBy(desc(events.eventDate))
        .limit(6),
    ]);

    const showRecent = settingMap['show_recent_public'] !== 'false';
    const recentCertificates = showRecent
      ? await db
          .select({
            certificateCode: certificates.certificateCode,
            recipientName: certificates.recipientName,
            eventName: certificates.eventName,
            categoryName: certificates.categoryName,
            issueDate: certificates.issueDate,
          })
          .from(certificates)
          .where(eq(certificates.status, 'valid'))
          .orderBy(desc(certificates.createdAt))
          .limit(6)
      : [];

    res.json({
      settings: {
        institutionName: settingMap['institution_name'] || 'Sukkur IBA University',
        portalName: settingMap['portal_name'] || 'SiBACom Certificate Portal',
        universityLogoUrl:
          settingMap['university_logo_url'] ||
          '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
        sibacomLogoUrl:
          settingMap['sibacom_logo_url'] ||
          '/src/assets/images/sibacom_crest_emblem_1797449267853.jpg',
        portalIntro:
          settingMap['portal_intro'] ||
          'Official credential verification portal for SiBACom, Sukkur IBA University.',
        contactEmail: settingMap['contact_email'] || 'sibacom@iba-suk.edu.pk',
        showRecentPublic: showRecent,
      },
      stats: {
        certificatesIssued: Number(issuedCount),
        participantsCount: Number(participantCount),
        eventsCount: Number(eventCount),
      },
      recentCertificates,
      activeEvents,
    });
  } catch (error) {
    console.error('Public overview error:', error);
    res.status(500).json({ error: 'Unable to load portal overview' });
  }
});

app.get('/api/public/verify/:code', async (req, res) => {
  try {
    await ensureSeedData();
    const rawCode = decodeURIComponent(req.params.code || '').trim().toUpperCase();
    const source = String(req.query['source'] || 'web').slice(0, 20);

    if (!rawCode) {
      res.status(400).json({ error: 'Certificate ID is required' });
      return;
    }

    const [cert] = await db
      .select()
      .from(certificates)
      .where(ilike(certificates.certificateCode, rawCode));

    if (!cert) {
      await db.insert(certificateVerificationLogs).values({
        certificateId: null,
        queriedCode: rawCode,
        resultStatus: 'not_found',
        source,
        ipAddress: req.ip || '',
        userAgent: req.get('user-agent') || '',
      });
      res.json({
        status: 'not_found',
        queriedCode: rawCode,
        verifiedAt: new Date().toISOString(),
      });
      return;
    }

    const resultStatus = cert.status === 'revoked' ? 'revoked' : 'valid';
    await db.insert(certificateVerificationLogs).values({
      certificateId: cert.id,
      queriedCode: cert.certificateCode,
      resultStatus,
      source,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || '',
    });

    const [template] = await db
      .select()
      .from(certificateTemplates)
      .where(eq(certificateTemplates.id, cert.templateId));

    res.json({
      status: resultStatus,
      queriedCode: cert.certificateCode,
      verifiedAt: new Date().toISOString(),
      certificate: {
        certificateCode: cert.certificateCode,
        recipientName: cert.recipientName,
        eventName: cert.eventName,
        eventDate: cert.eventDate,
        categoryName: cert.categoryName,
        organizerName: cert.organizerName,
        designation: cert.designation,
        issueDate: cert.issueDate,
        status: resultStatus,
        revokedAt: cert.revokedAt ? cert.revokedAt.toISOString() : null,
        revocationReason: cert.revocationReason,
        verificationUrl: `${getBaseAppUrl(req)}/verify/${encodeURIComponent(cert.certificateCode)}`,
        template: template ?? null,
      },
    });
  } catch (error) {
    console.error('Certificate verification failed:', error);
    res.status(500).json({ error: 'Verification service error' });
  }
});

app.get('/api/public/student-certificates', async (req, res) => {
  try {
    await ensureSeedData();
    const rawName = String(req.query['name'] || '');
    const rawIdentifier = String(
      req.query['identifier'] || req.query['regId'] || req.query['participantId'] || '',
    );

    const { nameQuery, registrationIdQuery, participantId } = parseStudentLookupInput(
      rawName,
      rawIdentifier,
    );

    if (!nameQuery && !registrationIdQuery) {
      res.status(400).json({
        error: 'Enter your full name, Registration ID, or Participant ID to search.',
      });
      return;
    }

    if (nameQuery && nameQuery.length < 3 && !registrationIdQuery) {
      res.status(400).json({
        error: 'Please enter at least 3 characters of your name or provide a Registration / Participant ID.',
      });
      return;
    }

    if (!nameQuery && registrationIdQuery && participantId === null && registrationIdQuery.length < 2) {
      res.status(400).json({
        error: 'Registration ID must be at least 2 characters.',
      });
      return;
    }

    const conditions = [];

    if (nameQuery) {
      const escapedName = escapeLikePattern(nameQuery);
      const pattern = `%${escapedName}%`;
      conditions.push(
        or(ilike(certificates.recipientName, pattern), ilike(participants.fullName, pattern)),
      );
    }

    if (registrationIdQuery) {
      const idChecks = [];
      if (participantId !== null) {
        idChecks.push(eq(certificates.participantId, participantId));
        idChecks.push(eq(participants.id, participantId));
      }
      const escapedReg = escapeLikePattern(registrationIdQuery);
      idChecks.push(ilike(participants.registrationId, escapedReg));
      idChecks.push(ilike(certificates.certificateCode, escapedReg));
      conditions.push(or(...idChecks));
    }

    const rows = await db
      .select({
        certificateCode: certificates.certificateCode,
        recipientName: certificates.recipientName,
        eventName: certificates.eventName,
        eventDate: certificates.eventDate,
        categoryName: certificates.categoryName,
        organizerName: certificates.organizerName,
        designation: certificates.designation,
        issueDate: certificates.issueDate,
        status: certificates.status,
        revocationReason: certificates.revocationReason,
      })
      .from(certificates)
      .leftJoin(participants, eq(certificates.participantId, participants.id))
      .where(and(...conditions))
      .orderBy(desc(certificates.createdAt))
      .limit(15);

    res.json({
      results: rows.map((r) => ({
        certificateCode: r.certificateCode,
        recipientName: r.recipientName,
        eventName: r.eventName,
        eventDate: r.eventDate,
        categoryName: r.categoryName,
        organizerName: r.organizerName,
        designation: r.designation,
        issueDate: r.issueDate,
        status: r.status === 'revoked' ? 'revoked' : 'valid',
        revocationReason: r.status === 'revoked' ? r.revocationReason : null,
        pdfUrl:
          r.status === 'valid'
            ? `/api/public/certificates/${encodeURIComponent(r.certificateCode)}/pdf`
            : null,
      })),
    });
  } catch (error) {
    console.error('Public student certificate lookup failed:', error);
    res.status(500).json({ error: 'Unable to search certificates right now' });
  }
});

app.get('/api/public/certificates/:code/qr', async (req, res) => {
  try {
    await ensureSeedData();
    const code = decodeURIComponent(req.params.code || '').trim().toUpperCase();
    const [cert] = await db
      .select()
      .from(certificates)
      .where(ilike(certificates.certificateCode, code));

    if (!cert) {
      res.status(404).json({ error: 'Certificate not found' });
      return;
    }

    const verifyUrl = `${getBaseAppUrl(req)}/verify/${encodeURIComponent(cert.certificateCode)}?source=qr`;
    const pngBuffer = await QRCode.toBuffer(verifyUrl, {
      width: 300,
      margin: 2,
      color: { dark: '#0B2545', light: '#FFFFFF' },
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(pngBuffer);
  } catch (error) {
    console.error('QR generation error:', error);
    res.status(500).json({ error: 'Failed to generate QR code' });
  }
});

app.get('/api/public/certificates/:code/pdf', async (req, res) => {
  try {
    await ensureSeedData();
    const code = decodeURIComponent(req.params.code || '').trim().toUpperCase();
    const [cert] = await db
      .select()
      .from(certificates)
      .where(ilike(certificates.certificateCode, code));

    if (!cert) {
      res.status(404).json({ error: 'Certificate not found' });
      return;
    }

    if (cert.status === 'revoked') {
      res.status(403).json({ error: 'Revoked certificates cannot be downloaded publicly' });
      return;
    }

    const [template] = await db
      .select()
      .from(certificateTemplates)
      .where(eq(certificateTemplates.id, cert.templateId));

    if (!template) {
      res.status(404).json({ error: 'Certificate template missing' });
      return;
    }

    const verifyUrl = `${getBaseAppUrl(req)}/verify/${encodeURIComponent(cert.certificateCode)}?source=qr`;
    const pdfBuffer = await generateCertificatePdfBuffer({
      certificateCode: cert.certificateCode,
      recipientName: cert.recipientName,
      eventName: cert.eventName,
      eventDate: cert.eventDate,
      issueDate: cert.issueDate,
      categoryName: cert.categoryName,
      organizerName: cert.organizerName,
      designation: cert.designation,
      verificationUrl: verifyUrl,
      status: cert.status,
      template,
    });

    await db
      .update(certificates)
      .set({ downloadCount: sql`${certificates.downloadCount} + 1` })
      .where(eq(certificates.id, cert.id));

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${cert.certificateCode}.pdf"`,
    );
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Public PDF generation error:', error);
    res.status(500).json({ error: 'Failed to generate certificate PDF' });
  }
});

// ==========================================
// AUTHENTICATION & SESSION ENDPOINTS
// ==========================================

app.get('/api/auth/bootstrap-status', async (_req, res) => {
  try {
    await ensureSeedData();
    const allUsers = await db.select({ id: users.id, email: users.email, passwordHash: users.passwordHash }).from(users);
    const hasPasswordAdmin = allUsers.some((u) => Boolean(u.passwordHash));
    res.json({
      needsFirstRunSetup: !hasPasswordAdmin,
      defaultAdminEmail: allUsers[0]?.email || 'engr.jamshed.ali.rind@gmail.com',
    });
  } catch (error) {
    console.error('Bootstrap status error:', error);
    res.status(500).json({ error: 'Unable to check authentication status' });
  }
});

app.post('/api/auth/claim-admin', async (req, res) => {
  try {
    await ensureSeedData();
    const schema = z.object({
      email: z.string().email(),
      fullName: z.string().min(2).max(120).optional(),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and password (min 8 chars) required' });
      return;
    }

    const existingUsers = await db.select().from(users);
    if (existingUsers.some((u) => Boolean(u.passwordHash))) {
      res.status(403).json({ error: 'Admin password has already been claimed. Please sign in.' });
      return;
    }

    const [superAdminRole] = await db
      .select()
      .from(roles)
      .where(eq(roles.name, 'Super Admin'));

    if (!superAdminRole) {
      res.status(500).json({ error: 'Roles not initialized' });
      return;
    }

    const targetEmail = parsed.data.email.toLowerCase().trim();
    const passwordHash = hashPassword(parsed.data.password);

    let [userRow] = await db.select().from(users).where(eq(users.email, targetEmail));
    if (userRow) {
      const [updated] = await db
        .update(users)
        .set({
          passwordHash,
          fullName: parsed.data.fullName?.trim() || userRow.fullName,
          roleId: superAdminRole.id,
          isActive: true,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, userRow.id))
        .returning();
      userRow = updated;
    } else {
      const [created] = await db
        .insert(users)
        .values({
          email: targetEmail,
          fullName: parsed.data.fullName?.trim() || 'SiBACom Administrator',
          passwordHash,
          roleId: superAdminRole.id,
          isActive: true,
          lastLoginAt: new Date(),
        })
        .returning();
      userRow = created;
    }

    const tokenId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db.insert(adminSessions).values({
      tokenId,
      userId: userRow.id,
      authMethod: 'password',
      userAgent: req.get('user-agent') || '',
      ipAddress: req.ip || '',
      expiresAt,
    });

    await logAdminActivity({
      userId: userRow.id,
      actorEmail: userRow.email,
      action: 'CLAIM_ADMIN_CREDENTIALS',
      entityType: 'user',
      entityId: userRow.id,
      ipAddress: req.ip,
    });

    const signed = signSessionToken({
      sid: tokenId,
      uid: userRow.id,
      email: userRow.email,
      exp: expiresAt.getTime(),
    });

    const fullSessionToken = `sbc_${signed}`;
    setSessionCookie(req, res, fullSessionToken, expiresAt);

    res.json({
      token: fullSessionToken,
      admin: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        fullName: userRow.fullName,
        roleName: 'Super Admin',
        permissions: superAdminRole.permissions,
        assignedEventIds: userRow.assignedEventIds,
        authMethod: 'password',
      },
    });
  } catch (error) {
    console.error('Claim admin error:', error);
    res.status(500).json({ error: 'Failed to initialize admin credentials' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    await ensureSeedData();
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const email = parsed.data.email.toLowerCase().trim();
    const [userRow] = await db.select().from(users).where(eq(users.email, email));
    if (!userRow || !userRow.passwordHash) {
      await logAdminActivity({
        actorEmail: email,
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        details: { reason: 'Invalid credentials or password login not configured' },
        ipAddress: req.ip,
      });
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    if (!userRow.isActive) {
      res.status(403).json({ error: 'Account is disabled. Contact a Super Admin.' });
      return;
    }

    const valid = verifyPassword(parsed.data.password, userRow.passwordHash);
    if (!valid) {
      await logAdminActivity({
        userId: userRow.id,
        actorEmail: email,
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        details: { reason: 'Incorrect password' },
        ipAddress: req.ip,
      });
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const [roleRow] = await db.select().from(roles).where(eq(roles.id, userRow.roleId));
    const tokenId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await db.insert(adminSessions).values({
      tokenId,
      userId: userRow.id,
      authMethod: 'password',
      userAgent: req.get('user-agent') || '',
      ipAddress: req.ip || '',
      expiresAt,
    });

    await db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, userRow.id));

    await logAdminActivity({
      userId: userRow.id,
      actorEmail: userRow.email,
      action: 'LOGIN_PASSWORD',
      entityType: 'user',
      entityId: userRow.id,
      ipAddress: req.ip,
    });

    const signed = signSessionToken({
      sid: tokenId,
      uid: userRow.id,
      email: userRow.email,
      exp: expiresAt.getTime(),
    });

    const fullSessionToken = `sbc_${signed}`;
    setSessionCookie(req, res, fullSessionToken, expiresAt);

    res.json({
      token: fullSessionToken,
      admin: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        fullName: userRow.fullName,
        roleName: roleRow?.name || 'Verification Officer',
        permissions: roleRow?.permissions || [],
        assignedEventIds: userRow.assignedEventIds,
        authMethod: 'password',
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed due to server error' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({ admin: req.admin });
});

app.put('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      fullName: z.string().min(2).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Full name must be at least 2 characters' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({ fullName: parsed.data.fullName.trim(), updatedAt: new Date() })
      .where(eq(users.id, req.admin!.id))
      .returning();

    await logAdminActivity({
      userId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: 'UPDATE_PROFILE',
      entityType: 'user',
      entityId: req.admin!.id,
      ipAddress: req.ip,
    });

    res.json({
      admin: {
        ...req.admin!,
        fullName: updated.fullName,
      },
    });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      currentPassword: z.string().optional(),
      newPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'New password must be at least 8 characters' });
      return;
    }

    const [userRow] = await db.select().from(users).where(eq(users.id, req.admin!.id));
    if (!userRow) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (userRow.passwordHash) {
      if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, userRow.passwordHash)) {
        res.status(400).json({ error: 'Current password is incorrect' });
        return;
      }
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.newPassword), updatedAt: new Date() })
      .where(eq(users.id, userRow.id));

    await logAdminActivity({
      userId: userRow.id,
      actorEmail: userRow.email,
      action: 'CHANGE_PASSWORD',
      entityType: 'user',
      entityId: userRow.id,
      ipAddress: req.ip,
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

app.get('/api/auth/sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: adminSessions.id,
        tokenId: adminSessions.tokenId,
        authMethod: adminSessions.authMethod,
        userAgent: adminSessions.userAgent,
        ipAddress: adminSessions.ipAddress,
        expiresAt: adminSessions.expiresAt,
        revokedAt: adminSessions.revokedAt,
        createdAt: adminSessions.createdAt,
      })
      .from(adminSessions)
      .where(eq(adminSessions.userId, req.admin!.id))
      .orderBy(desc(adminSessions.createdAt))
      .limit(20);

    res.json({
      sessions: rows.map((s) => ({
        ...s,
        isCurrent: s.tokenId === req.admin!.sessionId,
      })),
    });
  } catch (error) {
    console.error('Fetch sessions error:', error);
    res.status(500).json({ error: 'Failed to load sessions' });
  }
});

app.delete('/api/auth/sessions/:tokenId', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(adminSessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(adminSessions.tokenId, String(req.params.tokenId)),
          eq(adminSessions.userId, req.admin!.id),
        ),
      );
    res.json({ success: true });
  } catch (error) {
    console.error('Revoke session error:', error);
    res.status(500).json({ error: 'Failed to revoke session' });
  }
});

app.post('/api/auth/logout', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.admin?.sessionId) {
      await db
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(eq(adminSessions.tokenId, req.admin.sessionId));
    }
    await logAdminActivity({
      userId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: 'LOGOUT',
      entityType: 'user',
      entityId: req.admin!.id,
      ipAddress: req.ip,
    });
    clearSessionCookie(req, res);
    res.json({ success: true });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

// ==========================================
// ADMIN DASHBOARD & ANALYTICS
// ==========================================

app.get(
  '/api/admin/dashboard',
  requireAuth,
  requirePermission('dashboard:view'),
  async (req: AuthRequest, res) => {
    try {
      const eventIdFilter = req.query['eventId'] ? Number(req.query['eventId']) : null;
      const fromDate = String(req.query['from'] || '').trim();
      const toDate = String(req.query['to'] || '').trim();

      const [allCerts, allParticipants, allEvents, recentActions, recentVerifications] =
        await Promise.all([
          db.select().from(certificates).orderBy(desc(certificates.createdAt)),
          db.select().from(participants),
          db.select().from(events).orderBy(desc(events.eventDate)),
          db.select().from(adminActivityLogs).orderBy(desc(adminActivityLogs.createdAt)).limit(8),
          db
            .select()
            .from(certificateVerificationLogs)
            .orderBy(desc(certificateVerificationLogs.verifiedAt))
            .limit(8),
        ]);

      const filteredCerts = allCerts.filter((c) => {
        if (eventIdFilter && c.eventId !== eventIdFilter) return false;
        if (fromDate && c.issueDate < fromDate) return false;
        if (toDate && c.issueDate > toDate) return false;
        if (!canAccessEvent(req.admin!, c.eventId)) return false;
        return true;
      });

      const filteredParticipants = allParticipants.filter((p) => {
        if (eventIdFilter && p.eventId !== eventIdFilter) return false;
        if (!canAccessEvent(req.admin!, p.eventId)) return false;
        return true;
      });

      const now = new Date();
      const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      const stats = {
        totalCertificates: filteredCerts.length,
        totalParticipants: filteredParticipants.length,
        totalEvents: eventIdFilter ? 1 : allEvents.filter((e) => canAccessEvent(req.admin!, e.id)).length,
        issuedThisMonth: filteredCerts.filter((c) => c.issueDate.startsWith(currentMonthPrefix)).length,
        validCertificates: filteredCerts.filter((c) => c.status === 'valid').length,
        revokedCertificates: filteredCerts.filter((c) => c.status === 'revoked').length,
      };

      // Groupings for charts
      const monthCounts = new Map<string, { month: string; valid: number; revoked: number }>();
      const eventCounts = new Map<string, { event: string; count: number }>();
      const categoryCounts = new Map<string, { category: string; count: number }>();

      for (const cert of filteredCerts) {
        const monthKey = cert.issueDate.slice(0, 7);
        const mEntry = monthCounts.get(monthKey) ?? { month: monthKey, valid: 0, revoked: 0 };
        if (cert.status === 'valid') mEntry.valid += 1;
        else mEntry.revoked += 1;
        monthCounts.set(monthKey, mEntry);

        const eEntry = eventCounts.get(cert.eventName) ?? { event: cert.eventName, count: 0 };
        eEntry.count += 1;
        eventCounts.set(cert.eventName, eEntry);

        const cEntry = categoryCounts.get(cert.categoryName) ?? { category: cert.categoryName, count: 0 };
        cEntry.count += 1;
        categoryCounts.set(cert.categoryName, cEntry);
      }

      res.json({
        stats,
        charts: {
          issuedOverTime: Array.from(monthCounts.values()).sort((a, b) =>
            a.month.localeCompare(b.month),
          ),
          eventWise: Array.from(eventCounts.values()).sort((a, b) => b.count - a.count),
          categoryWise: Array.from(categoryCounts.values()).sort((a, b) => b.count - a.count),
        },
        latestCertificates: filteredCerts.slice(0, 6),
        recentActions,
        recentVerifications,
        events: allEvents,
      });
    } catch (error) {
      console.error('Dashboard fetch error:', error);
      res.status(500).json({ error: 'Failed to load dashboard analytics' });
    }
  },
);

// ==========================================
// EVENTS & CATEGORIES
// ==========================================

app.get('/api/admin/categories', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(certificateCategories).orderBy(certificateCategories.id);
    res.json({ categories: rows });
  } catch (error) {
    console.error('Categories error:', error);
    res.status(500).json({ error: 'Failed to load categories' });
  }
});

app.get('/api/admin/events', requireAuth, async (req: AuthRequest, res) => {
  try {
    const eventRows = await db.select().from(events).orderBy(desc(events.eventDate));
    const pCounts = await db
      .select({ eventId: participants.eventId, count: count() })
      .from(participants)
      .groupBy(participants.eventId);
    const cCounts = await db
      .select({ eventId: certificates.eventId, count: count() })
      .from(certificates)
      .groupBy(certificates.eventId);

    const pMap = new Map(pCounts.map((r) => [r.eventId, Number(r.count)]));
    const cMap = new Map(cCounts.map((r) => [r.eventId, Number(r.count)]));

    const visibleEvents = eventRows
      .filter((e) => canAccessEvent(req.admin!, e.id))
      .map((e) => ({
        ...e,
        participantCount: pMap.get(e.id) ?? 0,
        certificateCount: cMap.get(e.id) ?? 0,
      }));

    res.json({ events: visibleEvents });
  } catch (error) {
    console.error('Events list error:', error);
    res.status(500).json({ error: 'Failed to load events' });
  }
});

app.post('/api/admin/events', requireAuth, async (req: AuthRequest, res) => {
  if (req.admin!.roleName === 'Verification Officer') {
    res.status(403).json({ error: 'Forbidden: Verification Officers cannot create events' });
    return;
  }

  try {
    const schema = z.object({
      name: z.string().min(3).max(160),
      description: z.string().max(1000).optional(),
      eventDate: z.string().min(4),
      venue: z.string().min(2).max(200),
      logoUrl: z.string().nullable().optional(),
      organizerName: z.string().min(2).max(200),
      status: z.enum(['upcoming', 'active', 'completed', 'archived']).default('active'),
      idPrefix: z.string().min(2).max(30).default('SBC-2026'),
      allowDuplicateIssuance: z.boolean().default(false),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid event details provided' });
      return;
    }

    const baseSlug = slugifyEventName(parsed.data.name);
    const slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

    const [created] = await db
      .insert(events)
      .values({
        slug,
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() ?? '',
        eventDate: parsed.data.eventDate,
        venue: parsed.data.venue.trim(),
        logoUrl: parsed.data.logoUrl ?? null,
        organizerName: parsed.data.organizerName.trim(),
        status: parsed.data.status,
        idPrefix: parsed.data.idPrefix.trim().toUpperCase(),
        allowDuplicateIssuance: parsed.data.allowDuplicateIssuance,
        createdBy: req.admin!.id,
      })
      .returning();

    await logAdminActivity({
      userId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: 'CREATE_EVENT',
      entityType: 'event',
      entityId: created.id,
      details: { name: created.name },
      ipAddress: req.ip,
    });

    res.status(201).json({ event: created });
  } catch (error) {
    console.error('Create event error:', error);
    res.status(500).json({ error: 'Failed to create event' });
  }
});

app.put('/api/admin/events/:id', requireAuth, async (req: AuthRequest, res) => {
  const eventId = Number(req.params.id);
  if (req.admin!.roleName === 'Verification Officer' || !canAccessEvent(req.admin!, eventId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  try {
    const schema = z.object({
      name: z.string().min(3).max(160),
      description: z.string().max(1000).optional(),
      eventDate: z.string().min(4),
      venue: z.string().min(2).max(200),
      logoUrl: z.string().nullable().optional(),
      organizerName: z.string().min(2).max(200),
      status: z.enum(['upcoming', 'active', 'completed', 'archived']),
      idPrefix: z.string().min(2).max(30),
      allowDuplicateIssuance: z.boolean(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid event payload' });
      return;
    }

    const [updated] = await db
      .update(events)
      .set({
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() ?? '',
        eventDate: parsed.data.eventDate,
        venue: parsed.data.venue.trim(),
        logoUrl: parsed.data.logoUrl ?? null,
        organizerName: parsed.data.organizerName.trim(),
        status: parsed.data.status,
        idPrefix: parsed.data.idPrefix.trim().toUpperCase(),
        allowDuplicateIssuance: parsed.data.allowDuplicateIssuance,
        updatedAt: new Date(),
      })
      .where(eq(events.id, eventId))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    await logAdminActivity({
      userId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: 'UPDATE_EVENT',
      entityType: 'event',
      entityId: updated.id,
      details: { name: updated.name },
      ipAddress: req.ip,
    });

    res.json({ event: updated });
  } catch (error) {
    console.error('Update event error:', error);
    res.status(500).json({ error: 'Failed to update event' });
  }
});

app.delete('/api/admin/events/:id', requireAuth, async (req: AuthRequest, res) => {
  const eventId = Number(req.params.id);
  if (req.admin!.roleName !== 'Super Admin') {
    res.status(403).json({ error: 'Only Super Admins can delete events' });
    return;
  }

  try {
    const [{ value: certCount }] = await db
      .select({ value: count() })
      .from(certificates)
      .where(eq(certificates.eventId, eventId));
    if (Number(certCount) > 0) {
      res.status(409).json({
        error: 'Cannot delete an event with issued certificates. Archive it instead to preserve audit integrity.',
      });
      return;
    }

    await db.delete(events).where(eq(events.id, eventId));
    await logAdminActivity({
      userId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: 'DELETE_EVENT',
      entityType: 'event',
      entityId: eventId,
      ipAddress: req.ip,
    });
    res.json({ success: true });
  } catch (error) {
    console.error('Delete event error:', error);
    res.status(500).json({ error: 'Failed to delete event' });
  }
});

// ==========================================
// PARTICIPANTS MANAGEMENT & IMPORT
// ==========================================

app.get('/api/admin/participants', requireAuth, async (req: AuthRequest, res) => {
  try {
    const eventId = req.query['eventId'] ? Number(req.query['eventId']) : null;
    const search = String(req.query['search'] || '').trim().toLowerCase();

    const rows = await db
      .select({
        id: participants.id,
        fullName: participants.fullName,
        email: participants.email,
        registrationId: participants.registrationId,
        eventId: participants.eventId,
        eventName: events.name,
        categoryId: participants.categoryId,
        categoryName: certificateCategories.name,
        categoryCode: certificateCategories.code,
        participationStatus: participants.participationStatus,
        designation: participants.designation,
        notes: participants.notes,
        createdAt: participants.createdAt,
      })
      .from(participants)
      .innerJoin(events, eq(participants.eventId, events.id))
      .innerJoin(certificateCategories, eq(participants.categoryId, certificateCategories.id))
      .orderBy(desc(participants.createdAt));

    const certRows = await db
      .select({ participantId: certificates.participantId, eventId: certificates.eventId })
      .from(certificates);
    const certKeySet = new Set(
      certRows
        .filter((c) => c.participantId !== null)
        .map((c) => `${c.participantId}:${c.eventId}`),
    );

    const filtered = rows
      .filter((r) => canAccessEvent(req.admin!, r.eventId))
      .filter((r) => (!eventId ? true : r.eventId === eventId))
      .filter((r) => {
        if (!search) return true;
        return (
          r.fullName.toLowerCase().includes(search) ||
          (r.email || '').toLowerCase().includes(search) ||
          (r.registrationId || '').toLowerCase().includes(search) ||
          r.eventName.toLowerCase().includes(search)
        );
      })
      .map((r) => ({
        ...r,
        hasCertificate: certKeySet.has(`${r.id}:${r.eventId}`),
      }));

    res.json({ participants: filtered });
  } catch (error) {
    console.error('Participants fetch error:', error);
    res.status(500).json({ error: 'Failed to load participants' });
  }
});

app.post(
  '/api/admin/participants',
  requireAuth,
  requirePermission('participants:manage'),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        fullName: z.string().min(2).max(160),
        email: z.string().email().optional().or(z.literal('')),
        registrationId: z.string().max(60).optional().or(z.literal('')),
        eventId: z.number().int().positive(),
        categoryId: z.number().int().positive(),
        participationStatus: z
          .enum(['registered', 'attended', 'completed', 'awarded'])
          .default('completed'),
        designation: z.string().max(120).default('Participant'),
        notes: z.string().max(500).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid participant information' });
        return;
      }

      if (!canAccessEvent(req.admin!, parsed.data.eventId)) {
        res.status(403).json({ error: 'Not authorized for this event' });
        return;
      }

      const existing = await db
        .select({
          id: participants.id,
          fullName: participants.fullName,
          email: participants.email,
          registrationId: participants.registrationId,
        })
        .from(participants)
        .where(eq(participants.eventId, parsed.data.eventId));

      const dupCheck = detectParticipantDuplicates(
        [
          {
            fullName: parsed.data.fullName,
            email: parsed.data.email || '',
            registrationId: parsed.data.registrationId || '',
            categoryCode: 'PART',
            participationStatus: parsed.data.participationStatus,
            designation: parsed.data.designation,
          },
        ],
        existing,
      );

      if (dupCheck[0]?.isDuplicate) {
        res.status(409).json({ error: dupCheck[0].duplicateReason || 'Duplicate participant detected' });
        return;
      }

      const [created] = await db
        .insert(participants)
        .values({
          fullName: parsed.data.fullName.trim(),
          email: parsed.data.email?.trim() || null,
          registrationId: parsed.data.registrationId?.trim() || null,
          eventId: parsed.data.eventId,
          categoryId: parsed.data.categoryId,
          participationStatus: parsed.data.participationStatus,
          designation: parsed.data.designation.trim() || 'Participant',
          notes: parsed.data.notes?.trim() || '',
        })
        .returning();

      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'CREATE_PARTICIPANT',
        entityType: 'participant',
        entityId: created.id,
        details: { fullName: created.fullName, eventId: created.eventId },
        ipAddress: req.ip,
      });

      res.status(201).json({ participant: created });
    } catch (error) {
      console.error('Create participant error:', error);
      res.status(500).json({ error: 'Failed to create participant' });
    }
  },
);

app.post(
  '/api/admin/participants/preview-import',
  requireAuth,
  requirePermission('participants:manage'),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        eventId: z.number().int().positive(),
        defaultCategoryId: z.number().int().positive(),
        fileType: z.enum(['csv', 'xlsx']),
        csvText: z.string().optional(),
        xlsxBase64: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid import preview payload' });
        return;
      }

      let rawRecords: Record<string, string>[] = [];

      if (parsed.data.fileType === 'csv') {
        rawRecords = parseCsvRows(parsed.data.csvText || '');
      } else if (parsed.data.xlsxBase64) {
        const workbook = new ExcelJS.Workbook();
        const buf = Buffer.from(parsed.data.xlsxBase64, 'base64');
        await workbook.xlsx.load(buf as unknown as ArrayBuffer);
        const sheet = workbook.worksheets[0];
        if (sheet) {
          const headers: string[] = [];
          sheet.eachRow((row, rowNumber) => {
            const values = (row.values as unknown[]).slice(1).map((v) => String(v ?? '').trim());
            if (rowNumber === 1) {
              values.forEach((h) =>
                headers.push(
                  h
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '_')
                    .replace(/^_+|_+$/g, ''),
                ),
              );
            } else if (values.some((v) => v.length > 0)) {
              const rec: Record<string, string> = {};
              headers.forEach((h, idx) => {
                if (h) rec[h] = values[idx] ?? '';
              });
              rawRecords.push(rec);
            }
          });
        }
      }

      const cats = await db.select().from(certificateCategories);
      const defaultCat = cats.find((c) => c.id === parsed.data.defaultCategoryId) ?? cats[0];

      const normalized = rawRecords.map((rec) => {
        const fullName =
          rec['full_name'] || rec['name'] || rec['participant_name'] || rec['recipient_name'] || '';
        const email = rec['email'] || rec['email_address'] || '';
        const registrationId = rec['registration_id'] || rec['reg_id'] || rec['id'] || '';
        const catInput = (rec['category'] || rec['certificate_category'] || rec['category_code'] || '')
          .trim()
          .toUpperCase();
        const matchedCat =
          cats.find(
            (c) =>
              c.code.toUpperCase() === catInput ||
              c.name.toUpperCase() === catInput,
          ) ?? defaultCat;

        const statusRaw = (rec['status'] || rec['participation_status'] || 'completed').toLowerCase();
        const participationStatus = ['registered', 'attended', 'completed', 'awarded'].includes(
          statusRaw,
        )
          ? statusRaw
          : 'completed';

        return {
          fullName,
          email,
          registrationId,
          categoryCode: matchedCat?.code || 'PART',
          participationStatus,
          designation: rec['designation'] || rec['role'] || 'Participant',
        };
      });

      const existing = await db
        .select({
          id: participants.id,
          fullName: participants.fullName,
          email: participants.email,
          registrationId: participants.registrationId,
        })
        .from(participants)
        .where(eq(participants.eventId, parsed.data.eventId));

      const preview = detectParticipantDuplicates(normalized, existing);
      res.json({
        totalParsed: preview.length,
        validCount: preview.filter((p) => p.isValid).length,
        duplicateCount: preview.filter((p) => p.isDuplicate).length,
        rows: preview,
      });
    } catch (error) {
      console.error('Preview import error:', error);
      res.status(500).json({ error: 'Failed to parse participant file' });
    }
  },
);

app.post(
  '/api/admin/participants/bulk-import',
  requireAuth,
  requirePermission('participants:manage'),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        eventId: z.number().int().positive(),
        rows: z.array(
          z.object({
            fullName: z.string().min(1),
            email: z.string().optional(),
            registrationId: z.string().optional(),
            categoryCode: z.string().default('PART'),
            participationStatus: z
              .enum(['registered', 'attended', 'completed', 'awarded'])
              .default('completed'),
            designation: z.string().default('Participant'),
          }),
        ),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid bulk import rows' });
        return;
      }

      if (!canAccessEvent(req.admin!, parsed.data.eventId)) {
        res.status(403).json({ error: 'Not authorized for this event' });
        return;
      }

      const cats = await db.select().from(certificateCategories);
      const catMap = new Map(cats.map((c) => [c.code.toUpperCase(), c.id]));
      const fallbackCatId = cats[0]?.id ?? 1;

      const existing = await db
        .select({
          id: participants.id,
          fullName: participants.fullName,
          email: participants.email,
          registrationId: participants.registrationId,
        })
        .from(participants)
        .where(eq(participants.eventId, parsed.data.eventId));

      const checked = detectParticipantDuplicates(
        parsed.data.rows.map((r) => ({
          fullName: r.fullName,
          email: r.email || '',
          registrationId: r.registrationId || '',
          categoryCode: r.categoryCode,
          participationStatus: r.participationStatus,
          designation: r.designation,
        })),
        existing,
      );

      const validRows = checked.filter((r) => r.isValid);
      if (validRows.length === 0) {
        res.status(400).json({ error: 'No valid non-duplicate participants to import' });
        return;
      }

      const inserted = await db
        .insert(participants)
        .values(
          validRows.map((r) => ({
            fullName: r.fullName.trim(),
            email: r.email.trim() || null,
            registrationId: r.registrationId.trim() || null,
            eventId: parsed.data.eventId,
            categoryId: catMap.get(r.categoryCode.toUpperCase()) ?? fallbackCatId,
            participationStatus: r.participationStatus,
            designation: r.designation.trim() || 'Participant',
          })),
        )
        .returning();

      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'IMPORT_PARTICIPANTS',
        entityType: 'event',
        entityId: parsed.data.eventId,
        details: { importedCount: inserted.length },
        ipAddress: req.ip,
      });

      res.status(201).json({ importedCount: inserted.length, participants: inserted });
    } catch (error) {
      console.error('Bulk import error:', error);
      res.status(500).json({ error: 'Failed to import participants' });
    }
  },
);

app.put(
  '/api/admin/participants/:id',
  requireAuth,
  requirePermission('participants:manage'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({
        fullName: z.string().min(2).max(160),
        email: z.string().email().optional().or(z.literal('')),
        registrationId: z.string().max(60).optional().or(z.literal('')),
        eventId: z.number().int().positive(),
        categoryId: z.number().int().positive(),
        participationStatus: z.enum(['registered', 'attended', 'completed', 'awarded']),
        designation: z.string().max(120),
        notes: z.string().max(500).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid participant data' });
        return;
      }

      const [updated] = await db
        .update(participants)
        .set({
          fullName: parsed.data.fullName.trim(),
          email: parsed.data.email?.trim() || null,
          registrationId: parsed.data.registrationId?.trim() || null,
          eventId: parsed.data.eventId,
          categoryId: parsed.data.categoryId,
          participationStatus: parsed.data.participationStatus,
          designation: parsed.data.designation.trim(),
          notes: parsed.data.notes?.trim() || '',
          updatedAt: new Date(),
        })
        .where(eq(participants.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Participant not found' });
        return;
      }
      res.json({ participant: updated });
    } catch (error) {
      console.error('Update participant error:', error);
      res.status(500).json({ error: 'Failed to update participant' });
    }
  },
);

app.delete(
  '/api/admin/participants/:id',
  requireAuth,
  requirePermission('participants:manage'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(participants).where(eq(participants.id, id));
      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'DELETE_PARTICIPANT',
        entityType: 'participant',
        entityId: id,
        ipAddress: req.ip,
      });
      res.json({ success: true });
    } catch (error) {
      console.error('Delete participant error:', error);
      res.status(500).json({ error: 'Failed to delete participant' });
    }
  },
);

app.get('/api/admin/participants/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const eventId = req.query['eventId'] ? Number(req.query['eventId']) : null;
    const rows = await db
      .select({
        fullName: participants.fullName,
        email: participants.email,
        registrationId: participants.registrationId,
        eventName: events.name,
        categoryName: certificateCategories.name,
        participationStatus: participants.participationStatus,
        designation: participants.designation,
      })
      .from(participants)
      .innerJoin(events, eq(participants.eventId, events.id))
      .innerJoin(certificateCategories, eq(participants.categoryId, certificateCategories.id))
      .where(eventId ? eq(participants.eventId, eventId) : undefined);

    const header = ['Full Name', 'Email', 'Registration ID', 'Event', 'Category', 'Status', 'Designation'];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          escapeCsvCell(r.fullName),
          escapeCsvCell(r.email || ''),
          escapeCsvCell(r.registrationId || ''),
          escapeCsvCell(r.eventName),
          escapeCsvCell(r.categoryName),
          escapeCsvCell(r.participationStatus),
          escapeCsvCell(r.designation),
        ].join(','),
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sibacom-participants.csv"');
    res.send(lines.join('\n'));
  } catch (error) {
    console.error('Export participants error:', error);
    res.status(500).json({ error: 'Failed to export participants' });
  }
});

// ==========================================
// CERTIFICATE TEMPLATES
// ==========================================

app.get('/api/admin/templates', requireAuth, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(certificateTemplates)
      .orderBy(desc(certificateTemplates.isDefault), desc(certificateTemplates.updatedAt));
    res.json({ templates: rows });
  } catch (error) {
    console.error('Fetch templates error:', error);
    res.status(500).json({ error: 'Failed to load templates' });
  }
});

app.get('/api/admin/templates/:id', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [tpl] = await db
      .select()
      .from(certificateTemplates)
      .where(eq(certificateTemplates.id, id));
    if (!tpl) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }
    res.json({ template: tpl });
  } catch (error) {
    console.error('Fetch template error:', error);
    res.status(500).json({ error: 'Failed to load template' });
  }
});

const templateBodySchema = z.object({
  name: z.string().min(2).max(160),
  description: z.string().max(600).default(''),
  orientation: z.enum(['landscape', 'portrait']),
  width: z.number().int().min(400).max(3000),
  height: z.number().int().min(400).max(3000),
  backgroundStyle: z.enum(['classic_ivory', 'modern_navy_crimson', 'senate_gold', 'custom_image']),
  backgroundImageUrl: z.string().nullable().optional(),
  universityLogoUrl: z.string().nullable().optional(),
  eventLogoUrl: z.string().nullable().optional(),
  signatureImageUrl: z.string().nullable().optional(),
  sealImageUrl: z.string().nullable().optional(),
  isDefault: z.boolean().default(false),
  elements: z.array(
    z.object({
      id: z.string(),
      type: z.enum(['text', 'qr', 'logo', 'event_logo', 'signature', 'seal']),
      label: z.string(),
      content: z.string(),
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number().optional(),
      fontFamily: z.enum(['serif', 'sans', 'mono']),
      fontSize: z.number(),
      fontWeight: z.enum(['400', '600', '700']),
      fontStyle: z.enum(['normal', 'italic']).optional(),
      color: z.string(),
      align: z.enum(['left', 'center', 'right']),
      uppercase: z.boolean().optional(),
      letterSpacing: z.number().optional(),
    }),
  ),
});

app.post(
  '/api/admin/templates',
  requireAuth,
  requirePermission('templates:manage'),
  async (req: AuthRequest, res) => {
    try {
      const parsed = templateBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid template configuration' });
        return;
      }

      if (parsed.data.isDefault) {
        await db.update(certificateTemplates).set({ isDefault: false });
      }

      const [created] = await db
        .insert(certificateTemplates)
        .values({
          ...parsed.data,
          backgroundImageUrl: parsed.data.backgroundImageUrl ?? null,
          universityLogoUrl: parsed.data.universityLogoUrl ?? null,
          eventLogoUrl: parsed.data.eventLogoUrl ?? null,
          signatureImageUrl: parsed.data.signatureImageUrl ?? null,
          sealImageUrl: parsed.data.sealImageUrl ?? null,
          createdBy: req.admin!.id,
        })
        .returning();

      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'CREATE_TEMPLATE',
        entityType: 'template',
        entityId: created.id,
        details: { name: created.name },
        ipAddress: req.ip,
      });

      res.status(201).json({ template: created });
    } catch (error) {
      console.error('Create template error:', error);
      res.status(500).json({ error: 'Failed to create template' });
    }
  },
);

app.put(
  '/api/admin/templates/:id',
  requireAuth,
  requirePermission('templates:manage'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const parsed = templateBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid template payload' });
        return;
      }

      if (parsed.data.isDefault) {
        await db.update(certificateTemplates).set({ isDefault: false });
      }

      const [updated] = await db
        .update(certificateTemplates)
        .set({
          ...parsed.data,
          backgroundImageUrl: parsed.data.backgroundImageUrl ?? null,
          universityLogoUrl: parsed.data.universityLogoUrl ?? null,
          eventLogoUrl: parsed.data.eventLogoUrl ?? null,
          signatureImageUrl: parsed.data.signatureImageUrl ?? null,
          sealImageUrl: parsed.data.sealImageUrl ?? null,
          updatedAt: new Date(),
        })
        .where(eq(certificateTemplates.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Template not found' });
        return;
      }

      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'UPDATE_TEMPLATE',
        entityType: 'template',
        entityId: updated.id,
        details: { name: updated.name },
        ipAddress: req.ip,
      });

      res.json({ template: updated });
    } catch (error) {
      console.error('Update template error:', error);
      res.status(500).json({ error: 'Failed to update template' });
    }
  },
);

app.delete(
  '/api/admin/templates/:id',
  requireAuth,
  requirePermission('templates:manage'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [{ value: inUse }] = await db
        .select({ value: count() })
        .from(certificates)
        .where(eq(certificates.templateId, id));

      if (Number(inUse) > 0) {
        res.status(409).json({
          error: 'Cannot delete a template referenced by issued certificates.',
        });
        return;
      }
      await db.delete(certificateTemplates).where(eq(certificateTemplates.id, id));
      res.json({ success: true });
    } catch (error) {
      console.error('Delete template error:', error);
      res.status(500).json({ error: 'Failed to delete template' });
    }
  },
);

// ==========================================
// CERTIFICATE ISSUANCE & MANAGEMENT
// ==========================================

app.get('/api/admin/certificates', requireAuth, async (req: AuthRequest, res) => {
  try {
    const status = String(req.query['status'] || '').trim();
    const eventId = req.query['eventId'] ? Number(req.query['eventId']) : null;
    const categoryId = req.query['categoryId'] ? Number(req.query['categoryId']) : null;
    const search = String(req.query['search'] || '').trim().toLowerCase();
    const sortBy = String(req.query['sort'] || 'newest');
    const page = Math.max(1, Number(req.query['page'] || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query['limit'] || 25)));

    const rows = await db.select().from(certificates).orderBy(desc(certificates.createdAt));
    const templates = await db.select().from(certificateTemplates);
    const tplMap = new Map(templates.map((t) => [t.id, t]));

    let filtered = rows
      .filter((c) => canAccessEvent(req.admin!, c.eventId))
      .filter((c) => (!status ? true : c.status === status))
      .filter((c) => (!eventId ? true : c.eventId === eventId))
      .filter((c) => (!categoryId ? true : c.categoryId === categoryId))
      .filter((c) => {
        if (!search) return true;
        return (
          c.certificateCode.toLowerCase().includes(search) ||
          c.recipientName.toLowerCase().includes(search) ||
          c.eventName.toLowerCase().includes(search) ||
          c.categoryName.toLowerCase().includes(search)
        );
      });

    if (sortBy === 'oldest') {
      filtered = [...filtered].reverse();
    } else if (sortBy === 'name') {
      filtered = [...filtered].sort((a, b) => a.recipientName.localeCompare(b.recipientName));
    } else if (sortBy === 'code') {
      filtered = [...filtered].sort((a, b) => a.certificateCode.localeCompare(b.certificateCode));
    }

    const total = filtered.length;
    const offset = (page - 1) * limit;
    const paginated = filtered.slice(offset, offset + limit).map((c) => ({
      ...c,
      template: tplMap.get(c.templateId),
    }));

    res.json({
      certificates: paginated,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('Fetch certificates error:', error);
    res.status(500).json({ error: 'Failed to fetch certificates' });
  }
});

app.post(
  '/api/admin/certificates/issue',
  requireAuth,
  requirePermission('certificates:issue'),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        eventId: z.number().int().positive(),
        templateId: z.number().int().positive(),
        categoryId: z.number().int().positive().optional(),
        issueDate: z.string().min(4),
        allowDuplicate: z.boolean().default(false),
        participantIds: z.array(z.number().int().positive()).optional(),
        manualRecipient: z
          .object({
            fullName: z.string().min(2).max(160),
            email: z.string().email().optional().or(z.literal('')),
            designation: z.string().max(120).default('Participant'),
          })
          .optional(),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid certificate issuance payload' });
        return;
      }

      const [eventRow] = await db.select().from(events).where(eq(events.id, parsed.data.eventId));
      if (!eventRow) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      if (!canAccessEvent(req.admin!, eventRow.id)) {
        res.status(403).json({ error: 'Forbidden for this event' });
        return;
      }

      const [templateRow] = await db
        .select()
        .from(certificateTemplates)
        .where(eq(certificateTemplates.id, parsed.data.templateId));
      if (!templateRow) {
        res.status(404).json({ error: 'Certificate template not found' });
        return;
      }

      const cats = await db.select().from(certificateCategories);
      const catById = new Map(cats.map((c) => [c.id, c]));

      const targetRecipients: Array<{
        participantId: number | null;
        fullName: string;
        email: string | null;
        categoryId: number;
        designation: string;
      }> = [];

      if (parsed.data.participantIds && parsed.data.participantIds.length > 0) {
        const pRows = await db
          .select()
          .from(participants)
          .where(inArray(participants.id, parsed.data.participantIds));
        for (const p of pRows) {
          targetRecipients.push({
            participantId: p.id,
            fullName: p.fullName,
            email: p.email,
            categoryId: parsed.data.categoryId ?? p.categoryId,
            designation: p.designation,
          });
        }
      } else if (parsed.data.manualRecipient) {
        const fallbackCatId = parsed.data.categoryId ?? cats[0]?.id ?? 1;
        targetRecipients.push({
          participantId: null,
          fullName: parsed.data.manualRecipient.fullName.trim(),
          email: parsed.data.manualRecipient.email?.trim() || null,
          categoryId: fallbackCatId,
          designation: parsed.data.manualRecipient.designation.trim() || 'Participant',
        });
      } else {
        res.status(400).json({ error: 'Select at least one participant or provide recipient details' });
        return;
      }

      // Prevent duplicate issuance unless explicitly authorized
      const allowDuplicate = parsed.data.allowDuplicate || eventRow.allowDuplicateIssuance;
      const existingCerts = await db
        .select()
        .from(certificates)
        .where(eq(certificates.eventId, eventRow.id));

      const skippedDuplicates: string[] = [];
      const eligibleRecipients = targetRecipients.filter((r) => {
        if (allowDuplicate) return true;
        const alreadyIssued = existingCerts.some(
          (c) =>
            c.status === 'valid' &&
            c.categoryId === r.categoryId &&
            ((r.participantId && c.participantId === r.participantId) ||
              c.recipientName.toLowerCase() === r.fullName.toLowerCase()),
        );
        if (alreadyIssued) {
          skippedDuplicates.push(r.fullName);
          return false;
        }
        return true;
      });

      if (eligibleRecipients.length === 0) {
        res.status(409).json({
          error:
            'All selected recipients already have valid certificates for this event & category. Enable "Authorize Duplicate Issuance" to override.',
          skippedDuplicates,
        });
        return;
      }

      // Compute next sequence number per (prefix, categoryCode) safely against DB
      const allCodes = await db
        .select({ certificateCode: certificates.certificateCode })
        .from(certificates);
      const existingCodeSet = new Set(allCodes.map((r) => r.certificateCode));

      const maxSeqByPrefixCat = new Map<string, number>();
      for (const row of allCodes) {
        const lastDash = row.certificateCode.lastIndexOf('-');
        if (lastDash > 0) {
          const key = row.certificateCode.slice(0, lastDash);
          const seq = extractSequenceNumber(row.certificateCode);
          maxSeqByPrefixCat.set(key, Math.max(maxSeqByPrefixCat.get(key) ?? 0, seq));
        }
      }

      const appBaseUrl = getBaseAppUrl(req);
      const toInsert = eligibleRecipients.map((r) => {
        const cat = catById.get(r.categoryId) ?? cats[0]!;
        const prefixKey = `${eventRow.idPrefix.toUpperCase()}-${cat.code.toUpperCase()}`;
        let nextSeq = (maxSeqByPrefixCat.get(prefixKey) ?? 0) + 1;
        let code = formatCertificateCode(eventRow.idPrefix, cat.code, nextSeq);
        while (existingCodeSet.has(code)) {
          nextSeq += 1;
          code = formatCertificateCode(eventRow.idPrefix, cat.code, nextSeq);
        }
        maxSeqByPrefixCat.set(prefixKey, nextSeq);
        existingCodeSet.add(code);

        return {
          certificateCode: code,
          participantId: r.participantId,
          eventId: eventRow.id,
          categoryId: cat.id,
          templateId: templateRow.id,
          recipientName: r.fullName,
          recipientEmail: r.email,
          eventName: eventRow.name,
          eventDate: eventRow.eventDate,
          categoryName: cat.name,
          organizerName: eventRow.organizerName,
          designation: r.designation,
          issueDate: parsed.data.issueDate,
          issuedBy: req.admin!.id,
          verificationUrl: `${appBaseUrl}/verify/${encodeURIComponent(code)}?source=qr`,
          status: 'valid',
        };
      });

      const issued = await db.insert(certificates).values(toInsert).returning();

      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'ISSUE_CERTIFICATES',
        entityType: 'certificate',
        entityId: issued.map((c) => c.certificateCode).join(','),
        details: {
          count: issued.length,
          eventName: eventRow.name,
          skippedDuplicates,
        },
        ipAddress: req.ip,
      });

      res.status(201).json({
        issued,
        skippedDuplicates,
      });
    } catch (error) {
      console.error('Issue certificates error:', error);
      res.status(500).json({ error: 'Failed to issue certificates' });
    }
  },
);

app.post(
  '/api/admin/certificates/:id/revoke',
  requireAuth,
  requirePermission('certificates:revoke'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({
        reason: z.string().min(5, 'A clear revocation reason is mandatory').max(500),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'A mandatory revocation reason (min 5 characters) is required' });
        return;
      }

      const [existing] = await db.select().from(certificates).where(eq(certificates.id, id));
      if (!existing) {
        res.status(404).json({ error: 'Certificate not found' });
        return;
      }
      if (!canAccessEvent(req.admin!, existing.eventId)) {
        res.status(403).json({ error: 'Forbidden for this event' });
        return;
      }

      const [updated] = await db
        .update(certificates)
        .set({
          status: 'revoked',
          revokedAt: new Date(),
          revokedBy: req.admin!.id,
          revocationReason: parsed.data.reason.trim(),
        })
        .where(eq(certificates.id, id))
        .returning();

      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'REVOKE_CERTIFICATE',
        entityType: 'certificate',
        entityId: updated.certificateCode,
        details: { reason: updated.revocationReason },
        ipAddress: req.ip,
      });

      res.json({ certificate: updated });
    } catch (error) {
      console.error('Revoke certificate error:', error);
      res.status(500).json({ error: 'Failed to revoke certificate' });
    }
  },
);

app.post(
  '/api/admin/certificates/:id/reissue',
  requireAuth,
  requirePermission('certificates:issue'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const [orig] = await db.select().from(certificates).where(eq(certificates.id, id));
      if (!orig) {
        res.status(404).json({ error: 'Original certificate not found' });
        return;
      }
      if (!canAccessEvent(req.admin!, orig.eventId)) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const [eventRow] = await db.select().from(events).where(eq(events.id, orig.eventId));
      const [catRow] = await db
        .select()
        .from(certificateCategories)
        .where(eq(certificateCategories.id, orig.categoryId));

      const allCodes = await db
        .select({ certificateCode: certificates.certificateCode })
        .from(certificates);
      const codeSet = new Set(allCodes.map((r) => r.certificateCode));
      const prefix = eventRow?.idPrefix || 'SBC-2026';
      const catCode = catRow?.code || 'CERT';

      let nextSeq =
        Math.max(
          0,
          ...allCodes
            .filter((r) => r.certificateCode.startsWith(`${prefix}-${catCode}-`))
            .map((r) => extractSequenceNumber(r.certificateCode)),
        ) + 1;

      let newCode = formatCertificateCode(prefix, catCode, nextSeq);
      while (codeSet.has(newCode)) {
        nextSeq += 1;
        newCode = formatCertificateCode(prefix, catCode, nextSeq);
      }

      const today = new Date().toISOString().slice(0, 10);
      const verifyUrl = `${getBaseAppUrl(req)}/verify/${encodeURIComponent(newCode)}?source=qr`;

      // Automatically revoke old valid certificate on reissue so only the new one stands
      if (orig.status === 'valid') {
        await db
          .update(certificates)
          .set({
            status: 'revoked',
            revokedAt: new Date(),
            revokedBy: req.admin!.id,
            revocationReason: `Superseded by reissued certificate ${newCode}`,
          })
          .where(eq(certificates.id, orig.id));
      }

      const [reissued] = await db
        .insert(certificates)
        .values({
          certificateCode: newCode,
          participantId: orig.participantId,
          eventId: orig.eventId,
          categoryId: orig.categoryId,
          templateId: orig.templateId,
          recipientName: orig.recipientName,
          recipientEmail: orig.recipientEmail,
          eventName: orig.eventName,
          eventDate: orig.eventDate,
          categoryName: orig.categoryName,
          organizerName: orig.organizerName,
          designation: orig.designation,
          issueDate: today,
          issuedBy: req.admin!.id,
          verificationUrl: verifyUrl,
          status: 'valid',
          reissuedFromId: orig.id,
        })
        .returning();

      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'REISSUE_CERTIFICATE',
        entityType: 'certificate',
        entityId: reissued.certificateCode,
        details: { reissuedFrom: orig.certificateCode },
        ipAddress: req.ip,
      });

      res.status(201).json({ certificate: reissued });
    } catch (error) {
      console.error('Reissue certificate error:', error);
      res.status(500).json({ error: 'Failed to reissue certificate' });
    }
  },
);

app.get('/api/admin/certificates/:id/pdf', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [cert] = await db.select().from(certificates).where(eq(certificates.id, id));
    if (!cert) {
      res.status(404).json({ error: 'Certificate not found' });
      return;
    }

    const [template] = await db
      .select()
      .from(certificateTemplates)
      .where(eq(certificateTemplates.id, cert.templateId));
    if (!template) {
      res.status(404).json({ error: 'Template not found' });
      return;
    }

    const verifyUrl = `${getBaseAppUrl(req)}/verify/${encodeURIComponent(cert.certificateCode)}?source=qr`;
    const pdfBuffer = await generateCertificatePdfBuffer({
      certificateCode: cert.certificateCode,
      recipientName: cert.recipientName,
      eventName: cert.eventName,
      eventDate: cert.eventDate,
      issueDate: cert.issueDate,
      categoryName: cert.categoryName,
      organizerName: cert.organizerName,
      designation: cert.designation,
      verificationUrl: verifyUrl,
      status: cert.status,
      template,
    });

    await db
      .update(certificates)
      .set({ downloadCount: sql`${certificates.downloadCount} + 1` })
      .where(eq(certificates.id, cert.id));

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${cert.certificateCode}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Admin PDF download error:', error);
    res.status(500).json({ error: 'Failed to render PDF' });
  }
});

app.post('/api/admin/certificates/bulk-zip', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      certificateIds: z.array(z.number().int().positive()).min(1).max(100),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select between 1 and 100 certificates' });
      return;
    }

    const certRows = await db
      .select()
      .from(certificates)
      .where(inArray(certificates.id, parsed.data.certificateIds));

    if (certRows.length === 0) {
      res.status(404).json({ error: 'No matching certificates found' });
      return;
    }

    const templates = await db.select().from(certificateTemplates);
    const tplMap = new Map(templates.map((t) => [t.id, t]));
    const baseUrl = getBaseAppUrl(req);

    const printable = certRows
      .filter((c) => tplMap.has(c.templateId))
      .map((c) => ({
        certificateCode: c.certificateCode,
        recipientName: c.recipientName,
        eventName: c.eventName,
        eventDate: c.eventDate,
        issueDate: c.issueDate,
        categoryName: c.categoryName,
        organizerName: c.organizerName,
        designation: c.designation,
        verificationUrl: `${baseUrl}/verify/${encodeURIComponent(c.certificateCode)}?source=qr`,
        status: c.status,
        template: tplMap.get(c.templateId)!,
      }));

    const zipBuffer = await generateBulkCertificatesZipBuffer(printable);

    await db
      .update(certificates)
      .set({ downloadCount: sql`${certificates.downloadCount} + 1` })
      .where(inArray(certificates.id, certRows.map((c) => c.id)));

    await logAdminActivity({
      userId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: 'BULK_ZIP_DOWNLOAD',
      entityType: 'certificate',
      details: { count: printable.length },
      ipAddress: req.ip,
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="sibacom-certificates-bundle.zip"');
    res.send(zipBuffer);
  } catch (error) {
    console.error('Bulk ZIP error:', error);
    res.status(500).json({ error: 'Failed to build ZIP bundle' });
  }
});

app.post('/api/admin/certificates/:id/email', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      recipientEmail: z.string().email().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email address is required' });
      return;
    }

    const [cert] = await db.select().from(certificates).where(eq(certificates.id, id));
    if (!cert) {
      res.status(404).json({ error: 'Certificate not found' });
      return;
    }

    const targetEmail = parsed.data.recipientEmail || cert.recipientEmail;
    if (!targetEmail) {
      res.status(400).json({ error: 'Recipient has no email address on file' });
      return;
    }

    const subject = `Your Official SiBACom Certificate (${cert.certificateCode})`;
    const [logRow] = await db
      .insert(emailLogs)
      .values({
        certificateId: cert.id,
        recipientEmail: targetEmail,
        subject,
        status: 'dispatched',
        providerMessage: `Queued verification link ${cert.verificationUrl} for ${targetEmail}`,
        sentBy: req.admin!.id,
      })
      .returning();

    await logAdminActivity({
      userId: req.admin!.id,
      actorEmail: req.admin!.email,
      action: 'DISPATCH_CERTIFICATE_EMAIL',
      entityType: 'certificate',
      entityId: cert.certificateCode,
      details: { recipientEmail: targetEmail },
      ipAddress: req.ip,
    });

    res.json({ emailLog: logRow });
  } catch (error) {
    console.error('Email dispatch error:', error);
    res.status(500).json({ error: 'Failed to dispatch email notification' });
  }
});

app.get('/api/admin/email-logs', requireAuth, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: emailLogs.id,
        certificateId: emailLogs.certificateId,
        certificateCode: certificates.certificateCode,
        recipientEmail: emailLogs.recipientEmail,
        subject: emailLogs.subject,
        status: emailLogs.status,
        providerMessage: emailLogs.providerMessage,
        createdAt: emailLogs.createdAt,
      })
      .from(emailLogs)
      .innerJoin(certificates, eq(emailLogs.certificateId, certificates.id))
      .orderBy(desc(emailLogs.createdAt))
      .limit(50);
    res.json({ emailLogs: rows });
  } catch (error) {
    console.error('Email logs error:', error);
    res.status(500).json({ error: 'Failed to fetch email logs' });
  }
});

// ==========================================
// REPORTS & EXPORTS (PDF, XLSX, CSV)
// ==========================================

app.get(
  '/api/admin/reports/summary',
  requireAuth,
  requirePermission('reports:export'),
  async (req: AuthRequest, res) => {
    try {
      const eventId = req.query['eventId'] ? Number(req.query['eventId']) : null;
      const allCerts = await db.select().from(certificates).orderBy(desc(certificates.createdAt));
      const allParticipants = await db.select().from(participants);

      const scopedCerts = allCerts.filter(
        (c) => canAccessEvent(req.admin!, c.eventId) && (!eventId || c.eventId === eventId),
      );
      const scopedParticipants = allParticipants.filter(
        (p) => canAccessEvent(req.admin!, p.eventId) && (!eventId || p.eventId === eventId),
      );

      const byEvent = new Map<string, { eventName: string; total: number; valid: number; revoked: number }>();
      const byCategory = new Map<string, { categoryName: string; total: number; valid: number; revoked: number }>();
      const byMonth = new Map<string, { month: string; total: number; valid: number; revoked: number }>();

      for (const c of scopedCerts) {
        const e = byEvent.get(c.eventName) ?? { eventName: c.eventName, total: 0, valid: 0, revoked: 0 };
        e.total += 1;
        if (c.status === 'valid') e.valid += 1;
        else e.revoked += 1;
        byEvent.set(c.eventName, e);

        const cat = byCategory.get(c.categoryName) ?? {
          categoryName: c.categoryName,
          total: 0,
          valid: 0,
          revoked: 0,
        };
        cat.total += 1;
        if (c.status === 'valid') cat.valid += 1;
        else cat.revoked += 1;
        byCategory.set(c.categoryName, cat);

        const month = c.issueDate.slice(0, 7);
        const m = byMonth.get(month) ?? { month, total: 0, valid: 0, revoked: 0 };
        m.total += 1;
        if (c.status === 'valid') m.valid += 1;
        else m.revoked += 1;
        byMonth.set(month, m);
      }

      res.json({
        eventReport: Array.from(byEvent.values()),
        categoryReport: Array.from(byCategory.values()),
        monthlyReport: Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month)),
        revokedReport: scopedCerts.filter((c) => c.status === 'revoked'),
        participantReportCount: scopedParticipants.length,
        certificates: scopedCerts,
      });
    } catch (error) {
      console.error('Reports summary error:', error);
      res.status(500).json({ error: 'Failed to generate report summary' });
    }
  },
);

app.get(
  '/api/admin/reports/export',
  requireAuth,
  requirePermission('reports:export'),
  async (req: AuthRequest, res) => {
    try {
      const reportType = String(req.query['type'] || 'events');
      const format = String(req.query['format'] || 'csv');
      const allCerts = await db.select().from(certificates).orderBy(desc(certificates.createdAt));
      const allParticipants = await db
        .select({
          fullName: participants.fullName,
          email: participants.email,
          registrationId: participants.registrationId,
          eventName: events.name,
          categoryName: certificateCategories.name,
          participationStatus: participants.participationStatus,
          designation: participants.designation,
        })
        .from(participants)
        .innerJoin(events, eq(participants.eventId, events.id))
        .innerJoin(certificateCategories, eq(participants.categoryId, certificateCategories.id));

      let title = 'SiBACom Institutional Report';
      let columns: string[] = [];
      let rows: Array<Array<string | number>> = [];

      if (reportType === 'participants') {
        title = 'SiBACom Participant-wise Report';
        columns = ['Full Name', 'Email', 'Registration ID', 'Event', 'Category', 'Status', 'Designation'];
        rows = allParticipants.map((p) => [
          p.fullName,
          p.email || '-',
          p.registrationId || '-',
          p.eventName,
          p.categoryName,
          p.participationStatus,
          p.designation,
        ]);
      } else if (reportType === 'revoked') {
        title = 'SiBACom Revoked Certificates Audit Report';
        columns = ['Certificate ID', 'Recipient', 'Event', 'Category', 'Issue Date', 'Revocation Reason'];
        rows = allCerts
          .filter((c) => c.status === 'revoked')
          .map((c) => [
            c.certificateCode,
            c.recipientName,
            c.eventName,
            c.categoryName,
            c.issueDate,
            c.revocationReason || '-',
          ]);
      } else if (reportType === 'categories') {
        title = 'SiBACom Category-wise Certificate Report';
        columns = ['Category', 'Total Issued', 'Valid', 'Revoked'];
        const map = new Map<string, { t: number; v: number; r: number }>();
        for (const c of allCerts) {
          const cur = map.get(c.categoryName) ?? { t: 0, v: 0, r: 0 };
          cur.t += 1;
          if (c.status === 'valid') cur.v += 1;
          else cur.r += 1;
          map.set(c.categoryName, cur);
        }
        rows = Array.from(map.entries()).map(([k, v]) => [k, v.t, v.v, v.r]);
      } else if (reportType === 'monthly') {
        title = 'SiBACom Monthly Issuance Report';
        columns = ['Month', 'Total Issued', 'Valid', 'Revoked'];
        const map = new Map<string, { t: number; v: number; r: number }>();
        for (const c of allCerts) {
          const m = c.issueDate.slice(0, 7);
          const cur = map.get(m) ?? { t: 0, v: 0, r: 0 };
          cur.t += 1;
          if (c.status === 'valid') cur.v += 1;
          else cur.r += 1;
          map.set(m, cur);
        }
        rows = Array.from(map.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => [k, v.t, v.v, v.r]);
      } else {
        title = 'SiBACom Event-wise Certificate Issuance Report';
        columns = ['Certificate ID', 'Recipient', 'Event', 'Category', 'Issue Date', 'Status', 'Downloads'];
        rows = allCerts.map((c) => [
          c.certificateCode,
          c.recipientName,
          c.eventName,
          c.categoryName,
          c.issueDate,
          c.status.toUpperCase(),
          c.downloadCount,
        ]);
      }

      if (format === 'xlsx') {
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Report');
        sheet.addRow([title]);
        sheet.addRow([`Generated: ${new Date().toISOString().slice(0, 10)}`]);
        sheet.addRow([]);
        const headerRow = sheet.addRow(columns);
        headerRow.font = { bold: true };
        rows.forEach((r) => sheet.addRow(r));
        const buffer = await workbook.xlsx.writeBuffer();
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="sibacom-${reportType}-report.xlsx"`,
        );
        res.send(Buffer.from(buffer));
        return;
      }

      if (format === 'pdf') {
        const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40 });
        const chunks: Buffer[] = [];
        const pdfPromise = new Promise<Buffer>((resolve, reject) => {
          doc.on('data', (c) => chunks.push(Buffer.from(c)));
          doc.on('end', () => resolve(Buffer.concat(chunks)));
          doc.on('error', reject);
        });

        doc.font('Times-Bold').fontSize(18).fillColor('#0B2545').text(title);
        doc
          .font('Helvetica')
          .fontSize(10)
          .fillColor('#475569')
          .text(`Sukkur IBA University · Generated on ${new Date().toISOString().slice(0, 10)}`)
          .moveDown(1);

        const colWidth = (doc.page.width - 80) / columns.length;
        const startX = 40;
        let y = doc.y;

        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0B2545');
        columns.forEach((col, i) => {
          doc.text(col, startX + i * colWidth, y, { width: colWidth - 6, ellipsis: true });
        });
        y += 18;
        doc.moveTo(startX, y).lineTo(doc.page.width - 40, y).strokeColor('#CBD5E1').stroke();
        y += 8;

        doc.font('Helvetica').fontSize(8.5).fillColor('#1E293B');
        for (const row of rows) {
          if (y > doc.page.height - 60) {
            doc.addPage({ size: 'A4', layout: 'landscape', margin: 40 });
            y = 40;
          }
          row.forEach((cell, i) => {
            doc.text(String(cell), startX + i * colWidth, y, { width: colWidth - 6, ellipsis: true });
          });
          y += 18;
        }

        doc.end();
        const pdfBuf = await pdfPromise;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="sibacom-${reportType}-report.pdf"`,
        );
        res.send(pdfBuf);
        return;
      }

      const csvLines = [
        columns.map(escapeCsvCell).join(','),
        ...rows.map((r) => r.map(escapeCsvCell).join(',')),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="sibacom-${reportType}-report.csv"`,
      );
      res.send(csvLines.join('\n'));
    } catch (error) {
      console.error('Export report error:', error);
      res.status(500).json({ error: 'Failed to export report' });
    }
  },
);

// ==========================================
// USERS, ROLES, LOGS & SYSTEM SETTINGS
// ==========================================

app.get('/api/admin/roles', requireAuth, async (_req, res) => {
  const rows = await db.select().from(roles).orderBy(roles.id);
  res.json({ roles: rows });
});

app.get(
  '/api/admin/users',
  requireAuth,
  requirePermission('users:manage'),
  async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          roleId: users.roleId,
          roleName: roles.name,
          assignedEventIds: users.assignedEventIds,
          isActive: users.isActive,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .orderBy(users.id);
      res.json({ users: rows });
    } catch (error) {
      console.error('Users list error:', error);
      res.status(500).json({ error: 'Failed to fetch admin users' });
    }
  },
);

app.post(
  '/api/admin/users',
  requireAuth,
  requirePermission('users:manage'),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        email: z.string().email(),
        fullName: z.string().min(2).max(120),
        roleId: z.number().int().positive(),
        password: z.string().min(8).max(128).optional().or(z.literal('')),
        assignedEventIds: z.array(z.number().int().positive()).default([]),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid email, name, and role are required' });
        return;
      }

      const email = parsed.data.email.toLowerCase().trim();
      const [existing] = await db.select().from(users).where(eq(users.email, email));
      if (existing) {
        res.status(409).json({ error: 'An admin user with this email already exists' });
        return;
      }

      const [created] = await db
        .insert(users)
        .values({
          email,
          fullName: parsed.data.fullName.trim(),
          roleId: parsed.data.roleId,
          passwordHash: parsed.data.password ? hashPassword(parsed.data.password) : null,
          assignedEventIds: parsed.data.assignedEventIds,
          isActive: true,
        })
        .returning();

      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'CREATE_ADMIN_USER',
        entityType: 'user',
        entityId: created.id,
        details: { email: created.email, roleId: created.roleId },
        ipAddress: req.ip,
      });

      res.status(201).json({ user: created });
    } catch (error) {
      console.error('Create admin user error:', error);
      res.status(500).json({ error: 'Failed to create admin user' });
    }
  },
);

app.put(
  '/api/admin/users/:id',
  requireAuth,
  requirePermission('users:manage'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({
        fullName: z.string().min(2).max(120),
        roleId: z.number().int().positive(),
        isActive: z.boolean(),
        assignedEventIds: z.array(z.number().int().positive()).default([]),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid user update payload' });
        return;
      }

      const [updated] = await db
        .update(users)
        .set({
          fullName: parsed.data.fullName.trim(),
          roleId: parsed.data.roleId,
          isActive: parsed.data.isActive,
          assignedEventIds: parsed.data.assignedEventIds,
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'UPDATE_ADMIN_USER',
        entityType: 'user',
        entityId: updated.id,
        details: { isActive: updated.isActive, roleId: updated.roleId },
        ipAddress: req.ip,
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('Update user error:', error);
      res.status(500).json({ error: 'Failed to update user' });
    }
  },
);

app.get(
  '/api/admin/logs',
  requireAuth,
  requirePermission('logs:view'),
  async (req, res) => {
    try {
      const logType = String(req.query['type'] || 'activity');
      const search = String(req.query['search'] || '').trim().toLowerCase();

      if (logType === 'verification') {
        const logs = await db
          .select()
          .from(certificateVerificationLogs)
          .orderBy(desc(certificateVerificationLogs.verifiedAt))
          .limit(150);
        const filtered = search
          ? logs.filter(
              (l) =>
                l.queriedCode.toLowerCase().includes(search) ||
                l.resultStatus.toLowerCase().includes(search),
            )
          : logs;
        res.json({ logs: filtered });
        return;
      }

      const logs = await db
        .select()
        .from(adminActivityLogs)
        .orderBy(desc(adminActivityLogs.createdAt))
        .limit(150);
      const filtered = search
        ? logs.filter(
            (l) =>
              l.actorEmail.toLowerCase().includes(search) ||
              l.action.toLowerCase().includes(search) ||
              l.entityId.toLowerCase().includes(search),
          )
        : logs;
      res.json({ logs: filtered });
    } catch (error) {
      console.error('Logs fetch error:', error);
      res.status(500).json({ error: 'Failed to load logs' });
    }
  },
);

app.get('/api/admin/settings', requireAuth, async (_req, res) => {
  try {
    const map = await getSettingMap();
    res.json({ settings: map });
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ error: 'Failed to load settings' });
  }
});

app.put(
  '/api/admin/settings',
  requireAuth,
  requirePermission('settings:manage'),
  async (req: AuthRequest, res) => {
    try {
      const schema = z.record(z.string(), z.string());
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid settings payload' });
        return;
      }

      for (const [key, value] of Object.entries(parsed.data)) {
        await db
          .insert(settings)
          .values({ key, value, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: settings.key,
            set: { value, updatedAt: new Date() },
          });
      }

      await logAdminActivity({
        userId: req.admin!.id,
        actorEmail: req.admin!.email,
        action: 'UPDATE_SETTINGS',
        entityType: 'settings',
        details: { keys: Object.keys(parsed.data) },
        ipAddress: req.ip,
      });

      const updated = await getSettingMap();
      res.json({ settings: updated });
    } catch (error) {
      console.error('Update settings error:', error);
      res.status(500).json({ error: 'Failed to save settings' });
    }
  },
);

// ==========================================
// VITE / STATIC SERVING
// ==========================================

async function startServer() {
  if (process.env['NODE_ENV'] === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) {
        next();
        return;
      }
      try {
        const htmlPath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(htmlPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SiBACom Certificate Portal listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
