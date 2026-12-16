import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { StudioSessionStore, startStudioServer } from '../../src/renderer/index.js';
import type { PersistedVideoRecord, VideoLibraryItem } from '../../src/renderer/index.js';

describe('Persistent Per-Video Studio Sessions & Library', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('persists per-video conversations and uploaded files across StudioSessionStore reloads', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-session-store-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    const store1 = new StudioSessionStore(workDir);
    await store1.upsertVideoMeta('LaunchVideo', {
      theme: 'stick',
      width: 1280,
      height: 720,
      fps: 30,
      durationInFrames: 120,
    });
    await store1.appendChatTurn({
      compositionId: 'LaunchVideo',
      userEntry: {
        id: 'u1',
        role: 'user',
        content: 'Create LaunchVideo with our logo',
        createdAt: 1000,
      },
      assistantEntry: {
        id: 'a1',
        role: 'assistant',
        content: 'Created LaunchVideo.',
        createdAt: 1001,
        compositionId: 'LaunchVideo',
      },
      uploadedFiles: [
        {
          id: 'file-1',
          name: 'logo.png',
          kind: 'image',
          mimeType: 'image/png',
          publicPath: 'uploads/logo.png',
          uploadedAt: 1000,
        },
        {
          id: 'file-2',
          name: 'brief.txt',
          kind: 'text',
          mimeType: 'text/plain',
          storedRelPath: '.flowmotion/uploads/brief.txt',
          extractedPreview: 'Key launch points...',
          uploadedAt: 1000,
        },
      ],
    });

    // Simulate Studio restart with a fresh Store instance
    const store2 = new StudioSessionStore(workDir);
    const loaded = await store2.getSession('LaunchVideo');
    expect(loaded.theme).toBe('stick');
    expect(loaded.entries).toHaveLength(2);
    expect(loaded.entries[0]!.content).toBe('Create LaunchVideo with our logo');
    expect(loaded.uploadedFiles).toHaveLength(2);
    expect(loaded.uploadedFiles[1]!.name).toBe('brief.txt');

    const afterRemove = await store2.removeUploadedFile('LaunchVideo', 'file-1');
    expect(afterRemove.uploadedFiles).toHaveLength(1);
    expect(afterRemove.uploadedFiles[0]!.id).toBe('file-2');
  });

  it('persists AI conversation & uploaded files across Studio server restarts and exposes /videos + /session-file', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-session-http-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    const compCode = `import { AbsoluteFill, Img, staticFile } from 'flowmotion';
export function PersistedHero() {
  return <AbsoluteFill><Img src={staticFile('uploads/ref.png')} /></AbsoluteFill>;
}
`;
    const originalRoot = await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8');
    const updatedRoot = originalRoot
      .replace(
        "import { HelloFlowmotion, calculateHelloMetadata } from './compositions/HelloFlowmotion.js';",
        "import { HelloFlowmotion, calculateHelloMetadata } from './compositions/HelloFlowmotion.js';\nimport { PersistedHero } from './compositions/PersistedHero.js';",
      )
      .replace(
        '      <Folder name="Examples">',
        `      <Composition id="PersistedHero" component={PersistedHero} width={1280} height={720} fps={30} durationInFrames={90} />\n      <Folder name="Examples">`,
      );

    let capturedPrompt = '';
    const server1 = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async ({ provider, messages }) => {
        capturedPrompt = messages[messages.length - 1]?.content ?? '';
        return {
          provider,
          model: 'mock-session-model',
          text: JSON.stringify({
            explanation: 'Created PersistedHero using uploaded guide.',
            compositionId: 'PersistedHero',
            files: [
              { path: 'src/compositions/PersistedHero.tsx', content: compCode },
              { path: 'src/Root.tsx', content: updatedRoot },
            ],
          }),
        };
      },
    });

    const baseUrl1 = server1.url.replace(/\/$/, '');
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
    const guideBase64 = Buffer.from('Brand tone: Bold and futuristic.', 'utf8').toString('base64');

    const chatRes = await fetch(`${baseUrl1}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Build PersistedHero',
        attachments: [
          { name: 'ref.png', mimeType: 'image/png', dataBase64: pngBase64 },
          { name: 'notes.txt', mimeType: 'text/plain', dataBase64: guideBase64 },
        ],
      }),
    });
    expect(chatRes.status).toBe(200);
    await server1.close();

    // Restart a brand new Studio server on the same project directory
    const server2 = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async ({ provider, messages }) => {
        capturedPrompt = messages[messages.length - 1]?.content ?? '';
        return {
          provider,
          model: 'mock-session-model',
          text: JSON.stringify({
            explanation: 'Refined PersistedHero.',
            files: [],
          }),
        };
      },
    });
    cleanups.push(server2.close);
    const baseUrl2 = server2.url.replace(/\/$/, '');

    const sessionRes = await fetch(`${baseUrl2}/__flowmotion/api/ai/session/PersistedHero`);
    expect(sessionRes.status).toBe(200);
    const session = (await sessionRes.json()) as PersistedVideoRecord;
    expect(session.entries).toHaveLength(2);
    expect(session.entries[0]!.content).toBe('Build PersistedHero');
    expect(session.uploadedFiles).toHaveLength(2);

    const textFile = session.uploadedFiles.find((f) => f.name === 'notes.txt');
    expect(textFile?.storedRelPath).toBe('.flowmotion/uploads/notes.txt');
    expect(existsSync(join(workDir, '.flowmotion', 'uploads', 'notes.txt'))).toBe(true);

    // Persisted file is downloadable via /session-file
    const fileRes = await fetch(
      `${baseUrl2}/__flowmotion/api/ai/session-file?path=${encodeURIComponent(textFile!.storedRelPath!)}`,
    );
    expect(fileRes.status).toBe(200);
    expect(await fileRes.text()).toBe('Brand tone: Bold and futuristic.');

    // Video library lists PersistedHero with message & upload counts
    const libRes = await fetch(`${baseUrl2}/__flowmotion/api/ai/videos`);
    expect(libRes.status).toBe(200);
    const libJson = (await libRes.json()) as { videos: VideoLibraryItem[] };
    const heroMeta = libJson.videos.find((v) => v.compositionId === 'PersistedHero');
    expect(heroMeta?.messageCount).toBe(2);
    expect(heroMeta?.uploadCount).toBe(2);
    expect(heroMeta?.lastPrompt).toBe('Build PersistedHero');

    // Follow-up prompt after restart still receives context about previously uploaded files
    const followUp = await fetch(`${baseUrl2}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Update text contrast',
        activeCompositionId: 'PersistedHero',
      }),
    });
    expect(followUp.status).toBe(200);
    expect(capturedPrompt).toContain('Previously Uploaded Material for "PersistedHero"');
    expect(capturedPrompt).toContain("staticFile('uploads/ref.png')");
    expect(capturedPrompt).toContain('Brand tone: Bold and futuristic.');
  });
});
