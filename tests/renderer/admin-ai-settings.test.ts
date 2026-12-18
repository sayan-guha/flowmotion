import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { UserAuthStore, startStudioServer } from '../../src/renderer/index.js';
import type { AiProviderCallInput } from '../../src/renderer/index.js';

function extractCookie(res: Response): string {
  const raw = res.headers.get('set-cookie') ?? '';
  return raw.split(';')[0] ?? '';
}

describe('Admin-Only Persistent AI Provider / Model / API Key Settings', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('persists Admin AI settings across server restarts, blocks Member mutations/models, enforces Admin config on Member chat, and omits keys from responses and audit logs', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-admin-ai-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, {
      recursive: true,
      filter: (src) => !/[\\/]\.flowmotion(?:[\\/]|$)/.test(src),
    });

    const capturedProviderCalls: AiProviderCallInput[] = [];
    const entryPoint = join(workDir, 'src', 'index.tsx');

    // 1. Start server #1 and complete First-Run Admin setup
    const server1 = await startStudioServer({
      entryPoint,
      port: 0,
      auth: true,
      aiProviderOverride: async (input) => {
        capturedProviderCalls.push(input);
        return {
          provider: input.provider,
          model: input.model ?? 'gpt-4o-mini',
          text: JSON.stringify({
            questions: [{ id: 'q1', question: 'What mood?', suggestions: ['Bold'] }],
          }),
        };
      },
    });
    let server1Closed = false;
    cleanups.push(async () => {
      if (!server1Closed) {
        await server1.close();
      }
    });

    const setupRes = await fetch(`${server1.url}__flowmotion/api/auth/setup`, {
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

    // 2. Admin saves provider, model, API key, and temperature globally
    const saveRes = await fetch(`${server1.url}__flowmotion/api/ai/admin-settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        provider: 'openai',
        model: 'gpt-4o-mini',
        apiKey: 'sk-admin-secret-999',
        temperature: 0.3,
      }),
    });
    expect(saveRes.status).toBe(200);
    const saveText = await saveRes.text();
    expect(saveText).not.toContain('sk-admin-secret-999');
    const saveJson = JSON.parse(saveText) as {
      adminManaged: boolean;
      canManageAiSettings: boolean;
      settings: {
        provider: string;
        model?: string;
        temperature?: number | null;
        hasApiKey: boolean;
        configuredProviders: string[];
      } | null;
    };
    expect(saveJson.adminManaged).toBe(true);
    expect(saveJson.canManageAiSettings).toBe(true);
    expect(saveJson.settings?.provider).toBe('openai');
    expect(saveJson.settings?.model).toBe('gpt-4o-mini');
    expect(saveJson.settings?.temperature).toBe(0.3);
    expect(saveJson.settings?.hasApiKey).toBe(true);
    expect(saveJson.settings?.configuredProviders).toContain('openai');

    // Create Member account while server #1 is running
    const createBobRes = await fetch(`${server1.url}__flowmotion/api/auth/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        username: 'bob',
        email: 'bob@flowmotion.local',
        displayName: 'Bob Member',
        password: 'BobPassword123!',
        role: 'member',
      }),
    });
    expect(createBobRes.status).toBe(201);

    // 3. Restart server #2 against the same workspace and verify persistence
    await server1.close();
    server1Closed = true;

    const server2 = await startStudioServer({
      entryPoint,
      port: 0,
      auth: true,
      aiProviderOverride: async (input) => {
        capturedProviderCalls.push(input);
        return {
          provider: input.provider,
          model: input.model ?? 'gpt-4o-mini',
          text: JSON.stringify({
            questions: [{ id: 'q1', question: 'Target audience?', suggestions: ['Creators'] }],
          }),
        };
      },
    });
    cleanups.push(server2.close);

    // Login as Admin and Member on restarted server
    const adminLoginRes = await fetch(`${server2.url}__flowmotion/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin', password: 'AdminPassword123!' }),
    });
    expect(adminLoginRes.status).toBe(200);
    const adminCookie2 = extractCookie(adminLoginRes);

    const adminPersistedRes = await fetch(`${server2.url}__flowmotion/api/ai/admin-settings`, {
      headers: { Cookie: adminCookie2 },
    });
    expect(adminPersistedRes.status).toBe(200);
    const adminPersistedText = await adminPersistedRes.text();
    expect(adminPersistedText).not.toContain('sk-admin-secret-999');
    const adminPersisted = JSON.parse(adminPersistedText) as {
      canManageAiSettings: boolean;
      settings: { provider: string; model?: string; temperature?: number | null; hasApiKey: boolean } | null;
    };
    expect(adminPersisted.canManageAiSettings).toBe(true);
    expect(adminPersisted.settings?.provider).toBe('openai');
    expect(adminPersisted.settings?.model).toBe('gpt-4o-mini');
    expect(adminPersisted.settings?.temperature).toBe(0.3);
    expect(adminPersisted.settings?.hasApiKey).toBe(true);

    const bobLoginRes = await fetch(`${server2.url}__flowmotion/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'bob', password: 'BobPassword123!' }),
    });
    expect(bobLoginRes.status).toBe(200);
    const bobCookie = extractCookie(bobLoginRes);

    // 4. Member /ai/status shows persisted Admin metadata, canManageAiSettings: false, and no secret key
    const bobStatusRes = await fetch(`${server2.url}__flowmotion/api/ai/status`, {
      headers: { Cookie: bobCookie },
    });
    expect(bobStatusRes.status).toBe(200);
    const bobStatusText = await bobStatusRes.text();
    expect(bobStatusText).not.toContain('sk-admin-secret-999');
    const bobStatusJson = JSON.parse(bobStatusText) as {
      adminManaged?: boolean;
      canManageAiSettings?: boolean;
      adminSettings?: {
        provider: string;
        model?: string;
        temperature?: number | null;
        hasApiKey: boolean;
      } | null;
    };
    expect(bobStatusJson.adminManaged).toBe(true);
    expect(bobStatusJson.canManageAiSettings).toBe(false);
    expect(bobStatusJson.adminSettings?.provider).toBe('openai');
    expect(bobStatusJson.adminSettings?.model).toBe('gpt-4o-mini');
    expect(bobStatusJson.adminSettings?.temperature).toBe(0.3);
    expect(bobStatusJson.adminSettings?.hasApiKey).toBe(true);

    // 5. Member cannot modify admin settings or enumerate models
    const bobPutRes = await fetch(`${server2.url}__flowmotion/api/ai/admin-settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        apiKey: 'hijack-key',
      }),
    });
    expect(bobPutRes.status).toBe(403);

    const bobModelsRes = await fetch(`${server2.url}__flowmotion/api/ai/models`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({ provider: 'openai' }),
    });
    expect(bobModelsRes.status).toBe(403);

    // 6. Member /ai/chat strictly enforces Admin settings even if client sends spoofed settings
    const bobCreateRes = await fetch(`${server2.url}__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({ compositionId: 'BobManagedClip', theme: 'blank' }),
    });
    expect(bobCreateRes.status).toBe(200);

    const bobChatRes = await fetch(`${server2.url}__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({
        prompt: 'Create a launch reel',
        stage: 'questions',
        activeCompositionId: 'BobManagedClip',
        settings: {
          provider: 'gemini',
          model: 'spoofed-model',
          apiKey: 'bad-client-key',
          baseUrl: 'https://evil.example.com',
          temperature: 1.9,
        },
      }),
    });
    expect(bobChatRes.status).toBe(200);
    expect(capturedProviderCalls.length).toBeGreaterThanOrEqual(1);
    const lastCall = capturedProviderCalls[capturedProviderCalls.length - 1]!;
    expect(lastCall.provider).toBe('openai');
    expect(lastCall.model).toBe('gpt-4o-mini');
    expect(lastCall.apiKey).toBe('sk-admin-secret-999');
    expect(lastCall.temperature).toBe(0.3);
    expect(lastCall.baseUrl).toBeUndefined();

    // 7. Audit log records ai.settings.update without plaintext API keys
    const store = new UserAuthStore(workDir);
    try {
      const { logs } = store.listAuditLogs({ limit: 50 });
      const settingsLogs = logs.filter((entry) => entry.action === 'ai.settings.update');
      expect(settingsLogs.length).toBeGreaterThanOrEqual(1);
      expect(JSON.stringify(settingsLogs)).not.toContain('sk-admin-secret-999');
    } finally {
      store.close();
    }
  });
});
