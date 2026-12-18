import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  UserAuthStore,
  hashPassword,
  startStudioServer,
  verifyPassword,
} from '../../src/renderer/index.js';

function extractCookie(res: Response): string {
  const raw = res.headers.get('set-cookie') ?? '';
  return raw.split(';')[0] ?? '';
}

describe('SQLite User Management & Strict Per-User Isolation', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('hashes and verifies passwords with scrypt + salt cleanly', () => {
    const h1 = hashPassword('StrongPass!23');
    const h2 = hashPassword('StrongPass!23');
    expect(h1).not.toBe(h2);
    expect(h1.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('StrongPass!23', h1)).toBe(true);
    expect(verifyPassword('WrongPass!23', h1)).toBe(false);
  });

  it('enforces first-run Admin setup, RBAC, session revocation, audit logs, and strict per-user video isolation', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-auth-server-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, {
      recursive: true,
      filter: (src) => !/[\\/]\.flowmotion(?:[\\/]|$)/.test(src),
    });

    const server = await startStudioServer({
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      auth: true,
    });
    cleanups.push(server.close);

    // 1. Unauthenticated API access is blocked with 401
    const unauthVideos = await fetch(`${server.url}__flowmotion/api/ai/videos`);
    expect(unauthVideos.status).toBe(401);
    const unauthExports = await fetch(`${server.url}__flowmotion/api/export/jobs`);
    expect(unauthExports.status).toBe(401);

    const statusInitial = await fetch(`${server.url}__flowmotion/api/auth/status`);
    expect(statusInitial.status).toBe(200);
    expect(await statusInitial.json()).toEqual({
      authEnabled: true,
      initialized: false,
      selfSignupEnabled: false,
      user: null,
    });

    // 2. First-run setup creates Admin, claims pre-existing compositions, and sets session cookie
    const setupRes = await fetch(`${server.url}__flowmotion/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        email: 'admin@flowmotion.local',
        displayName: 'Studio Admin',
        password: 'AdminPassword123!',
      }),
    });
    expect(setupRes.status).toBe(200);
    const adminCookie = extractCookie(setupRes);
    expect(adminCookie).toContain('fm_session=');
    const setupJson = (await setupRes.json()) as {
      user: { id: string; username: string; role: string };
      initialized: boolean;
    };
    expect(setupJson.user.role).toBe('admin');
    expect(setupJson.initialized).toBe(true);

    // Second setup attempt must fail with 409
    const secondSetup = await fetch(`${server.url}__flowmotion/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'attacker',
        email: 'att@flowmotion.local',
        displayName: 'Attacker',
        password: 'Password123!',
      }),
    });
    expect(secondSetup.status).toBe(409);

    // Admin sees claimed example compositions (e.g. HelloFlowmotion)
    const adminVideosRes = await fetch(`${server.url}__flowmotion/api/ai/videos`, {
      headers: { Cookie: adminCookie },
    });
    expect(adminVideosRes.status).toBe(200);
    const adminVideos = (await adminVideosRes.json()) as {
      videos: Array<{ compositionId: string }>;
    };
    expect(adminVideos.videos.some((v) => v.compositionId === 'HelloFlowmotion')).toBe(true);

    // 3. Self-signup is disabled by default -> 403; Admin toggles it on -> Member can register
    const blockedReg = await fetch(`${server.url}__flowmotion/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'bob',
        email: 'bob@example.com',
        displayName: 'Bob',
        password: 'BobPassword123!',
      }),
    });
    expect(blockedReg.status).toBe(403);

    const toggleRes = await fetch(`${server.url}__flowmotion/api/auth/admin/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ selfSignupEnabled: true }),
    });
    expect(toggleRes.status).toBe(200);

    const bobReg = await fetch(`${server.url}__flowmotion/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'bob',
        email: 'bob@example.com',
        displayName: 'Bob Creator',
        password: 'BobPassword123!',
      }),
    });
    expect(bobReg.status).toBe(200);
    const bobCookie = extractCookie(bobReg);
    const bobData = (await bobReg.json()) as { user: { id: string; role: string } };
    expect(bobData.user.role).toBe('member');

    // 4. Member RBAC check: Member cannot access admin routes
    const memberAdminAttempt = await fetch(`${server.url}__flowmotion/api/auth/admin/users`, {
      headers: { Cookie: bobCookie },
    });
    expect(memberAdminAttempt.status).toBe(403);

    // 5. Strict per-user isolation: Bob sees 0 videos initially and gets 403 accessing Admin's video
    const bobVideosEmpty = await fetch(`${server.url}__flowmotion/api/ai/videos`, {
      headers: { Cookie: bobCookie },
    });
    expect(bobVideosEmpty.status).toBe(200);
    expect((await bobVideosEmpty.json()).videos).toEqual([]);

    const bobSourceForbidden = await fetch(
      `${server.url}__flowmotion/api/ai/source/HelloFlowmotion`,
      { headers: { Cookie: bobCookie } },
    );
    expect(bobSourceForbidden.status).toBe(403);

    const bobEditForbidden = await fetch(`${server.url}__flowmotion/api/ai/edit-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({
        compositionId: 'HelloFlowmotion',
        oldText: 'Flowmotion',
        newText: 'Hacked',
      }),
    });
    expect(bobEditForbidden.status).toBe(403);

    const bobExportForbidden = await fetch(`${server.url}__flowmotion/api/export/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({ compositionId: 'HelloFlowmotion' }),
    });
    expect(bobExportForbidden.status).toBe(403);

    // 6. Bob creates his own video -> strictly isolated to Bob
    const bobCreateRes = await fetch(`${server.url}__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({ compositionId: 'BobClip', theme: 'blank' }),
    });
    expect(bobCreateRes.status).toBe(200);

    const bobVideosAfter = await fetch(`${server.url}__flowmotion/api/ai/videos`, {
      headers: { Cookie: bobCookie },
    });
    const bobList = (await bobVideosAfter.json()) as {
      videos: Array<{ compositionId: string }>;
    };
    expect(bobList.videos.map((v) => v.compositionId)).toEqual(['BobClip']);

    // Even Admin cannot access Bob's strictly isolated video endpoints
    const adminAccessBob = await fetch(`${server.url}__flowmotion/api/ai/source/BobClip`, {
      headers: { Cookie: adminCookie },
    });
    expect(adminAccessBob.status).toBe(403);

    // 7. Guard against demoting/disabling last active Admin & disabling revokes Member session
    const lastAdminDemote = await fetch(
      `${server.url}__flowmotion/api/auth/admin/users/${setupJson.user.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ role: 'member' }),
      },
    );
    expect(lastAdminDemote.status).toBe(400);

    const disableBob = await fetch(
      `${server.url}__flowmotion/api/auth/admin/users/${bobData.user.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ status: 'disabled' }),
      },
    );
    expect(disableBob.status).toBe(200);

    // Disabled Bob's active cookie is rejected immediately
    const bobRevoked = await fetch(`${server.url}__flowmotion/api/ai/videos`, {
      headers: { Cookie: bobCookie },
    });
    expect(bobRevoked.status).toBe(401);

    // 8. Admin deletes Bob with videoDisposition: 'delete' -> removes BobClip from Root.tsx & disk
    expect(existsSync(join(workDir, 'src', 'compositions', 'BobClip.tsx'))).toBe(true);
    const deleteBobRes = await fetch(
      `${server.url}__flowmotion/api/auth/admin/users/${bobData.user.id}`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ videoDisposition: 'delete' }),
      },
    );
    expect(deleteBobRes.status).toBe(200);
    expect(existsSync(join(workDir, 'src', 'compositions', 'BobClip.tsx'))).toBe(false);
    const rootAfterDelete = await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8');
    expect(rootAfterDelete).not.toContain('BobClip');

    // 9. Audit log contains setup, settings, register, video.create, disable, delete events
    const auditRes = await fetch(`${server.url}__flowmotion/api/auth/admin/audit-logs`, {
      headers: { Cookie: adminCookie },
    });
    expect(auditRes.status).toBe(200);
    const auditJson = (await auditRes.json()) as {
      logs: Array<{ action: string }>;
      total: number;
    };
    const actions = new Set(auditJson.logs.map((l) => l.action));
    expect(actions.has('auth.setup_admin')).toBe(true);
    expect(actions.has('settings.update')).toBe(true);
    expect(actions.has('auth.register')).toBe(true);
    expect(actions.has('video.create')).toBe(true);
    expect(actions.has('user.disable')).toBe(true);
    expect(actions.has('user.delete')).toBe(true);
  });

  it('persists SQLite users and sessions cleanly across UserAuthStore reloads', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-auth-store-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    const store1 = new UserAuthStore(workDir);
    const setup = store1.setupInitialAdmin({
      username: 'owner',
      email: 'owner@example.com',
      displayName: 'Owner',
      password: 'OwnerPassword1!',
    });
    store1.assignVideoOwner('DemoVideo', setup.user.id);
    store1.close();

    const store2 = new UserAuthStore(workDir);
    cleanups.push(async () => store2.close());

    expect(store2.isInitialized()).toBe(true);
    const session = store2.getSessionByToken(setup.token);
    expect(session?.user.username).toBe('owner');
    expect(store2.isVideoOwnedBy('DemoVideo', setup.user.id)).toBe(true);
  });
});
