import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/auth-crypto.ts';
import { db } from '../db/index.ts';
import { adminSessions, roles, users } from '../db/schema.ts';
import { ensureSeedData, logAdminActivity } from '../db/seed.ts';

export interface AuthenticatedAdmin {
  id: number;
  uid: string | null;
  email: string;
  fullName: string;
  roleName: 'Super Admin' | 'Event Admin' | 'Verification Officer';
  permissions: string[];
  assignedEventIds: number[];
  authMethod: 'google' | 'password';
  sessionId?: string;
}

export interface AuthRequest extends Request {
  admin?: AuthenticatedAdmin;
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function extractBearerToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookieToken = parseCookieValue(req.headers.cookie, 'sbc_session');
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function passesCsrfCheck(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const expectedHost = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (origin && expectedHost) {
    try {
      return new URL(origin).host === expectedHost;
    } catch {
      return false;
    }
  }
  return false;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    await ensureSeedData();
  } catch (err) {
    console.error('Database initialization failed:', err);
    res.status(500).json({ error: 'Database unavailable' });
    return;
  }

  const { token, viaCookie } = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  if (viaCookie && !passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Forbidden: CSRF verification failed' });
    return;
  }

  // Path 1: Custom signed session token (issued via scrypt email/password login)
  if (token.startsWith('sbc_')) {
    const rawToken = token.slice(4);
    const payload = verifySessionToken(rawToken);
    if (!payload) {
      res.status(401).json({ error: 'Unauthorized: Session expired or invalid' });
      return;
    }

    try {
      const [sessionRow] = await db
        .select()
        .from(adminSessions)
        .where(
          and(
            eq(adminSessions.tokenId, payload.sid),
            eq(adminSessions.userId, payload.uid),
            isNull(adminSessions.revokedAt),
            gt(adminSessions.expiresAt, new Date()),
          ),
        );

      if (!sessionRow) {
        res.status(401).json({ error: 'Unauthorized: Session has been revoked or expired' });
        return;
      }

      const [userRow] = await db.select().from(users).where(eq(users.id, payload.uid));
      if (!userRow || !userRow.isActive) {
        res.status(403).json({ error: 'Account is disabled or not found' });
        return;
      }

      const [roleRow] = await db.select().from(roles).where(eq(roles.id, userRow.roleId));
      req.admin = {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        fullName: userRow.fullName,
        roleName: (roleRow?.name ?? 'Verification Officer') as AuthenticatedAdmin['roleName'],
        permissions: roleRow?.permissions ?? [],
        assignedEventIds: userRow.assignedEventIds ?? [],
        authMethod: 'password',
        sessionId: sessionRow.tokenId,
      };
      next();
      return;
    } catch (error) {
      console.error('Session verification error:', error);
      res.status(500).json({ error: 'Authentication check failed' });
      return;
    }
  }

  // Path 2: Firebase Auth ID Token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email ?? '').toLowerCase().trim();
    if (!email) {
      res.status(403).json({ error: 'Google account has no verified email' });
      return;
    }

    // Look up user in DB by uid or email
    let [userRow] = await db.select().from(users).where(eq(users.uid, decoded.uid));
    if (!userRow) {
      [userRow] = await db.select().from(users).where(eq(users.email, email));
    }

    if (!userRow) {
      // Only allow pre-registered admins or initial owner email; reject unknown Google accounts
      res.status(403).json({
        error: 'Access denied: Your email is not registered as a SiBACom administrator.',
      });
      return;
    }

    if (!userRow.isActive) {
      res.status(403).json({ error: 'Account is deactivated. Contact a Super Admin.' });
      return;
    }

    // Atomic sync of uid / avatar / lastLoginAt
    if (!userRow.uid || userRow.uid !== decoded.uid) {
      const [updated] = await db
        .update(users)
        .set({
          uid: decoded.uid,
          avatarUrl: decoded.picture ?? userRow.avatarUrl,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, userRow.id))
        .returning();
      if (updated) userRow = updated;

      await logAdminActivity({
        userId: userRow.id,
        actorEmail: userRow.email,
        action: 'LOGIN_GOOGLE',
        entityType: 'user',
        entityId: userRow.id,
        ipAddress: req.ip,
      });
    }

    const [roleRow] = await db.select().from(roles).where(eq(roles.id, userRow.roleId));
    req.admin = {
      id: userRow.id,
      uid: decoded.uid,
      email: userRow.email,
      fullName: userRow.fullName,
      roleName: (roleRow?.name ?? 'Verification Officer') as AuthenticatedAdmin['roleName'],
      permissions: roleRow?.permissions ?? [],
      assignedEventIds: userRow.assignedEventIds ?? [],
      authMethod: 'google',
    };
    next();
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid authentication token' });
  }
};

export function requirePermission(permission: string) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const admin = req.admin;
    if (!admin) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (admin.roleName === 'Super Admin' || admin.permissions.includes(permission)) {
      next();
      return;
    }
    res.status(403).json({ error: `Forbidden: Requires '${permission}' permission` });
  };
}

export function canAccessEvent(admin: AuthenticatedAdmin, eventId: number): boolean {
  if (admin.roleName === 'Super Admin' || admin.roleName === 'Verification Officer') {
    return true;
  }
  if (admin.assignedEventIds.length === 0) {
    return true;
  }
  return admin.assignedEventIds.includes(eventId);
}
