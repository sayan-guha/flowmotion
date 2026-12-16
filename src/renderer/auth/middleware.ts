import type { IncomingMessage, ServerResponse } from 'node:http';
import { migrateLegacySessionsToUser, moveUserSessionsToUser } from '../ai/sessions.js';
import { AuthHttpError, UserAuthStore } from './store.js';
import type {
  AdminCreateUserRequest,
  AdminDeleteUserRequest,
  AdminResetPasswordRequest,
  AdminSettingsUpdateRequest,
  AdminUpdateUserRequest,
  AuthLoginRequest,
  AuthRegisterRequest,
  AuthSetupRequest,
  AuthStatusResponse,
  AuthUser,
  ChangePasswordRequest,
  UpdateProfileRequest,
} from './types.js';

export const STUDIO_AUTH_BASE_PATH = '/__flowmotion/api/auth';
export const SESSION_COOKIE_NAME = 'fm_session';
const SESSION_COOKIE_MAX_AGE_SEC = 7 * 24 * 60 * 60;

export type AuthConnectMiddleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
) => void;

export interface AuthenticatedRequest extends IncomingMessage {
  flowmotionUser?: AuthUser;
  flowmotionSessionId?: string;
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {} as T;
  }
  return JSON.parse(raw) as T;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setSessionCookie(res: ServerResponse, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE_SEC}`,
  );
}

function clearSessionCookie(res: ServerResponse): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
  );
}

function getClientIp(req: IncomingMessage): string | undefined {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0]?.trim();
  }
  return req.socket?.remoteAddress ?? undefined;
}

function getUserAgent(req: IncomingMessage): string | undefined {
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' && ua.trim() ? ua.slice(0, 240) : undefined;
}

/**
 * Mounts `/__flowmotion/api/auth/*` endpoints and gates `/__flowmotion/api/ai/*`
 * and `/__flowmotion/api/export/*` behind authenticated HttpOnly cookie sessions.
 */
export function createStudioAuthMiddleware({
  projectRoot,
  authStore,
  authEnabled = true,
  onDeleteUserVideos,
}: {
  projectRoot: string;
  authStore?: UserAuthStore;
  authEnabled?: boolean;
  onDeleteUserVideos?: (compositionIds: string[]) => Promise<void>;
}): AuthConnectMiddleware {
  return (req, res, next) => {
    const urlObj = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = urlObj.pathname;

    if (!authEnabled || !authStore) {
      if (pathname === `${STUDIO_AUTH_BASE_PATH}/status` && req.method === 'GET') {
        const status: AuthStatusResponse = {
          authEnabled: false,
          initialized: true,
          selfSignupEnabled: false,
          user: null,
        };
        sendJson(res, 200, status);
        return;
      }
      next();
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const sessionToken = cookies[SESSION_COOKIE_NAME] ?? '';
    const resolved = sessionToken ? authStore.getSessionByToken(sessionToken) : null;
    if (resolved) {
      (req as AuthenticatedRequest).flowmotionUser = resolved.user;
      (req as AuthenticatedRequest).flowmotionSessionId = resolved.sessionId;
    }

    if (!pathname.startsWith(STUDIO_AUTH_BASE_PATH)) {
      const isProtectedApi =
        pathname.startsWith('/__flowmotion/api/ai') ||
        pathname.startsWith('/__flowmotion/api/export');
      if (isProtectedApi && !resolved) {
        sendJson(res, 401, { error: 'Authentication required. Please sign in.' });
        return;
      }
      next();
      return;
    }

    const subRoute = pathname.slice(STUDIO_AUTH_BASE_PATH.length);
    const ipAddress = getClientIp(req);
    const userAgent = getUserAgent(req);

    void (async () => {
      try {
        // Public status
        if (req.method === 'GET' && subRoute === '/status') {
          const status: AuthStatusResponse = {
            authEnabled: true,
            initialized: authStore.isInitialized(),
            selfSignupEnabled: authStore.getSelfSignupEnabled(),
            user: resolved?.user ?? null,
          };
          sendJson(res, 200, status);
          return;
        }

        // First-run initial Admin bootstrap
        if (req.method === 'POST' && subRoute === '/setup') {
          const body = await readJsonBody<Partial<AuthSetupRequest>>(req);
          const created = authStore.setupInitialAdmin(
            {
              username: body.username ?? '',
              email: body.email ?? '',
              displayName: body.displayName ?? '',
              password: body.password ?? '',
            },
            { userAgent, ipAddress },
          );
          await migrateLegacySessionsToUser(projectRoot, created.user.id);
          setSessionCookie(res, created.token);
          sendJson(res, 200, {
            user: created.user,
            initialized: true,
            selfSignupEnabled: authStore.getSelfSignupEnabled(),
          });
          return;
        }

        // Password login
        if (req.method === 'POST' && subRoute === '/login') {
          const body = await readJsonBody<Partial<AuthLoginRequest>>(req);
          const authed = authStore.authenticate(body.identifier ?? '', body.password ?? '', {
            userAgent,
            ipAddress,
          });
          setSessionCookie(res, authed.token);
          sendJson(res, 200, {
            user: authed.user,
            initialized: true,
            selfSignupEnabled: authStore.getSelfSignupEnabled(),
          });
          return;
        }

        // Conditional Member self-registration
        if (req.method === 'POST' && subRoute === '/register') {
          const body = await readJsonBody<Partial<AuthRegisterRequest>>(req);
          const registered = authStore.registerMember(
            {
              username: body.username ?? '',
              email: body.email ?? '',
              displayName: body.displayName ?? '',
              password: body.password ?? '',
            },
            { userAgent, ipAddress },
          );
          setSessionCookie(res, registered.token);
          sendJson(res, 200, {
            user: registered.user,
            initialized: true,
            selfSignupEnabled: authStore.getSelfSignupEnabled(),
          });
          return;
        }

        // Sign out
        if (req.method === 'POST' && subRoute === '/logout') {
          if (sessionToken) {
            authStore.revokeSessionByToken(sessionToken, resolved?.user ?? null, ipAddress);
          }
          clearSessionCookie(res);
          sendJson(res, 200, { ok: true });
          return;
        }

        // Require authenticated session for all /me and /admin endpoints
        if (!resolved) {
          sendJson(res, 401, { error: 'Authentication required.' });
          return;
        }
        const currentUser = resolved.user;
        const currentSessionId = resolved.sessionId;

        if (req.method === 'GET' && subRoute === '/me') {
          sendJson(res, 200, { user: currentUser });
          return;
        }

        if (req.method === 'PATCH' && subRoute === '/me') {
          const body = await readJsonBody<UpdateProfileRequest>(req);
          const updated = authStore.updateProfile(currentUser.id, body, ipAddress);
          sendJson(res, 200, { user: updated });
          return;
        }

        if (req.method === 'POST' && subRoute === '/me/password') {
          const body = await readJsonBody<Partial<ChangePasswordRequest>>(req);
          authStore.changePassword(
            currentUser.id,
            body.currentPassword ?? '',
            body.newPassword ?? '',
            currentSessionId,
            ipAddress,
          );
          sendJson(res, 200, { ok: true });
          return;
        }

        if (req.method === 'GET' && subRoute === '/me/sessions') {
          const sessions = authStore.listUserSessions(currentUser.id, currentSessionId);
          sendJson(res, 200, { sessions });
          return;
        }

        if (req.method === 'DELETE' && subRoute.startsWith('/me/sessions/')) {
          const targetSessionId = decodeURIComponent(subRoute.slice('/me/sessions/'.length));
          if (!targetSessionId) {
            sendJson(res, 400, { error: 'sessionId is required.' });
            return;
          }
          const removed = authStore.revokeSessionById(targetSessionId, currentUser.id, ipAddress);
          if (!removed) {
            sendJson(res, 404, { error: 'Session not found.' });
            return;
          }
          if (targetSessionId === currentSessionId) {
            clearSessionCookie(res);
          }
          sendJson(res, 200, { ok: true, revokedCurrent: targetSessionId === currentSessionId });
          return;
        }

        // Admin-only routes
        if (subRoute.startsWith('/admin')) {
          if (currentUser.role !== 'admin') {
            sendJson(res, 403, { error: 'Admin access required.' });
            return;
          }

          if (req.method === 'GET' && subRoute === '/admin/users') {
            const q = urlObj.searchParams.get('q') ?? undefined;
            const roleParam = urlObj.searchParams.get('role') ?? undefined;
            const statusParam = urlObj.searchParams.get('status') ?? undefined;
            const users = authStore.listUsers({
              q,
              role:
                roleParam === 'admin' || roleParam === 'member' || roleParam === 'all'
                  ? roleParam
                  : undefined,
              status:
                statusParam === 'active' || statusParam === 'disabled' || statusParam === 'all'
                  ? statusParam
                  : undefined,
            });
            sendJson(res, 200, {
              users,
              selfSignupEnabled: authStore.getSelfSignupEnabled(),
            });
            return;
          }

          if (req.method === 'POST' && subRoute === '/admin/users') {
            const body = await readJsonBody<Partial<AdminCreateUserRequest>>(req);
            const created = authStore.adminCreateUser(
              currentUser,
              {
                username: body.username ?? '',
                email: body.email ?? '',
                displayName: body.displayName ?? '',
                role: body.role === 'admin' ? 'admin' : 'member',
                password: body.password ?? '',
              },
              ipAddress,
            );
            sendJson(res, 201, { user: created });
            return;
          }

          if (req.method === 'PATCH' && subRoute === '/admin/settings') {
            const body = await readJsonBody<Partial<AdminSettingsUpdateRequest>>(req);
            if (typeof body.selfSignupEnabled !== 'boolean') {
              sendJson(res, 400, { error: 'selfSignupEnabled boolean is required.' });
              return;
            }
            const selfSignupEnabled = authStore.setSelfSignupEnabled(
              body.selfSignupEnabled,
              currentUser,
              ipAddress,
            );
            sendJson(res, 200, { selfSignupEnabled });
            return;
          }

          if (req.method === 'GET' && subRoute === '/admin/audit-logs') {
            const action = urlObj.searchParams.get('action') ?? undefined;
            const actor = urlObj.searchParams.get('actor') ?? undefined;
            const q = urlObj.searchParams.get('q') ?? undefined;
            const limitRaw = Number(urlObj.searchParams.get('limit') ?? '50');
            const offsetRaw = Number(urlObj.searchParams.get('offset') ?? '0');
            const result = authStore.listAuditLogs({
              action,
              actor,
              q,
              limit: Number.isFinite(limitRaw) ? limitRaw : 50,
              offset: Number.isFinite(offsetRaw) ? offsetRaw : 0,
            });
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && subRoute.startsWith('/admin/users/') && subRoute.endsWith('/reset-password')) {
            const rest = subRoute.slice('/admin/users/'.length, -'/reset-password'.length);
            const targetUserId = decodeURIComponent(rest);
            const body = await readJsonBody<Partial<AdminResetPasswordRequest>>(req);
            authStore.adminResetPassword(currentUser, targetUserId, body.newPassword ?? '', ipAddress);
            sendJson(res, 200, { ok: true });
            return;
          }

          if (req.method === 'PATCH' && subRoute.startsWith('/admin/users/')) {
            const targetUserId = decodeURIComponent(subRoute.slice('/admin/users/'.length));
            const body = await readJsonBody<AdminUpdateUserRequest>(req);
            const updated = authStore.adminUpdateUser(currentUser, targetUserId, body, ipAddress);
            sendJson(res, 200, { user: updated });
            return;
          }

          if (req.method === 'DELETE' && subRoute.startsWith('/admin/users/')) {
            const targetUserId = decodeURIComponent(subRoute.slice('/admin/users/'.length));
            const body = await readJsonBody<AdminDeleteUserRequest>(req);
            const dispositionParam = urlObj.searchParams.get('videoDisposition');
            const videoDisposition =
              body.videoDisposition === 'delete' || dispositionParam === 'delete'
                ? 'delete'
                : 'reassign_to_admin';

            const deleted = authStore.adminDeleteUser(
              currentUser,
              targetUserId,
              { videoDisposition },
              ipAddress,
            );
            if (deleted.ownedCompositionIds.length > 0) {
              if (deleted.disposition === 'reassign_to_admin') {
                await moveUserSessionsToUser(
                  projectRoot,
                  targetUserId,
                  currentUser.id,
                  deleted.ownedCompositionIds,
                );
              } else if (onDeleteUserVideos) {
                await onDeleteUserVideos(deleted.ownedCompositionIds);
              }
            }
            sendJson(res, 200, {
              ok: true,
              deletedUsername: deleted.deletedUsername,
              disposition: deleted.disposition,
              affectedVideos: deleted.ownedCompositionIds,
            });
            return;
          }
        }

        sendJson(res, 404, { error: `Unknown Studio Auth endpoint: ${req.method} ${pathname}` });
      } catch (err) {
        if (err instanceof AuthHttpError) {
          sendJson(res, err.statusCode, { error: err.message });
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        sendJson(res, 500, { error: message });
      }
    })();
  };
}
