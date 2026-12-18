import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import type { DatabaseSync as SqliteDatabaseSync } from 'node:sqlite';

const requireSqlite = createRequire(import.meta.url);

function loadDatabaseSync(): typeof import('node:sqlite')['DatabaseSync'] {
  const mod = requireSqlite('node:sqlite') as typeof import('node:sqlite');
  return mod.DatabaseSync;
}
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validateUsername,
  verifyPassword,
} from './password.js';
import type {
  PersistedAdminAiSettings,
  UpdateAdminAiSettingsRequest,
} from '../ai/types.js';
import type {
  AdminCreateUserRequest,
  AdminUpdateUserRequest,
  AdminUserSummary,
  AuditLogEntry,
  AuditLogQuery,
  AuthSessionInfo,
  AuthSetupRequest,
  AuthUser,
  DeletedUserVideoDisposition,
  UserRole,
  UserStatus,
} from './types.js';

const AUTH_DB_REL_PATH = join('.flowmotion', 'users.db');
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX_FAILURES = 15;

export class AuthHttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'AuthHttpError';
    this.statusCode = statusCode;
  }
}

interface UserRow {
  id: string;
  username: string;
  email: string;
  display_name: string;
  role: string;
  status: string;
  password_hash: string;
  settings_json: string | null;
  created_at: number;
  updated_at: number;
  last_login_at: number | null;
}

function rowToAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name,
    role: row.role === 'admin' ? 'admin' : 'member',
    status: row.status === 'disabled' ? 'disabled' : 'active',
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    lastLoginAt: row.last_login_at !== null && row.last_login_at !== undefined ? Number(row.last_login_at) : null,
  };
}

function scanProjectCompositionIds(projectRoot: string): string[] {
  const found = new Set<string>();
  const compDir = join(projectRoot, 'src', 'compositions');
  if (existsSync(compDir)) {
    try {
      const entries = readdirSync(compDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile() && /\.(tsx?|jsx?)$/i.test(entry.name)) {
          found.add(entry.name.replace(/\.(tsx?|jsx?)$/i, ''));
        }
      }
    } catch {
      // Ignore unreadable directory
    }
  }

  for (const rel of ['src/Root.tsx', 'src/Root.ts']) {
    const abs = join(projectRoot, rel);
    if (!existsSync(abs)) continue;
    try {
      const src = readFileSync(abs, 'utf8');
      const compRe = /<Composition\b[^>]*\bid\s*=\s*(?:['"]([^'"]+)['"]|\{\s*['"]([^'"]+)['"]\s*\})/g;
      let m: RegExpExecArray | null;
      while ((m = compRe.exec(src)) !== null) {
        const id = (m[1] ?? m[2] ?? '').trim();
        if (id) found.add(id);
      }
    } catch {
      // Ignore unreadable Root
    }
    break;
  }

  return Array.from(found);
}

/**
 * Local SQLite-backed store (`node:sqlite`) for Flowmotion Studio users, password hashes,
 * sliding cookie sessions, two-tier RBAC, composition ownership, and audit logs.
 */
export class UserAuthStore {
  readonly projectRoot: string;
  readonly dbPath: string;
  private db: SqliteDatabaseSync;
  private closed = false;
  private readonly loginFailures = new Map<string, number[]>();

  constructor(projectRoot: string) {
    this.projectRoot = resolve(projectRoot);
    this.dbPath = join(this.projectRoot, AUTH_DB_REL_PATH);
    mkdirSync(join(this.projectRoot, '.flowmotion'), { recursive: true });
    const DatabaseSync = loadDatabaseSync();
    this.db = new DatabaseSync(this.dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
        password_hash TEXT NOT NULL,
        settings_json TEXT DEFAULT '{}',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        last_login_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        user_agent TEXT,
        ip_address TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS video_ownership (
        composition_id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_video_ownership_owner ON video_ownership(owner_user_id);

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        timestamp INTEGER NOT NULL,
        actor_user_id TEXT,
        actor_username TEXT,
        action TEXT NOT NULL,
        target_type TEXT,
        target_id TEXT,
        details_json TEXT,
        ip_address TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_user_id);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
    `);

    const now = Date.now();
    this.db
      .prepare(
        `INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES ('self_signup_enabled', 'false', ?)`,
      )
      .run(now);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.db.close();
    } catch {
      // Ignore already-closed errors
    }
  }

  isInitialized(): boolean {
    const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM users`).get() as
      | { cnt: number }
      | undefined;
    return Number(row?.cnt ?? 0) > 0;
  }

  getSelfSignupEnabled(): boolean {
    const row = this.db
      .prepare(`SELECT value FROM app_settings WHERE key = 'self_signup_enabled'`)
      .get() as { value: string } | undefined;
    return row?.value === 'true';
  }

  setSelfSignupEnabled(enabled: boolean, actor: AuthUser, ipAddress?: string): boolean {
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ('self_signup_enabled', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(enabled ? 'true' : 'false', now);
    this.recordAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'settings.update',
      targetType: 'app_settings',
      targetId: 'self_signup_enabled',
      details: { selfSignupEnabled: enabled },
      ipAddress,
    });
    return enabled;
  }

  private createSession(
    userId: string,
    meta?: { userAgent?: string; ipAddress?: string },
  ): { token: string; sessionId: string } {
    const now = Date.now();
    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const sessionId = randomUUID();
    this.db
      .prepare(
        `INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at, last_seen_at, user_agent, ip_address)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        sessionId,
        tokenHash,
        userId,
        now,
        now + SESSION_TTL_MS,
        now,
        meta?.userAgent ?? null,
        meta?.ipAddress ?? null,
      );
    // Prune expired sessions opportunistically
    this.db.prepare(`DELETE FROM sessions WHERE expires_at <= ?`).run(now);
    return { token, sessionId };
  }

  private assertNotRateLimited(key: string): void {
    const now = Date.now();
    const recent = (this.loginFailures.get(key) ?? []).filter(
      (ts) => now - ts < RATE_LIMIT_WINDOW_MS,
    );
    if (recent.length > 0) {
      this.loginFailures.set(key, recent);
    } else {
      this.loginFailures.delete(key);
    }
    if (recent.length >= RATE_LIMIT_MAX_FAILURES) {
      throw new AuthHttpError(
        429,
        'Too many failed login attempts. Please wait a few minutes and try again.',
      );
    }
  }

  private recordLoginFailure(key: string): void {
    const now = Date.now();
    const recent = (this.loginFailures.get(key) ?? []).filter(
      (ts) => now - ts < RATE_LIMIT_WINDOW_MS,
    );
    recent.push(now);
    this.loginFailures.set(key, recent);
  }

  private clearLoginFailures(key: string): void {
    this.loginFailures.delete(key);
  }

  private validateUniqueUserFields(username: string, email: string, excludeUserId?: string): void {
    const byUsername = this.db
      .prepare(`SELECT id FROM users WHERE username = ? COLLATE NOCASE`)
      .get(username) as { id: string } | undefined;
    if (byUsername && byUsername.id !== excludeUserId) {
      throw new AuthHttpError(409, `Username "${username}" is already taken.`);
    }

    const byEmail = this.db
      .prepare(`SELECT id FROM users WHERE email = ? COLLATE NOCASE`)
      .get(email) as { id: string } | undefined;
    if (byEmail && byEmail.id !== excludeUserId) {
      throw new AuthHttpError(409, `Email "${email}" is already registered.`);
    }
  }

  private insertUserRow(input: {
    username: string;
    email: string;
    displayName: string;
    role: UserRole;
    password: string;
    lastLoginAt?: number | null;
  }): AuthUser {
    let username: string;
    let email: string;
    let displayName: string;
    let password: string;
    try {
      username = validateUsername(input.username);
      email = validateEmail(input.email);
      displayName = validateDisplayName(input.displayName, username);
      password = validatePassword(input.password);
    } catch (err) {
      throw new AuthHttpError(400, err instanceof Error ? err.message : String(err));
    }

    this.validateUniqueUserFields(username, email);

    const now = Date.now();
    const id = randomUUID();
    const passwordHash = hashPassword(password);
    this.db
      .prepare(
        `INSERT INTO users (id, username, email, display_name, role, status, password_hash, settings_json, created_at, updated_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, '{}', ?, ?, ?)`,
      )
      .run(
        id,
        username,
        email,
        displayName,
        input.role,
        passwordHash,
        now,
        now,
        input.lastLoginAt ?? null,
      );

    const created = this.getUserById(id);
    if (!created) {
      throw new Error('Failed to load newly created user.');
    }
    return created;
  }

  getUserById(userId: string): AuthUser | null {
    const row = this.db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as unknown as
      | UserRow
      | undefined;
    return row ? rowToAuthUser(row) : null;
  }

  /**
   * First-run bootstrap creating the initial Admin account and claiming any pre-existing
   * compositions in `src/compositions/` or `src/Root.tsx`.
   */
  setupInitialAdmin(
    input: AuthSetupRequest,
    meta?: { userAgent?: string; ipAddress?: string },
  ): { user: AuthUser; token: string; sessionId: string; claimedCompositions: string[] } {
    if (this.isInitialized()) {
      throw new AuthHttpError(409, 'Studio is already initialized. Please sign in.');
    }

    const now = Date.now();
    const user = this.insertUserRow({
      username: input.username,
      email: input.email,
      displayName: input.displayName,
      role: 'admin',
      password: input.password,
      lastLoginAt: now,
    });

    const claimedCompositions = this.claimUnownedCompositions(user.id);
    const { token, sessionId } = this.createSession(user.id, meta);

    this.recordAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'auth.setup_admin',
      targetType: 'user',
      targetId: user.id,
      details: { claimedCompositions },
      ipAddress: meta?.ipAddress,
    });

    return { user, token, sessionId, claimedCompositions };
  }

  /**
   * Self-registers a new Member account when `self_signup_enabled` is turned on by an Admin.
   */
  registerMember(
    input: AuthSetupRequest,
    meta?: { userAgent?: string; ipAddress?: string },
  ): { user: AuthUser; token: string; sessionId: string } {
    if (!this.isInitialized()) {
      throw new AuthHttpError(400, 'Initial admin setup must be completed first.');
    }
    if (!this.getSelfSignupEnabled()) {
      throw new AuthHttpError(403, 'Self-registration is currently disabled by the admin.');
    }

    const now = Date.now();
    const user = this.insertUserRow({
      username: input.username,
      email: input.email,
      displayName: input.displayName,
      role: 'member',
      password: input.password,
      lastLoginAt: now,
    });

    const { token, sessionId } = this.createSession(user.id, meta);

    this.recordAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'auth.register',
      targetType: 'user',
      targetId: user.id,
      details: { role: 'member' },
      ipAddress: meta?.ipAddress,
    });

    return { user, token, sessionId };
  }

  /**
   * Authenticates a user by username or email and issues a cookie session.
   */
  authenticate(
    identifierRaw: string,
    passwordRaw: string,
    meta?: { userAgent?: string; ipAddress?: string },
  ): { user: AuthUser; token: string; sessionId: string } {
    const identifier = typeof identifierRaw === 'string' ? identifierRaw.trim() : '';
    const password = typeof passwordRaw === 'string' ? passwordRaw : '';
    if (!identifier || !password) {
      throw new AuthHttpError(400, 'Username/email and password are required.');
    }

    const rateKey = `${meta?.ipAddress ?? 'local'}|${identifier.toLowerCase()}`;
    this.assertNotRateLimited(rateKey);

    const row = this.db
      .prepare(`SELECT * FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE`)
      .get(identifier, identifier) as unknown as UserRow | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      this.recordLoginFailure(rateKey);
      this.recordAudit({
        actorUserId: row?.id ?? null,
        actorUsername: row?.username ?? identifier,
        action: 'auth.login_failed',
        targetType: 'user',
        targetId: row?.id ?? null,
        details: { reason: row ? 'invalid_password' : 'unknown_user' },
        ipAddress: meta?.ipAddress,
      });
      throw new AuthHttpError(401, 'Invalid username/email or password.');
    }

    if (row.status === 'disabled') {
      this.recordAudit({
        actorUserId: row.id,
        actorUsername: row.username,
        action: 'auth.login_failed',
        targetType: 'user',
        targetId: row.id,
        details: { reason: 'account_disabled' },
        ipAddress: meta?.ipAddress,
      });
      throw new AuthHttpError(403, 'This account has been disabled by an administrator.');
    }

    this.clearLoginFailures(rateKey);
    const now = Date.now();
    this.db.prepare(`UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?`).run(
      now,
      now,
      row.id,
    );

    const { token, sessionId } = this.createSession(row.id, meta);
    const user = this.getUserById(row.id)!;

    this.recordAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'auth.login',
      targetType: 'session',
      targetId: sessionId,
      ipAddress: meta?.ipAddress,
    });

    return { user, token, sessionId };
  }

  /**
   * Validates a session token, refreshes its sliding expiration, and returns the user.
   */
  getSessionByToken(token: string): { user: AuthUser; sessionId: string } | null {
    if (!token) return null;
    const tokenHash = hashSessionToken(token);
    const now = Date.now();
    const row = this.db
      .prepare(
        `SELECT s.id AS session_id, s.expires_at AS expires_at, u.*
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`,
      )
      .get(tokenHash) as unknown as (UserRow & { session_id: string; expires_at: number }) | undefined;

    if (!row) return null;
    if (Number(row.expires_at) <= now || row.status !== 'active') {
      this.db.prepare(`DELETE FROM sessions WHERE id = ?`).run(row.session_id);
      return null;
    }

    this.db
      .prepare(`UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?`)
      .run(now, now + SESSION_TTL_MS, row.session_id);

    return {
      sessionId: row.session_id,
      user: rowToAuthUser(row),
    };
  }

  revokeSessionByToken(token: string, actor?: AuthUser | null, ipAddress?: string): void {
    if (!token) return;
    const tokenHash = hashSessionToken(token);
    const existing = this.db
      .prepare(`SELECT id, user_id FROM sessions WHERE token_hash = ?`)
      .get(tokenHash) as { id: string; user_id: string } | undefined;
    if (!existing) return;

    this.db.prepare(`DELETE FROM sessions WHERE id = ?`).run(existing.id);
    if (actor) {
      this.recordAudit({
        actorUserId: actor.id,
        actorUsername: actor.username,
        action: 'auth.logout',
        targetType: 'session',
        targetId: existing.id,
        ipAddress,
      });
    }
  }

  revokeSessionById(sessionId: string, ownerUserId: string, ipAddress?: string): boolean {
    const existing = this.db
      .prepare(`SELECT id, user_id FROM sessions WHERE id = ? AND user_id = ?`)
      .get(sessionId, ownerUserId) as { id: string; user_id: string } | undefined;
    if (!existing) {
      return false;
    }
    this.db.prepare(`DELETE FROM sessions WHERE id = ?`).run(sessionId);
    const actor = this.getUserById(ownerUserId);
    this.recordAudit({
      actorUserId: ownerUserId,
      actorUsername: actor?.username ?? null,
      action: 'auth.session_revoked',
      targetType: 'session',
      targetId: sessionId,
      ipAddress,
    });
    return true;
  }

  listUserSessions(userId: string, currentSessionId?: string): AuthSessionInfo[] {
    const now = Date.now();
    const rows = this.db
      .prepare(
        `SELECT id, created_at, expires_at, last_seen_at, user_agent, ip_address
         FROM sessions
         WHERE user_id = ? AND expires_at > ?
         ORDER BY last_seen_at DESC`,
      )
      .all(userId, now) as Array<{
      id: string;
      created_at: number;
      expires_at: number;
      last_seen_at: number;
      user_agent: string | null;
      ip_address: string | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      createdAt: Number(r.created_at),
      expiresAt: Number(r.expires_at),
      lastSeenAt: Number(r.last_seen_at),
      userAgent: r.user_agent,
      ipAddress: r.ip_address,
      current: r.id === currentSessionId,
    }));
  }

  updateProfile(
    userId: string,
    patch: { displayName?: string; email?: string },
    ipAddress?: string,
  ): AuthUser {
    const existing = this.db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as unknown as
      | UserRow
      | undefined;
    if (!existing) {
      throw new AuthHttpError(404, 'User account not found.');
    }

    let nextDisplayName = existing.display_name;
    let nextEmail = existing.email;
    try {
      if (patch.displayName !== undefined) {
        nextDisplayName = validateDisplayName(patch.displayName);
      }
      if (patch.email !== undefined) {
        nextEmail = validateEmail(patch.email);
      }
    } catch (err) {
      throw new AuthHttpError(400, err instanceof Error ? err.message : String(err));
    }

    this.validateUniqueUserFields(existing.username, nextEmail, userId);

    const now = Date.now();
    this.db
      .prepare(`UPDATE users SET display_name = ?, email = ?, updated_at = ? WHERE id = ?`)
      .run(nextDisplayName, nextEmail, now, userId);

    const updated = this.getUserById(userId)!;
    this.recordAudit({
      actorUserId: updated.id,
      actorUsername: updated.username,
      action: 'profile.update',
      targetType: 'user',
      targetId: updated.id,
      details: { displayName: updated.displayName, email: updated.email },
      ipAddress,
    });
    return updated;
  }

  changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
    currentSessionId?: string,
    ipAddress?: string,
  ): void {
    const existing = this.db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as unknown as
      | UserRow
      | undefined;
    if (!existing) {
      throw new AuthHttpError(404, 'User account not found.');
    }

    if (!verifyPassword(currentPassword, existing.password_hash)) {
      throw new AuthHttpError(401, 'Current password is incorrect.');
    }

    let validatedNew: string;
    try {
      validatedNew = validatePassword(newPassword);
    } catch (err) {
      throw new AuthHttpError(400, err instanceof Error ? err.message : String(err));
    }

    const now = Date.now();
    this.db
      .prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`)
      .run(hashPassword(validatedNew), now, userId);

    if (currentSessionId) {
      this.db
        .prepare(`DELETE FROM sessions WHERE user_id = ? AND id != ?`)
        .run(userId, currentSessionId);
    } else {
      this.db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(userId);
    }

    this.recordAudit({
      actorUserId: existing.id,
      actorUsername: existing.username,
      action: 'auth.password_change',
      targetType: 'user',
      targetId: existing.id,
      ipAddress,
    });
  }

  listUsers(filter?: {
    q?: string;
    role?: UserRole | 'all';
    status?: UserStatus | 'all';
  }): AdminUserSummary[] {
    const rows = this.db
      .prepare(
        `SELECT u.*, COUNT(v.composition_id) AS video_count
         FROM users u
         LEFT JOIN video_ownership v ON v.owner_user_id = u.id
         GROUP BY u.id
         ORDER BY u.created_at ASC`,
      )
      .all() as unknown as Array<UserRow & { video_count: number }>;

    const q = filter?.q?.trim().toLowerCase() ?? '';
    const roleFilter = filter?.role && filter.role !== 'all' ? filter.role : null;
    const statusFilter = filter?.status && filter.status !== 'all' ? filter.status : null;

    return rows
      .map((row) => ({
        ...rowToAuthUser(row),
        videoCount: Number(row.video_count ?? 0),
      }))
      .filter((u) => {
        if (roleFilter && u.role !== roleFilter) return false;
        if (statusFilter && u.status !== statusFilter) return false;
        if (q) {
          const hay = `${u.username} ${u.displayName} ${u.email}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }

  adminCreateUser(
    actor: AuthUser,
    input: AdminCreateUserRequest,
    ipAddress?: string,
  ): AdminUserSummary {
    const role: UserRole = input.role === 'admin' ? 'admin' : 'member';
    const user = this.insertUserRow({
      username: input.username,
      email: input.email,
      displayName: input.displayName,
      role,
      password: input.password,
      lastLoginAt: null,
    });

    this.recordAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'user.create',
      targetType: 'user',
      targetId: user.id,
      details: { username: user.username, role: user.role },
      ipAddress,
    });

    return { ...user, videoCount: 0 };
  }

  private countOtherActiveAdmins(excludeUserId: string): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND status = 'active' AND id != ?`,
      )
      .get(excludeUserId) as { cnt: number } | undefined;
    return Number(row?.cnt ?? 0);
  }

  adminUpdateUser(
    actor: AuthUser,
    targetUserId: string,
    patch: AdminUpdateUserRequest,
    ipAddress?: string,
  ): AdminUserSummary {
    const existing = this.db.prepare(`SELECT * FROM users WHERE id = ?`).get(targetUserId) as unknown as
      | UserRow
      | undefined;
    if (!existing) {
      throw new AuthHttpError(404, 'Target user not found.');
    }

    const nextRole: UserRole =
      patch.role !== undefined
        ? patch.role === 'admin'
          ? 'admin'
          : 'member'
        : existing.role === 'admin'
          ? 'admin'
          : 'member';
    const nextStatus: UserStatus =
      patch.status !== undefined
        ? patch.status === 'disabled'
          ? 'disabled'
          : 'active'
        : existing.status === 'disabled'
          ? 'disabled'
          : 'active';

    const wasActiveAdmin = existing.role === 'admin' && existing.status === 'active';
    const staysActiveAdmin = nextRole === 'admin' && nextStatus === 'active';
    if (wasActiveAdmin && !staysActiveAdmin && this.countOtherActiveAdmins(targetUserId) === 0) {
      throw new AuthHttpError(400, 'Cannot demote or disable the last active admin.');
    }

    let nextDisplayName = existing.display_name;
    let nextEmail = existing.email;
    try {
      if (patch.displayName !== undefined) {
        nextDisplayName = validateDisplayName(patch.displayName);
      }
      if (patch.email !== undefined) {
        nextEmail = validateEmail(patch.email);
      }
    } catch (err) {
      throw new AuthHttpError(400, err instanceof Error ? err.message : String(err));
    }

    this.validateUniqueUserFields(existing.username, nextEmail, targetUserId);

    const now = Date.now();
    this.db
      .prepare(
        `UPDATE users
         SET display_name = ?, email = ?, role = ?, status = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(nextDisplayName, nextEmail, nextRole, nextStatus, now, targetUserId);

    if (nextStatus === 'disabled') {
      this.db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(targetUserId);
    }

    const updated = this.getUserById(targetUserId)!;
    const ownedCount = this.listOwnedCompositionIds(targetUserId).size;

    const action =
      existing.status !== nextStatus
        ? nextStatus === 'disabled'
          ? 'user.disable'
          : 'user.enable'
        : 'user.update';

    this.recordAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action,
      targetType: 'user',
      targetId: targetUserId,
      details: {
        username: updated.username,
        role: updated.role,
        status: updated.status,
      },
      ipAddress,
    });

    return { ...updated, videoCount: ownedCount };
  }

  adminResetPassword(
    actor: AuthUser,
    targetUserId: string,
    newPassword: string,
    ipAddress?: string,
  ): void {
    const existing = this.db.prepare(`SELECT * FROM users WHERE id = ?`).get(targetUserId) as unknown as
      | UserRow
      | undefined;
    if (!existing) {
      throw new AuthHttpError(404, 'Target user not found.');
    }

    let validated: string;
    try {
      validated = validatePassword(newPassword);
    } catch (err) {
      throw new AuthHttpError(400, err instanceof Error ? err.message : String(err));
    }

    const now = Date.now();
    this.db
      .prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`)
      .run(hashPassword(validated), now, targetUserId);

    // Revoke all active sessions so the user must re-authenticate with the reset password
    this.db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(targetUserId);

    this.recordAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'user.reset_password',
      targetType: 'user',
      targetId: targetUserId,
      details: { username: existing.username },
      ipAddress,
    });
  }

  adminDeleteUser(
    actor: AuthUser,
    targetUserId: string,
    options?: { videoDisposition?: DeletedUserVideoDisposition },
    ipAddress?: string,
  ): { deletedUsername: string; ownedCompositionIds: string[]; disposition: DeletedUserVideoDisposition } {
    if (actor.id === targetUserId) {
      throw new AuthHttpError(400, 'You cannot delete your own account while signed in.');
    }

    const existing = this.db.prepare(`SELECT * FROM users WHERE id = ?`).get(targetUserId) as unknown as
      | UserRow
      | undefined;
    if (!existing) {
      throw new AuthHttpError(404, 'Target user not found.');
    }

    if (
      existing.role === 'admin' &&
      existing.status === 'active' &&
      this.countOtherActiveAdmins(targetUserId) === 0
    ) {
      throw new AuthHttpError(400, 'Cannot delete the last active admin.');
    }

    const disposition: DeletedUserVideoDisposition =
      options?.videoDisposition === 'delete' ? 'delete' : 'reassign_to_admin';
    const ownedIds = Array.from(this.listOwnedCompositionIds(targetUserId));

    if (disposition === 'reassign_to_admin' && ownedIds.length > 0) {
      this.reassignUserVideos(targetUserId, actor.id);
    }

    // Foreign keys cascade sessions and remaining ownership rows if disposition === 'delete'
    this.db.prepare(`DELETE FROM users WHERE id = ?`).run(targetUserId);

    this.recordAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'user.delete',
      targetType: 'user',
      targetId: targetUserId,
      details: {
        deletedUsername: existing.username,
        disposition,
        affectedVideos: ownedIds,
      },
      ipAddress,
    });

    return {
      deletedUsername: existing.username,
      ownedCompositionIds: ownedIds,
      disposition,
    };
  }

  assignVideoOwner(compositionId: string, ownerUserId: string): void {
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO video_ownership (composition_id, owner_user_id, created_at, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(composition_id) DO UPDATE SET owner_user_id = excluded.owner_user_id, updated_at = excluded.updated_at`,
      )
      .run(compositionId, ownerUserId, now, now);
  }

  getVideoOwner(compositionId: string): string | null {
    const row = this.db
      .prepare(`SELECT owner_user_id FROM video_ownership WHERE composition_id = ?`)
      .get(compositionId) as { owner_user_id: string } | undefined;
    return row?.owner_user_id ?? null;
  }

  isVideoOwnedBy(compositionId: string, userId: string): boolean {
    const owner = this.getVideoOwner(compositionId);
    return owner === userId;
  }

  listOwnedCompositionIds(userId: string): Set<string> {
    const rows = this.db
      .prepare(`SELECT composition_id FROM video_ownership WHERE owner_user_id = ?`)
      .all(userId) as Array<{ composition_id: string }>;
    return new Set(rows.map((r) => r.composition_id));
  }

  removeVideoOwnership(compositionId: string): void {
    this.db.prepare(`DELETE FROM video_ownership WHERE composition_id = ?`).run(compositionId);
  }

  reassignUserVideos(fromUserId: string, toUserId: string): string[] {
    const owned = Array.from(this.listOwnedCompositionIds(fromUserId));
    if (owned.length === 0) return [];
    const now = Date.now();
    this.db
      .prepare(`UPDATE video_ownership SET owner_user_id = ?, updated_at = ? WHERE owner_user_id = ?`)
      .run(toUserId, now, fromUserId);
    return owned;
  }

  claimUnownedCompositions(userId: string): string[] {
    const candidates = scanProjectCompositionIds(this.projectRoot);
    const claimed: string[] = [];
    const now = Date.now();
    const stmt = this.db.prepare(
      `INSERT OR IGNORE INTO video_ownership (composition_id, owner_user_id, created_at, updated_at)
       VALUES (?, ?, ?, ?)`,
    );
    for (const compId of candidates) {
      const res = stmt.run(compId, userId, now, now);
      if (Number(res.changes ?? 0) > 0) {
        claimed.push(compId);
      }
    }
    return claimed;
  }

  recordAudit(entry: {
    actorUserId: string | null;
    actorUsername: string | null;
    action: string;
    targetType?: string | null;
    targetId?: string | null;
    details?: Record<string, unknown> | null;
    ipAddress?: string | null;
  }): AuditLogEntry {
    const id = randomUUID();
    const timestamp = Date.now();
    const detailsJson = entry.details ? JSON.stringify(entry.details) : null;
    this.db
      .prepare(
        `INSERT INTO audit_logs (id, timestamp, actor_user_id, actor_username, action, target_type, target_id, details_json, ip_address)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        timestamp,
        entry.actorUserId,
        entry.actorUsername,
        entry.action,
        entry.targetType ?? null,
        entry.targetId ?? null,
        detailsJson,
        entry.ipAddress ?? null,
      );

    return {
      id,
      timestamp,
      actorUserId: entry.actorUserId,
      actorUsername: entry.actorUsername,
      action: entry.action,
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      details: entry.details ?? null,
      ipAddress: entry.ipAddress ?? null,
    };
  }

  listAuditLogs(query?: AuditLogQuery): { logs: AuditLogEntry[]; total: number } {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (query?.action && query.action !== 'all') {
      conditions.push(`action = ?`);
      params.push(query.action);
    }
    if (query?.actor) {
      conditions.push(`(actor_user_id = ? OR actor_username = ? COLLATE NOCASE)`);
      params.push(query.actor, query.actor);
    }
    if (query?.q && query.q.trim()) {
      const like = `%${query.q.trim()}%`;
      conditions.push(
        `(action LIKE ? OR COALESCE(actor_username, '') LIKE ? OR COALESCE(target_id, '') LIKE ? OR COALESCE(details_json, '') LIKE ?)`,
      );
      params.push(like, like, like, like);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM audit_logs ${where}`)
      .get(...params) as { cnt: number } | undefined;
    const total = Number(countRow?.cnt ?? 0);

    const limit = Math.min(200, Math.max(1, Number(query?.limit ?? 50)));
    const offset = Math.max(0, Number(query?.offset ?? 0));

    const rows = this.db
      .prepare(
        `SELECT id, timestamp, actor_user_id, actor_username, action, target_type, target_id, details_json, ip_address
         FROM audit_logs
         ${where}
         ORDER BY timestamp DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset) as Array<{
      id: string;
      timestamp: number;
      actor_user_id: string | null;
      actor_username: string | null;
      action: string;
      target_type: string | null;
      target_id: string | null;
      details_json: string | null;
      ip_address: string | null;
    }>;

    const logs: AuditLogEntry[] = rows.map((row) => {
      let details: Record<string, unknown> | null = null;
      if (row.details_json) {
        try {
          details = JSON.parse(row.details_json) as Record<string, unknown>;
        } catch {
          details = null;
        }
      }
      return {
        id: row.id,
        timestamp: Number(row.timestamp),
        actorUserId: row.actor_user_id,
        actorUsername: row.actor_username,
        action: row.action,
        targetType: row.target_type,
        targetId: row.target_id,
        details,
        ipAddress: row.ip_address,
      };
    });

    return { logs, total };
  }

  getAdminAiSettings(): PersistedAdminAiSettings | null {
    const row = this.db
      .prepare(`SELECT value FROM app_settings WHERE key = 'admin_ai_settings'`)
      .get() as { value: string } | undefined;
    if (!row?.value) return null;
    try {
      const parsed = JSON.parse(row.value) as PersistedAdminAiSettings;
      if (!parsed || typeof parsed !== 'object' || !parsed.provider) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  setAdminAiSettings(
    input: UpdateAdminAiSettingsRequest,
    actor?: AuthUser | null,
    ipAddress?: string,
  ): PersistedAdminAiSettings {
    const existing = this.getAdminAiSettings();
    const nextApiKeys: NonNullable<PersistedAdminAiSettings['apiKeys']> = {
      ...(existing?.apiKeys ?? {}),
    };
    const nextBaseUrls: NonNullable<PersistedAdminAiSettings['baseUrls']> = {
      ...(existing?.baseUrls ?? {}),
    };

    if (input.clearApiKey === true) {
      delete nextApiKeys[input.provider];
    } else if (typeof input.apiKey === 'string' && input.apiKey.trim().length > 0) {
      nextApiKeys[input.provider] = input.apiKey.trim();
    }

    if (typeof input.baseUrl === 'string') {
      const trimmedUrl = input.baseUrl.trim();
      if (trimmedUrl) {
        nextBaseUrls[input.provider] = trimmedUrl;
      } else {
        delete nextBaseUrls[input.provider];
      }
    }

    const normalizedTemp =
      input.temperature === null
        ? null
        : typeof input.temperature === 'number' && Number.isFinite(input.temperature)
          ? Math.min(2, Math.max(0, input.temperature))
          : existing?.temperature;

    const now = Date.now();
    const saved: PersistedAdminAiSettings = {
      provider: input.provider,
      ...(typeof input.model === 'string' && input.model.trim().length > 0
        ? { model: input.model.trim() }
        : {}),
      ...(nextBaseUrls[input.provider] ? { baseUrl: nextBaseUrls[input.provider] } : {}),
      ...(normalizedTemp !== undefined ? { temperature: normalizedTemp } : {}),
      apiKeys: nextApiKeys,
      baseUrls: nextBaseUrls,
      updatedAt: now,
      updatedBy: actor?.username ?? existing?.updatedBy,
    };

    this.db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ('admin_ai_settings', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(JSON.stringify(saved), now);

    if (actor) {
      this.recordAudit({
        actorUserId: actor.id,
        actorUsername: actor.username,
        action: 'ai.settings.update',
        targetType: 'app_settings',
        targetId: 'admin_ai_settings',
        details: {
          provider: saved.provider,
          model: saved.model ?? null,
          hasApiKey: Boolean(nextApiKeys[saved.provider]),
          temperature: saved.temperature ?? null,
        },
        ipAddress,
      });
    }

    return saved;
  }
}
