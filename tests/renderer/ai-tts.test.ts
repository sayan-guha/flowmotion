import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bundle,
  generateOpenAiSpeech,
  injectNarrationAudioIntoSource,
  startStudioServer,
} from '../../src/renderer/index.js';

describe('OpenAI TTS narration & TSX audio injection', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('injects Sequence + Audio + staticFile imports and JSX cleanly into composition TSX', () => {
    const sampleSource = `import { AbsoluteFill, useCurrentFrame } from 'flowmotion';

export function MyScene() {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: '#000', padding: frame > 0 ? 10 : 0 }}>
      <h1>Welcome to Flowmotion</h1>
    </AbsoluteFill>
  );
}
`;

    const updated = injectNarrationAudioIntoSource(sampleSource, {
      publicPath: 'narration/welcome-f15.mp3',
      startFrame: 15,
      label: 'Welcome Headline',
    });

    expect(updated).toContain('Audio');
    expect(updated).toContain('Sequence');
    expect(updated).toContain('staticFile');
    expect(updated).toContain('<Sequence from={15} layout="none" name="Narration: Welcome Headline">');
    expect(updated).toContain('<Audio src={staticFile("narration/welcome-f15.mp3")} />');
  });

  it('calls OpenAI /v1/audio/speech, saves MP3 under public/narration/, and deduplicates filenames', async () => {
    const root = await mkdtemp(join(tmpdir(), 'fm-tts-unit-'));
    cleanups.push(() => rm(root, { recursive: true, force: true }));

    const capturedPayloads: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        capturedPayloads.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
        return new Response(new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00]), {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg' },
        });
      }),
    );

    const first = await generateOpenAiSpeech({
      projectRoot: root,
      text: 'Hello world!',
      voice: 'nova',
      model: 'gpt-4o-mini-tts',
      speed: 1.1,
      instructions: 'Warm and energetic',
      targetLabel: 'Hero Title',
      startFrame: 20,
      apiKey: 'sk-openai-test',
    });

    expect(first.publicPath).toBe('narration/Hero-Title-f20.mp3');
    expect(first.audioUrl).toBe('/narration/Hero-Title-f20.mp3');
    expect(existsSync(join(root, 'public', 'narration', 'Hero-Title-f20.mp3'))).toBe(true);
    expect(capturedPayloads[0]).toEqual({
      model: 'gpt-4o-mini-tts',
      voice: 'nova',
      input: 'Hello world!',
      speed: 1.1,
      response_format: 'mp3',
      instructions: 'Warm and energetic',
    });

    const second = await generateOpenAiSpeech({
      projectRoot: root,
      text: 'Hello world!',
      targetLabel: 'Hero Title',
      startFrame: 20,
      apiKey: 'sk-openai-test',
    });
    expect(second.publicPath).toBe('narration/Hero-Title-f20-2.mp3');
    expect(existsSync(join(root, 'public', 'narration', 'Hero-Title-f20-2.mp3'))).toBe(true);
  });

  it('POST /__flowmotion/api/ai/tts saves MP3, injects <Audio> into active composition, bundles cleanly, and supports /revert', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-studio-tts-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });
    const compPath = join(workDir, 'src', 'compositions', 'HelloFlowmotion.tsx');
    const originalComp = await readFile(compPath, 'utf8');

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiTtsOverride: async ({ projectRoot, voice, model }) => {
        const dir = join(projectRoot, 'public', 'narration');
        await mkdir(dir, { recursive: true });
        const absPath = join(dir, 'test-voice.mp3');
        await writeFile(absPath, Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00]));
        return {
          absPath,
          publicPath: 'narration/test-voice.mp3',
          audioUrl: '/narration/test-voice.mp3',
          voice: voice ?? 'coral',
          model: model ?? 'gpt-4o-mini-tts',
          durationSeconds: 1.5,
        };
      },
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');
    const res = await fetch(`${baseUrl}/__flowmotion/api/ai/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'Welcome to Flowmotion!',
        voice: 'coral',
        model: 'gpt-4o-mini-tts',
        compositionId: 'HelloFlowmotion',
        startFrame: 12,
        targetLabel: 'Flowmotion',
      }),
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      publicPath: string;
      attachedFile?: string;
      snapshotId?: string;
      startFrame: number;
    };

    expect(json.publicPath).toBe('narration/test-voice.mp3');
    expect(json.attachedFile).toBe('src/compositions/HelloFlowmotion.tsx');
    expect(json.startFrame).toBe(12);
    expect(json.snapshotId).toBeTruthy();

    const updatedComp = await readFile(compPath, 'utf8');
    expect(updatedComp).toContain('narration/test-voice.mp3');
    expect(updatedComp).toContain('<Sequence from={12} layout="none"');

    // Verify modified TSX compiles cleanly with Vite
    const b = await bundle({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
    });
    await b.cleanup();

    // Revert via /revert
    const revertRes = await fetch(`${baseUrl}/__flowmotion/api/ai/revert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId: json.snapshotId }),
    });
    expect(revertRes.status).toBe(200);
    expect(await readFile(compPath, 'utf8')).toBe(originalComp);
  });
});
