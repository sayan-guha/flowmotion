import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bundle, startStudioServer } from '../../src/renderer/index.js';
import type { AiStatusResponse } from '../../src/renderer/index.js';

describe('Studio AI middleware integration', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('serves /status, generates & applies files on /chat, bundles cleanly, and reverts on /revert', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-studio-ai-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });
    const originalRoot = await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8');

    const newCompCode = `import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'flowmotion';

export function AiPulseBanner() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = spring({ frame, fps });
  const opacity = interpolate(frame, [0, 15], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ transform: \`scale(\${scale})\`, opacity, color: '#fff', fontSize: 56, fontWeight: 800 }}>
        AI Generated Video
      </div>
    </AbsoluteFill>
  );
}
`;

    const updatedRootCode = originalRoot
      .replace(
        "import { SpinningBadge } from './compositions/SpinningBadge.js';",
        "import { SpinningBadge } from './compositions/SpinningBadge.js';\nimport { AiPulseBanner } from './compositions/AiPulseBanner.js';",
      )
      .replace(
        '    </Folder>',
        `      <Composition
        id="AiPulseBanner"
        component={AiPulseBanner}
        width={1280}
        height={720}
        fps={30}
        durationInFrames={60}
      />
    </Folder>`,
      );

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async ({ provider }) => ({
        provider,
        model: 'mock-video-model',
        text: JSON.stringify({
          explanation: 'Created AiPulseBanner and registered it in src/Root.tsx.',
          compositionId: 'AiPulseBanner',
          files: [
            { path: 'src/compositions/AiPulseBanner.tsx', content: newCompCode },
            { path: 'src/Root.tsx', content: updatedRootCode },
          ],
        }),
      }),
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');

    const statusRes = await fetch(`${baseUrl}/__flowmotion/api/ai/status`);
    expect(statusRes.status).toBe(200);
    const statusJson = (await statusRes.json()) as AiStatusResponse;
    expect(statusJson.providers.map((p) => p.id)).toEqual([
      'gemini',
      'openai',
      'anthropic',
      'ollama',
    ]);

    const chatRes = await fetch(`${baseUrl}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Create a pulsing banner called AiPulseBanner',
        activeCompositionId: 'HelloFlowmotion',
        settings: { provider: 'gemini' },
      }),
    });
    expect(chatRes.status).toBe(200);
    const chatJson = (await chatRes.json()) as {
      compositionId: string;
      snapshotId: string;
      files: Array<{ path: string; action: string }>;
    };

    expect(chatJson.compositionId).toBe('AiPulseBanner');
    expect(chatJson.files).toHaveLength(2);
    expect(existsSync(join(workDir, 'src', 'compositions', 'AiPulseBanner.tsx'))).toBe(true);

    // Confirm generated TSX compiles & bundles cleanly with Vite
    const b = await bundle({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
    });
    await b.cleanup();

    // Revert via /revert
    const revertRes = await fetch(`${baseUrl}/__flowmotion/api/ai/revert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId: chatJson.snapshotId }),
    });
    expect(revertRes.status).toBe(200);
    expect(existsSync(join(workDir, 'src', 'compositions', 'AiPulseBanner.tsx'))).toBe(false);
    expect(await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8')).toBe(originalRoot);
  });

  it('forwards STRICT TARGETED ELEMENT EDIT context when targetElement is passed to /chat', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-studio-target-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    let capturedPrompt = '';
    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async ({ provider, messages }) => {
        capturedPrompt = messages[messages.length - 1]?.content ?? '';
        return {
          provider,
          model: 'mock-target-model',
          text: JSON.stringify({
            explanation: 'Updated only the targeted element.',
            files: [],
          }),
        };
      },
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');
    const res = await fetch(`${baseUrl}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Change color to emerald green',
        activeCompositionId: 'HelloFlowmotion',
        targetElement: {
          id: 'fm-el-1-h1',
          label: 'Flowmotion',
          category: 'text',
          tagName: 'h1',
          frame: 25,
          textPreview: 'Flowmotion',
          rect: { x: 200, y: 180, width: 400, height: 72 },
          styles: { color: 'rgb(248, 250, 252)', fontSize: '64px' },
          htmlSnippet: '<h1>Flowmotion</h1>',
        },
      }),
    });
    expect(res.status).toBe(200);
    expect(capturedPrompt).toContain('STRICT TARGETED ELEMENT EDIT');
    expect(capturedPrompt).toContain('paused at frame 25');
    expect(capturedPrompt).toContain('Modify ONLY this selected element');
    expect(capturedPrompt).toContain('Flowmotion');
  });

  it('serves active composition TSX source via GET /__flowmotion/api/ai/source/:id and 404 when missing', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-ai-source-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');
    const res = await fetch(`${baseUrl}/__flowmotion/api/ai/source/HelloFlowmotion`);
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      compositionId: string;
      path: string;
      content: string;
    };
    expect(json.compositionId).toBe('HelloFlowmotion');
    expect(json.path).toBe('src/compositions/HelloFlowmotion.tsx');
    expect(json.content).toContain('export function HelloFlowmotion');

    const missingRes = await fetch(`${baseUrl}/__flowmotion/api/ai/source/NoSuchComposition`);
    expect(missingRes.status).toBe(404);
  });
});
