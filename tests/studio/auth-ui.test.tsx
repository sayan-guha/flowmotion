// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Composition } from '../../src/core/index.js';
import { StudioApp } from '../../src/studio/index.js';

function AdminComp() {
  return <div>Admin Composition</div>;
}

function MemberComp() {
  return <div>Member Composition</div>;
}

function DualUserRoot() {
  return (
    <>
      <Composition
        id="AdminVideo"
        component={AdminComp}
        width={640}
        height={360}
        fps={30}
        durationInFrames={30}
      />
      <Composition
        id="MemberVideo"
        component={MemberComp}
        width={640}
        height={360}
        fps={30}
        durationInFrames={30}
      />
    </>
  );
}

describe('StudioApp AuthGate, Strict Scoping & Admin User Management UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders First-Run Admin setup, signs into Studio, and opens Admin User Management modal', async () => {
    let currentUser: {
      id: string;
      username: string;
      email: string;
      displayName: string;
      role: 'admin' | 'member';
      status: 'active' | 'disabled';
      createdAt: number;
      updatedAt: number;
      lastLoginAt: number | null;
    } | null = null;
    let initialized = false;
    let selfSignupEnabled = false;
    const usersList: Array<{
      id: string;
      username: string;
      email: string;
      displayName: string;
      role: 'admin' | 'member';
      status: 'active' | 'disabled';
      createdAt: number;
      updatedAt: number;
      lastLoginAt: number | null;
      videoCount: number;
    }> = [
      {
        id: 'u-admin',
        username: 'admin',
        email: 'admin@example.com',
        displayName: 'Admin User',
        role: 'admin',
        status: 'active',
        createdAt: 1000,
        updatedAt: 1000,
        lastLoginAt: 1000,
        videoCount: 1,
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';

        if (url.endsWith('/__flowmotion/api/auth/status')) {
          return new Response(
            JSON.stringify({
              authEnabled: true,
              initialized,
              selfSignupEnabled,
              user: currentUser,
            }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/auth/setup') && method === 'POST') {
          initialized = true;
          currentUser = { ...usersList[0]! };
          return new Response(
            JSON.stringify({ user: currentUser, initialized: true, selfSignupEnabled }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/ai/videos')) {
          return new Response(
            JSON.stringify({
              videos: [{ compositionId: 'AdminVideo', messageCount: 0, uploadCount: 0, uploadedFiles: [] }],
            }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/ai/status')) {
          return new Response(
            JSON.stringify({
              defaultProvider: 'gemini',
              projectRoot: '/project',
              providers: [
                {
                  id: 'gemini',
                  label: 'Google Gemini',
                  configured: true,
                  defaultModel: 'gemini-2.5-flash',
                  envVar: 'GEMINI_API_KEY',
                },
              ],
            }),
            { status: 200 },
          );
        }

        if (url.includes('/__flowmotion/api/auth/admin/users') && method === 'GET') {
          return new Response(
            JSON.stringify({ users: usersList, selfSignupEnabled }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/auth/admin/users') && method === 'POST') {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            username: string;
            email: string;
            displayName: string;
            role: 'admin' | 'member';
          };
          const created = {
            id: 'u-alice',
            username: body.username,
            email: body.email,
            displayName: body.displayName,
            role: body.role,
            status: 'active' as const,
            createdAt: 2000,
            updatedAt: 2000,
            lastLoginAt: null,
            videoCount: 0,
          };
          usersList.push(created);
          return new Response(JSON.stringify({ user: created }), { status: 201 });
        }

        if (url.endsWith('/__flowmotion/api/auth/admin/settings') && method === 'PATCH') {
          const body = JSON.parse(String(init?.body ?? '{}')) as { selfSignupEnabled: boolean };
          selfSignupEnabled = body.selfSignupEnabled;
          return new Response(JSON.stringify({ selfSignupEnabled }), { status: 200 });
        }

        if (url.includes('/__flowmotion/api/auth/admin/audit-logs')) {
          return new Response(
            JSON.stringify({
              logs: [
                {
                  id: 'log-1',
                  timestamp: Date.now(),
                  actorUserId: 'u-admin',
                  actorUsername: 'admin',
                  action: 'auth.setup_admin',
                  targetType: 'user',
                  targetId: 'u-admin',
                  details: null,
                  ipAddress: '127.0.0.1',
                },
              ],
              total: 1,
            }),
            { status: 200 },
          );
        }

        return new Response('{}', { status: 404 });
      }),
    );

    render(<StudioApp rootComponent={DualUserRoot} />);

    // First-run setup gate appears
    expect(await screen.findByText('Initial Admin Setup')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Display Name'), { target: { value: 'Admin User' } });
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'admin' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'AdminPassword123!' } });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'AdminPassword123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Admin Account' }));

    // Enters Studio and strictly shows AdminVideo (not MemberVideo)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'User account menu' })).toBeTruthy();
    });
    await waitFor(() => {
      expect(screen.getByText('AdminVideo')).toBeTruthy();
    });
    expect(screen.queryByText('MemberVideo')).toBeNull();

    // Open Admin User Management modal
    fireEvent.click(screen.getByRole('button', { name: 'User account menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Manage Users' }));

    const dialog = await screen.findByRole('dialog', { name: 'User Management' });
    expect(within(dialog).getByText('Admin User')).toBeTruthy();

    // Toggle self-signup
    const signupCheckbox = within(dialog).getByLabelText('Allow self-signup') as HTMLInputElement;
    expect(signupCheckbox.checked).toBe(false);
    fireEvent.click(signupCheckbox);
    expect(await within(dialog).findByText('Member self-signup enabled.')).toBeTruthy();

    // Create a Member user
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Create User' }));
    fireEvent.change(within(dialog).getByLabelText('Display Name'), {
      target: { value: 'Alice Creator' },
    });
    fireEvent.change(within(dialog).getByLabelText('Username'), { target: { value: 'alice' } });
    fireEvent.change(within(dialog).getByLabelText('Email Address'), {
      target: { value: 'alice@example.com' },
    });
    fireEvent.change(within(dialog).getByLabelText('Initial Password'), {
      target: { value: 'AlicePass123!' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create User' }));
    expect(await within(dialog).findByText('Created member "alice".')).toBeTruthy();

    // Switch to Audit Log tab
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Audit Log' }));
    expect(await within(dialog).findByText('auth.setup_admin')).toBeTruthy();
  });

  it('hides Admin controls for Members and enforces Login Gate + strict empty workspace', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';

        if (url.endsWith('/__flowmotion/api/auth/status')) {
          return new Response(
            JSON.stringify({
              authEnabled: true,
              initialized: true,
              selfSignupEnabled: false,
              user: null,
            }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/auth/login') && method === 'POST') {
          return new Response(
            JSON.stringify({
              initialized: true,
              selfSignupEnabled: false,
              user: {
                id: 'u-bob',
                username: 'bob',
                email: 'bob@example.com',
                displayName: 'Bob Member',
                role: 'member',
                status: 'active',
                createdAt: 1000,
                updatedAt: 1000,
                lastLoginAt: 1000,
              },
            }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/ai/videos')) {
          return new Response(JSON.stringify({ videos: [] }), { status: 200 });
        }

        if (url.endsWith('/__flowmotion/api/ai/status')) {
          return new Response(
            JSON.stringify({
              defaultProvider: 'gemini',
              projectRoot: '/project',
              providers: [],
            }),
            { status: 200 },
          );
        }

        return new Response('{}', { status: 404 });
      }),
    );

    render(<StudioApp rootComponent={DualUserRoot} />);

    expect(await screen.findByText('Workspace Access')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Create Account' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Username or Email'), { target: { value: 'bob' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'BobPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    // Signed in as Member with 0 videos: neither AdminVideo nor MemberVideo shown
    expect(await screen.findByText('No Videos in Your Workspace Yet')).toBeTruthy();
    expect(screen.queryByText('AdminVideo')).toBeNull();
    expect(screen.queryByText('MemberVideo')).toBeNull();

    // User menu does NOT expose Manage Users to Members
    fireEvent.click(screen.getByRole('button', { name: 'User account menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Profile & Security' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Manage Users' })).toBeNull();
  });

  it('hides LLM Provider/Model/API Key/Temperature from Members in AI Chat Settings while keeping Theme/Language/Guided Plan accessible', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);

        if (url.endsWith('/__flowmotion/api/auth/status')) {
          return new Response(
            JSON.stringify({
              authEnabled: true,
              initialized: true,
              selfSignupEnabled: false,
              user: {
                id: 'u-bob',
                username: 'bob',
                email: 'bob@example.com',
                displayName: 'Bob Member',
                role: 'member',
                status: 'active',
                createdAt: 1000,
                updatedAt: 1000,
                lastLoginAt: 1000,
              },
            }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/ai/videos')) {
          return new Response(
            JSON.stringify({
              videos: [{ compositionId: 'MemberVideo', messageCount: 0, uploadCount: 0, uploadedFiles: [] }],
            }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/ai/status')) {
          return new Response(
            JSON.stringify({
              defaultProvider: 'openai',
              projectRoot: '/project',
              adminManaged: true,
              canManageAiSettings: false,
              adminSettings: {
                provider: 'openai',
                model: 'gpt-4o-mini',
                temperature: 0.4,
                hasApiKey: true,
                configuredProviders: ['openai'],
              },
              providers: [
                {
                  id: 'openai',
                  label: 'OpenAI',
                  configured: true,
                  defaultModel: 'gpt-4o-mini',
                  envVar: 'OPENAI_API_KEY',
                },
              ],
            }),
            { status: 200 },
          );
        }

        if (url.includes('/__flowmotion/api/ai/session/')) {
          return new Response(JSON.stringify({ video: null }), { status: 200 });
        }

        return new Response('{}', { status: 404 });
      }),
    );

    render(<StudioApp rootComponent={DualUserRoot} />);

    // Open AI Chat Settings drawer
    const settingsBtn = await screen.findByRole('button', { name: 'Settings' });
    fireEvent.click(settingsBtn);

    expect(
      await screen.findByText('LLM provider, model, and API key are managed by your administrator.'),
    ).toBeTruthy();

    // LLM credentials/provider controls are absent from the DOM
    expect(document.getElementById('fm-ai-provider')).toBeNull();
    expect(document.getElementById('fm-ai-model')).toBeNull();
    expect(document.getElementById('fm-ai-key')).toBeNull();
    expect(document.getElementById('fm-ai-temperature')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save for All Users' })).toBeNull();

    // Video generation preferences remain accessible
    expect(screen.getByLabelText('Video theme')).toBeTruthy();
    expect(screen.getByLabelText('Video language')).toBeTruthy();
    expect(screen.getByText('Guided Plan')).toBeTruthy();
  });

  it('allows Admins to configure and persist global LLM Provider/Model/API Key via Save for All Users', async () => {
    const adminPutPayloads: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';

        if (url.endsWith('/__flowmotion/api/auth/status')) {
          return new Response(
            JSON.stringify({
              authEnabled: true,
              initialized: true,
              selfSignupEnabled: false,
              user: {
                id: 'u-admin',
                username: 'admin',
                email: 'admin@example.com',
                displayName: 'Admin User',
                role: 'admin',
                status: 'active',
                createdAt: 1000,
                updatedAt: 1000,
                lastLoginAt: 1000,
              },
            }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/ai/videos')) {
          return new Response(
            JSON.stringify({
              videos: [{ compositionId: 'AdminVideo', messageCount: 0, uploadCount: 0, uploadedFiles: [] }],
            }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/ai/status')) {
          return new Response(
            JSON.stringify({
              defaultProvider: 'gemini',
              projectRoot: '/project',
              adminManaged: true,
              canManageAiSettings: true,
              adminSettings: null,
              providers: [
                {
                  id: 'gemini',
                  label: 'Google Gemini',
                  configured: false,
                  defaultModel: 'gemini-2.5-flash',
                  envVar: 'GEMINI_API_KEY',
                },
                {
                  id: 'openai',
                  label: 'OpenAI',
                  configured: false,
                  defaultModel: 'gpt-4o-mini',
                  defaultBaseUrl: 'https://api.openai.com/v1',
                  envVar: 'OPENAI_API_KEY',
                },
              ],
            }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/ai/admin-settings') && method === 'PUT') {
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
          adminPutPayloads.push(body);
          return new Response(
            JSON.stringify({
              adminManaged: true,
              canManageAiSettings: true,
              settings: {
                provider: body.provider,
                model: body.model,
                temperature: body.temperature ?? null,
                hasApiKey: true,
                configuredProviders: [String(body.provider)],
              },
              providers: [
                {
                  id: 'openai',
                  label: 'OpenAI',
                  configured: true,
                  defaultModel: 'gpt-4o-mini',
                  defaultBaseUrl: 'https://api.openai.com/v1',
                  envVar: 'OPENAI_API_KEY',
                },
              ],
            }),
            { status: 200 },
          );
        }

        if (url.includes('/__flowmotion/api/ai/session/')) {
          return new Response(JSON.stringify({ video: null }), { status: 200 });
        }

        return new Response('{}', { status: 404 });
      }),
    );

    render(<StudioApp rootComponent={DualUserRoot} />);

    const settingsBtn = await screen.findByRole('button', { name: 'Settings' });
    fireEvent.click(settingsBtn);

    const providerSelect = await waitFor(() => {
      const el = document.getElementById('fm-ai-provider') as HTMLSelectElement | null;
      expect(el).not.toBeNull();
      return el!;
    });
    fireEvent.change(providerSelect, { target: { value: 'openai' } });

    const modelInput = document.getElementById('fm-ai-model') as HTMLInputElement;
    fireEvent.change(modelInput, { target: { value: 'gpt-4o-mini' } });

    const keyInput = document.getElementById('fm-ai-key') as HTMLInputElement;
    fireEvent.change(keyInput, { target: { value: 'sk-ui-admin-key' } });

    const saveBtn = screen.getByRole('button', { name: 'Save for All Users' });
    fireEvent.click(saveBtn);

    await waitFor(() => expect(adminPutPayloads.length).toBe(1));
    expect(adminPutPayloads[0]).toMatchObject({
      provider: 'openai',
      model: 'gpt-4o-mini',
      apiKey: 'sk-ui-admin-key',
    });
  });
});
