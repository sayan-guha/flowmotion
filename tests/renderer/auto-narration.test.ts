import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  bundle,
  extractNarrativeSegmentsFromTsx,
  injectNarrationAudioIntoSource,
  removeNarrationFromSource,
  startStudioServer,
  updateNarrationInSource,
} from '../../src/renderer/index.js';
import type { PersistedVideoRecord, UpdateNarrationResponse } from '../../src/renderer/index.js';

describe('Auto-Narration & Narration Editor Backend', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('extracts narrative/dialogue segments from conversation, stick, and text-image TSX, ignoring charts/blank', () => {
    const conversationSource = `import { ConversationSceneTemplate } from 'flowmotion/themes/conversation';
export function Demo() {
  return (
    <ConversationSceneTemplate
      title="Office Chat"
      lineDurationFrames={50}
      characters={[{ id: 'alex', name: 'Alex' }, { id: 'maya', name: 'Maya' }]}
      dialogue={[
        { speakerId: 'alex', text: 'Did you see the new scenes?' },
        { speakerId: 'maya', text: 'Yes! Everything animates in React.' },
      ]}
    />
  );
}`;
    expect(extractNarrativeSegmentsFromTsx(conversationSource, 30)).toEqual([
      { text: 'Did you see the new scenes?', startFrame: 8, label: 'alex' },
      { text: 'Yes! Everything animates in React.', startFrame: 58, label: 'maya' },
    ]);

    const stickSource = `import { StickStoryTemplate } from 'flowmotion/themes/stick';
export function Demo() {
  return (
    <StickStoryTemplate
      title="Stick Demo"
      scenes={[
        { caption: 'Meet Your Stick Presenter', durationInFrames: 60 },
        { caption: 'Tell Any Story Frame by Frame', durationInFrames: 60 },
      ]}
    />
  );
}`;
    expect(extractNarrativeSegmentsFromTsx(stickSource, 30)).toEqual([
      { text: 'Meet Your Stick Presenter', startFrame: 0, label: 'Meet Your Stick Presenter' },
      {
        text: 'Tell Any Story Frame by Frame',
        startFrame: 60,
        label: 'Tell Any Story Frame by Fram',
      },
    ]);

    const textImageSource = `import { TextImageSlideshowTemplate } from 'flowmotion/themes/text-image';
export function SlidesDemo() {
  return (
    <TextImageSlideshowTemplate
      slides={[
        { headline: 'First Kinetic Headline', durationInFrames: 45 },
        { headline: 'Second Slide Headline', durationInFrames: 60 },
      ]}
    />
  );
}`;
    expect(extractNarrativeSegmentsFromTsx(textImageSource, 30)).toEqual([
      { text: 'First Kinetic Headline', startFrame: 0, label: 'First Kinetic Headline' },
      { text: 'Second Slide Headline', startFrame: 45, label: 'Second Slide Headline' },
    ]);

    const chartsSource = `import { DataDashboardTemplate } from 'flowmotion/themes/charts';
export function Charts() {
  return <DataDashboardTemplate title="Metrics" stats={[{ label: 'ARR', value: 100 }]} />;
}`;
    expect(extractNarrativeSegmentsFromTsx(chartsSource, 30)).toEqual([]);
  });

  it('wraps self-closing theme root JSX in <AbsoluteFill> and supports update/remove narration in TSX', () => {
    const selfClosingSource = `import { ConversationSceneTemplate } from 'flowmotion/themes/conversation';

export function TalkScene() {
  return (
    <ConversationSceneTemplate
      title="Talk"
      characters={[{ id: 'a', name: 'A' }]}
      dialogue={[{ speakerId: 'a', text: 'Hello!' }]}
    />
  );
}
`;

    const withFirst = injectNarrationAudioIntoSource(selfClosingSource, {
      publicPath: 'narration/line1-f8.mp3',
      startFrame: 8,
      label: 'Line 1',
      narrationId: 'nar-111',
    });

    expect(withFirst).toMatch(/import \{[^}]*AbsoluteFill[^}]*Audio[^}]*Sequence[^}]*staticFile[^}]*\} from 'flowmotion'|import \{[^}]*Audio[^}]*Sequence[^}]*staticFile[^}]*AbsoluteFill[^}]*\} from 'flowmotion'/);
    expect(withFirst).toContain('<AbsoluteFill>');
    expect(withFirst).toContain('</AbsoluteFill>');
    expect(withFirst).toContain('[id:nar-111]');
    expect(withFirst).toContain('<Sequence from={8} layout="none" name="Narration: Line 1">');
    expect(withFirst).toContain('<Audio src={staticFile("narration/line1-f8.mp3")} />');

    const withSecond = injectNarrationAudioIntoSource(withFirst, {
      publicPath: 'narration/line2-f62.mp3',
      startFrame: 62,
      label: 'Line 2',
      narrationId: 'nar-222',
    });

    const updatedFirst = updateNarrationInSource(withSecond, {
      narrationId: 'nar-111',
      oldPublicPath: 'narration/line1-f8.mp3',
      newPublicPath: 'narration/line1-nova-f24.mp3',
      newStartFrame: 24,
      newLabel: 'Updated Line 1',
    });
    expect(updatedFirst).not.toBeNull();
    expect(updatedFirst!).toContain('[id:nar-111]');
    expect(updatedFirst!).toContain('<Sequence from={24} layout="none" name="Narration: Updated Line 1">');
    expect(updatedFirst!).toContain('<Audio src={staticFile("narration/line1-nova-f24.mp3")} />');
    expect(updatedFirst!).toContain('<Audio src={staticFile("narration/line2-f62.mp3")} />');

    const removedFirst = removeNarrationFromSource(updatedFirst!, {
      narrationId: 'nar-111',
      publicPath: 'narration/line1-nova-f24.mp3',
    });
    expect(removedFirst).not.toBeNull();
    expect(removedFirst!).not.toContain('nar-111');
    expect(removedFirst!).not.toContain('narration/line1-nova-f24.mp3');
    expect(removedFirst!).toContain('nar-222');
  });

  it('auto-narrates new-video + AI chat, updates startFrame without re-TTS, regenerates on voice/text edit, reverts, and deletes cleanly', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-auto-narr-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    const ttsCalls: Array<{ text: string; voice?: string; startFrame?: number }> = [];
    let clipCounter = 0;

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async ({ provider }) => ({
        provider,
        model: 'mock-writer',
        text: JSON.stringify({
          explanation: 'Updated ChatVideo with a new narrated story.',
          compositionId: 'ChatVideo',
          files: [
            {
              path: 'src/compositions/ChatVideo.tsx',
              content: `import { AbsoluteFill } from 'flowmotion';

export function ChatVideo() {
  return (
    <AbsoluteFill style={{ backgroundColor: '#111827', color: '#f8fafc', padding: 48 }}>
      <h1 data-fm-type="text" data-fm-element="Headline">AI Generated Narrative Scene</h1>
    </AbsoluteFill>
  );
}
`,
            },
          ],
          narrations: [
            { text: 'Welcome to our brand new generated story!', startFrame: 5, label: 'Narrator' },
          ],
        }),
      }),
      aiTtsOverride: async ({ projectRoot, text, voice, startFrame }) => {
        ttsCalls.push({ text, voice, startFrame });
        clipCounter++;
        const dir = join(projectRoot, 'public', 'narration');
        await mkdir(dir, { recursive: true });
        const filename = `auto-${clipCounter}-f${startFrame ?? 0}.mp3`;
        const absPath = join(dir, filename);
        await writeFile(absPath, Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00]));
        return {
          absPath,
          publicPath: `narration/${filename}`,
          audioUrl: `/narration/${filename}`,
          voice: voice ?? 'coral',
          model: 'gpt-4o-mini-tts',
          durationSeconds: 1.8,
        };
      },
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');

    // 1. POST /new-video with conversation theme + autoNarrate: true + voice 'nova'
    const newRes = await fetch(`${baseUrl}/__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'ChatVideo',
        theme: 'conversation',
        autoNarrate: true,
        narrationVoice: 'nova',
      }),
    });
    expect(newRes.status).toBe(200);
    const newJson = (await newRes.json()) as {
      compositionId: string;
      narrations?: Array<{ id: string; text: string; voice: string; startFrame: number }>;
    };
    expect(newJson.compositionId).toBe('ChatVideo');
    expect(newJson.narrations?.length).toBe(2);
    expect(ttsCalls).toHaveLength(2);
    expect(ttsCalls[0]!.voice).toBe('nova');
    expect(ttsCalls[1]!.voice).toBe('nova');

    const compPath = join(workDir, 'src', 'compositions', 'ChatVideo.tsx');
    const starterSource = await readFile(compPath, 'utf8');
    expect(starterSource).toContain('<AbsoluteFill>');
    expect(starterSource).toContain('narration/auto-1-f8.mp3');
    expect(starterSource).toContain('narration/auto-2-f68.mp3');

    // Verify Vite bundle compiles cleanly with injected Audio + AbsoluteFill
    const bundleResult = await bundle({
      entryPoint: join(workDir, 'src', 'index.tsx'),
      outDir: join(workDir, '.fm-bundle-check'),
    });
    expect(existsSync(bundleResult.bundleDir)).toBe(true);
    await bundleResult.cleanup();

    // 2. POST /chat on ChatVideo -> automatically synthesizes structured narrations in 'nova'
    const chatRes = await fetch(`${baseUrl}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Turn this into a hero narrative video',
        activeCompositionId: 'ChatVideo',
        settings: { provider: 'gemini' },
      }),
    });
    expect(chatRes.status).toBe(200);
    const chatJson = (await chatRes.json()) as {
      narrations?: Array<{ id: string; text: string; voice: string; startFrame: number }>;
    };
    expect(ttsCalls).toHaveLength(3);
    expect(ttsCalls[2]).toEqual({
      text: 'Welcome to our brand new generated story!',
      voice: 'nova',
      startFrame: 5,
    });
    expect(chatJson.narrations?.length).toBe(1);
    const narId = chatJson.narrations![0]!.id;

    // 3. POST /update-narration changing ONLY startFrame -> MUST NOT call TTS!
    const moveRes = await fetch(`${baseUrl}/__flowmotion/api/ai/update-narration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'ChatVideo',
        narrationId: narId,
        text: 'Welcome to our brand new generated story!',
        voice: 'nova',
        startFrame: 30,
      }),
    });
    expect(moveRes.status).toBe(200);
    const moveJson = (await moveRes.json()) as UpdateNarrationResponse;
    expect(moveJson.regeneratedAudio).toBe(false);
    expect(moveJson.narration.startFrame).toBe(30);
    expect(ttsCalls).toHaveLength(3); // unchanged!
    expect(await readFile(compPath, 'utf8')).toContain('<Sequence from={30} layout="none"');

    // 4. POST /update-narration changing text & voice -> MUST regenerate TTS!
    const editRes = await fetch(`${baseUrl}/__flowmotion/api/ai/update-narration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'ChatVideo',
        narrationId: narId,
        text: 'Updated voiceover line!',
        voice: 'onyx',
        startFrame: 42,
      }),
    });
    expect(editRes.status).toBe(200);
    const editJson = (await editRes.json()) as UpdateNarrationResponse;
    expect(editJson.regeneratedAudio).toBe(true);
    expect(editJson.narration.text).toBe('Updated voiceover line!');
    expect(editJson.narration.voice).toBe('onyx');
    expect(editJson.narration.startFrame).toBe(42);
    expect(ttsCalls).toHaveLength(4);
    expect(ttsCalls[3]).toEqual({
      text: 'Updated voiceover line!',
      voice: 'onyx',
      startFrame: 42,
    });

    // 5. POST /revert restores TSX and persisted narration metadata
    const revertRes = await fetch(`${baseUrl}/__flowmotion/api/ai/revert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId: editJson.snapshotId }),
    });
    expect(revertRes.status).toBe(200);
    const sessionAfterRevert = (await (
      await fetch(`${baseUrl}/__flowmotion/api/ai/session/ChatVideo`)
    ).json()) as PersistedVideoRecord;
    expect(sessionAfterRevert.narrations?.[0]?.voice).toBe('nova');
    expect(sessionAfterRevert.narrations?.[0]?.startFrame).toBe(30);

    // 6. POST /delete-narration removes <Audio> block and removes from session
    const delRes = await fetch(`${baseUrl}/__flowmotion/api/ai/delete-narration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'ChatVideo',
        narrationId: narId,
      }),
    });
    expect(delRes.status).toBe(200);
    expect(await readFile(compPath, 'utf8')).not.toContain(narId);
    const sessionAfterDel = (await (
      await fetch(`${baseUrl}/__flowmotion/api/ai/session/ChatVideo`)
    ).json()) as PersistedVideoRecord;
    expect(sessionAfterDel.narrations).toEqual([]);
  }, 60000);

  it('generates, caches, and serves voice sample previews via /tts-sample without polluting public/narration/', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-voice-sample-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    let ttsCount = 0;
    const sampleBytes = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x01, 0x02]);
    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiTtsOverride: async ({ projectRoot, voice }) => {
        ttsCount++;
        const dir = join(projectRoot, 'public', 'narration');
        await mkdir(dir, { recursive: true });
        const absPath = join(dir, `temp-sample-${ttsCount}.mp3`);
        await writeFile(absPath, sampleBytes);
        return {
          absPath,
          publicPath: `narration/temp-sample-${ttsCount}.mp3`,
          audioUrl: `/narration/temp-sample-${ttsCount}.mp3`,
          voice: voice ?? 'coral',
          model: 'gpt-4o-mini-tts',
        };
      },
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');

    // 1. First POST /tts-sample generates and caches sample
    const firstRes = await fetch(`${baseUrl}/__flowmotion/api/ai/tts-sample`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voice: 'nova' }),
    });
    expect(firstRes.status).toBe(200);
    const firstJson = (await firstRes.json()) as {
      voice: string;
      audioUrl: string;
      cached: boolean;
      sampleText: string;
    };
    expect(firstJson.voice).toBe('nova');
    expect(firstJson.audioUrl).toBe('/__flowmotion/api/ai/tts-sample/nova');
    expect(firstJson.cached).toBe(false);
    expect(firstJson.sampleText).toContain('Nova');
    expect(ttsCount).toBe(1);
    expect(existsSync(join(workDir, '.flowmotion', 'voice-samples', 'nova.mp3'))).toBe(true);
    expect(existsSync(join(workDir, 'public', 'narration', 'temp-sample-1.mp3'))).toBe(false);

    // 2. Second POST /tts-sample hits cache without calling TTS again
    const secondRes = await fetch(`${baseUrl}/__flowmotion/api/ai/tts-sample`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voice: 'nova' }),
    });
    expect(secondRes.status).toBe(200);
    const secondJson = (await secondRes.json()) as { cached: boolean };
    expect(secondJson.cached).toBe(true);
    expect(ttsCount).toBe(1);

    // 3. GET /tts-sample/nova serves audio/mpeg bytes
    const getRes = await fetch(`${baseUrl}/__flowmotion/api/ai/tts-sample/nova`);
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('content-type')).toBe('audio/mpeg');
    const fetchedBuf = Buffer.from(await getRes.arrayBuffer());
    expect(fetchedBuf).toEqual(sampleBytes);

    // 4. Rejects invalid voice names / traversal attempts
    const badRes = await fetch(`${baseUrl}/__flowmotion/api/ai/tts-sample`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voice: '../../etc/passwd' }),
    });
    expect(badRes.status).toBe(400);
  }, 30000);

  it('auto-selects distinct voices based on storyboard/language when narrationVoice is omitted and caps single clip duration at 300s', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-auto-voice-and-cap-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, {
      recursive: true,
      filter: (src) => !/[\\/]\.flowmotion(?:[\\/]|$)/.test(src),
    });

    const ttsCalls: Array<{ text: string; voice?: string; language?: string }> = [];
    let counter = 0;

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiTtsOverride: async ({ projectRoot, text, voice, language }) => {
        ttsCalls.push({ text, voice, language });
        counter++;
        const dir = join(projectRoot, 'public', 'narration');
        await mkdir(dir, { recursive: true });
        const absPath = join(dir, `auto-picked-${counter}.mp3`);
        await writeFile(absPath, Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00]));
        return {
          absPath,
          publicPath: `narration/auto-picked-${counter}.mp3`,
          audioUrl: `/narration/auto-picked-${counter}.mp3`,
          voice: voice ?? 'coral',
          model: 'gpt-4o-mini-tts',
          durationSeconds: 1.5,
        };
      },
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');

    // Request > 300s (15000 frames @ 30fps) with autoNarrate and NO narrationVoice
    const res = await fetch(`${baseUrl}/__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'AutoVoiceTalk',
        theme: 'conversation',
        language: 'Spanish',
        fps: 30,
        durationInFrames: 15000,
        autoNarrate: true,
      }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      compositionId: string;
      durationInFrames: number;
      narrations?: Array<{ voice: string; label?: string }>;
    };

    // Single clip max duration clamped to 300s * 30fps = 9000 frames
    expect(json.durationInFrames).toBe(9000);
    expect(json.narrations?.length).toBeGreaterThanOrEqual(2);
    expect(ttsCalls.length).toBeGreaterThanOrEqual(2);
    expect(ttsCalls[0]!.voice).toBeTruthy();
    expect(ttsCalls[1]!.voice).toBeTruthy();
    // Multi-speaker conversation picks distinct voices automatically
    expect(ttsCalls[0]!.voice).not.toBe(ttsCalls[1]!.voice);
  });
});
