import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  bundle,
  scheduleNonOverlappingNarrations,
  startStudioServer,
  syncAnimationTimingsToNarrations,
  updateCompositionDurationInRootSource,
} from '../../src/renderer/index.js';
import type {
  AiTtsResponse,
  PersistedVideoRecord,
  UpdateNarrationResponse,
} from '../../src/renderer/index.js';

describe('Non-overlapping Narration Timing & Animation Sync', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('schedules overlapping narration clips sequentially with a safe frame gap', () => {
    const result = scheduleNonOverlappingNarrations(
      [
        {
          id: 'n1',
          text: 'First line',
          requestedStartFrame: 8,
          durationSeconds: 3.0, // 90f -> ends at 98
        },
        {
          id: 'n2',
          text: 'Second line',
          requestedStartFrame: 30, // overlaps n1
          durationSeconds: 4.0, // 120f -> shifted to 104, ends at 224
        },
        {
          id: 'n3',
          text: 'Third line',
          requestedStartFrame: 120, // overlaps n2 after reflow
          durationSeconds: 2.5, // 75f -> shifted to 230, ends at 305
        },
      ],
      { fps: 30, gapFrames: 6 },
    );

    expect(result.adjusted).toBe(true);
    expect(result.items.map((item) => [item.id, item.startFrame, item.endFrame])).toEqual([
      ['n1', 8, 98],
      ['n2', 104, 224],
      ['n3', 230, 305],
    ]);
    // 305 + 15 trailing frames = 320
    expect(result.requiredTotalFrames).toBe(320);
  });

  it('synchronizes Conversation, StickStory, TextImageSlideshow, and SpeechBubble TSX timings', () => {
    const scheduled = scheduleNonOverlappingNarrations(
      [
        {
          id: 'n1',
          text: 'Hello there, ready to deploy?',
          requestedStartFrame: 8,
          durationSeconds: 3.2, // 96f -> ends at 104
        },
        {
          id: 'n2',
          text: 'Yes, let us ship the update.',
          requestedStartFrame: 60,
          durationSeconds: 3.5, // 105f -> shifted to 110, ends at 215
        },
      ],
      { fps: 30, gapFrames: 6 },
    ).items;

    const conversationTsx = `
export function ChatComp() {
  return (
    <ConversationSceneTemplate
      title="Deploy Talk"
      lineDurationFrames={50}
      characters={[{ id: 'a', name: 'Alex' }, { id: 'b', name: 'Maya' }]}
      dialogue={[
        { speakerId: 'a', text: 'Hello there, ready to deploy?' },
        { speakerId: 'b', text: 'Yes, let us ship the update.' },
      ]}
    />
  );
}`;
    const convSync = syncAnimationTimingsToNarrations(conversationTsx, scheduled);
    expect(convSync.adjustedAnimation).toBe(true);
    expect(convSync.sourceCode).toContain('startFrame: 8');
    expect(convSync.sourceCode).toContain('durationInFrames: 102');
    expect(convSync.sourceCode).toContain('startFrame: 110');
    expect(convSync.sourceCode).toContain('durationInFrames: 111');

    const stickTsx = `
export function StickComp() {
  return (
    <StickStoryTemplate
      scenes={[
        { durationInFrames: 60, title: 'Scene 1', caption: 'Hello there, ready to deploy?', props: {} },
        { durationInFrames: 60, title: 'Scene 2', caption: 'Yes, let us ship the update.', props: {} },
      ]}
    />
  );
}`;
    const stickSync = syncAnimationTimingsToNarrations(stickTsx, scheduled);
    expect(stickSync.adjustedAnimation).toBe(true);
    expect(stickSync.sourceCode).toContain('durationInFrames: 102'); // gap-included to bridge to next start (110 - 8)
    expect(stickSync.sourceCode).toContain('durationInFrames: 111'); // 105 + 6

    const slidesTsx = `
export function SlidesComp() {
  return (
    <TextImageSlideshowTemplate
      slides={[
        { durationInFrames: 60, headline: 'Slide 1', body: 'Hello there, ready to deploy?' },
        { durationInFrames: 60, headline: 'Slide 2', body: 'Yes, let us ship the update.' },
      ]}
    />
  );
}`;
    const slidesSync = syncAnimationTimingsToNarrations(slidesTsx, scheduled);
    expect(slidesSync.adjustedAnimation).toBe(true);
    expect(slidesSync.sourceCode).toContain('durationInFrames: 102');
    expect(slidesSync.sourceCode).toContain('durationInFrames: 111');

    const speechBubbleTsx = `
export function CustomBubbleComp() {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      {frame >= 8 && frame < 62 && (
        <SpeechBubble text="Hello there, ready to deploy?" appearFrame={8} endFrame={62} />
      )}
      {frame >= 60 && frame < 114 && (
        <SpeechBubble text="Yes, let us ship the update." appearFrame={60} endFrame={114} />
      )}
    </AbsoluteFill>
  );
}`;
    const bubbleSync = syncAnimationTimingsToNarrations(speechBubbleTsx, scheduled);
    expect(bubbleSync.adjustedAnimation).toBe(true);
    expect(bubbleSync.sourceCode).toContain('appearFrame={8} endFrame={110}');
    expect(bubbleSync.sourceCode).toContain('frame >= 8 && frame < 110');
    expect(bubbleSync.sourceCode).toContain('appearFrame={110} endFrame={221}');
    expect(bubbleSync.sourceCode).toContain('frame >= 110 && frame < 221');
  });

  it('expands Root.tsx <Composition durationInFrames> when narrations exceed current length', () => {
    const rootSrc = `
export function Root() {
  return (
    <>
      <Composition id="OtherComp" component={Other} durationInFrames={90} fps={30} width={1920} height={1080} />
      <Composition id="ChatSync" component={ChatSync} durationInFrames={120} fps={30} width={1920} height={1080} />
    </>
  );
}`;
    const expanded = updateCompositionDurationInRootSource(rootSrc, 'ChatSync', 230);
    expect(expanded.updated).toBe(true);
    expect(expanded.durationInFrames).toBe(230);
    expect(expanded.content).toContain('<Composition id="ChatSync" component={ChatSync} durationInFrames={230}');
    expect(expanded.content).toContain('<Composition id="OtherComp" component={Other} durationInFrames={90}');

    const noShrink = updateCompositionDurationInRootSource(expanded.content, 'ChatSync', 180);
    expect(noShrink.updated).toBe(false);
    expect(noShrink.durationInFrames).toBe(230);
  });

  it('prevents voiceover overlap end-to-end across /new-video, /update-narration, and manual /tts', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-narration-sync-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    let ttsIndex = 0;
    const silentMp3 = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x01, 0x02]);
    // Return increasingly distinct realistic durations per call
    const durationQueue = [
      3.2, // clip 1 during /new-video -> 96f at f8 => ends 104, next starts 110
      3.5, // clip 2 during /new-video -> 105f at f110 => ends 215, root expands to 230
      5.0, // clip 1 lengthened during /update-narration -> 150f at f8 => ends 158, clip 2 shifts to 164
      2.0, // manual /tts requested at overlapping f20 -> 60f shifted to 275 (after clip 2 ends at 269)
    ];

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiTtsOverride: async ({ projectRoot, voice, startFrame }) => {
        ttsIndex++;
        const durationSeconds = durationQueue[ttsIndex - 1] ?? 2.0;
        const dir = join(projectRoot, 'public', 'narration');
        await mkdir(dir, { recursive: true });
        const filename = `sync-${ttsIndex}-f${startFrame ?? 0}.mp3`;
        const absPath = join(dir, filename);
        await writeFile(absPath, silentMp3);
        return {
          absPath,
          publicPath: `narration/${filename}`,
          audioUrl: `/narration/${filename}`,
          voice: voice ?? 'nova',
          model: 'gpt-4o-mini-tts',
          durationSeconds,
        };
      },
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');

    // 1. /new-video with durationInFrames: 120 and long clips (3.2s + 3.5s)
    const newRes = await fetch(`${baseUrl}/__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'ChatSync',
        theme: 'conversation',
        durationInFrames: 120,
        autoNarrate: true,
        narrationVoice: 'nova',
      }),
    });
    expect(newRes.status).toBe(200);
    const newJson = (await newRes.json()) as {
      compositionId: string;
      durationInFrames?: number;
      narrations?: Array<{ id: string; startFrame: number; durationSeconds?: number }>;
    };

    expect(newJson.narrations).toHaveLength(2);
    expect(newJson.narrations![0]!.startFrame).toBe(8);
    expect(newJson.narrations![1]!.startFrame).toBe(110); // 8 + 96 + 6
    expect(newJson.durationInFrames).toBe(230); // 110 + 105 + 15

    const compPath = join(workDir, 'src', 'compositions', 'ChatSync.tsx');
    const rootPath = join(workDir, 'src', 'Root.tsx');

    const compSource1 = await readFile(compPath, 'utf8');
    expect(compSource1).toContain('<Sequence from={8} layout="none"');
    expect(compSource1).toContain('<Sequence from={110} layout="none"');
    expect(compSource1).toContain('startFrame: 8');
    expect(compSource1).toContain('durationInFrames: 102');
    expect(compSource1).toContain('startFrame: 110');
    expect(compSource1).toContain('durationInFrames: 111');

    const rootSource1 = await readFile(rootPath, 'utf8');
    expect(rootSource1).toContain('id="ChatSync"');
    expect(rootSource1).toContain('durationInFrames={230}');

    // Ensure Vite bundle builds cleanly after sync + Root expansion
    const bundleResult = await bundle({
      entryPoint: join(workDir, 'src', 'index.tsx'),
      outDir: join(workDir, '.fm-sync-bundle'),
    });
    expect(existsSync(bundleResult.bundleDir)).toBe(true);
    await bundleResult.cleanup();

    // 2. /update-narration lengthens clip 1 to 5.0s (150f) -> clip 2 shifts from f110 to f164!
    const nar1 = newJson.narrations![0]!;
    const updRes = await fetch(`${baseUrl}/__flowmotion/api/ai/update-narration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'ChatSync',
        narrationId: nar1.id,
        text: 'First line made noticeably longer to test cascade reflow.',
        voice: 'nova',
        startFrame: 8,
      }),
    });
    expect(updRes.status).toBe(200);
    const updJson = (await updRes.json()) as UpdateNarrationResponse;
    expect(updJson.narrations).toHaveLength(2);
    expect(updJson.narrations![0]!.startFrame).toBe(8);
    expect(updJson.narrations![1]!.startFrame).toBe(164); // 8 + 150 + 6
    expect(updJson.durationInFrames).toBe(284); // 164 + 105 + 15

    const compSource2 = await readFile(compPath, 'utf8');
    expect(compSource2).toContain('<Sequence from={164} layout="none"');
    expect(compSource2).toContain('startFrame: 164');

    // 3. Manual /tts requesting startFrame: 20 (chronologically after clip 1 at f8, before clip 2 at f164)
    // -> new clip shifts to 164 (8 + 150 + 6), clip 2 cascades to 230 (164 + 60 + 6)
    const ttsRes = await fetch(`${baseUrl}/__flowmotion/api/ai/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'ChatSync',
        text: 'Bonus middle voiceover line.',
        voice: 'onyx',
        startFrame: 20,
        attachToComposition: true,
      }),
    });
    expect(ttsRes.status).toBe(200);
    const ttsJson = (await ttsRes.json()) as AiTtsResponse;
    expect(ttsJson.startFrame).toBe(164);
    expect(ttsJson.narrations?.map((n) => n.startFrame)).toEqual([8, 164, 230]);
    expect(ttsJson.durationInFrames).toBe(350); // 230 + 105 + 15
    const compSource3 = await readFile(compPath, 'utf8');
    expect(compSource3).toContain('<Sequence from={230} layout="none"');
    expect(compSource3).toContain('startFrame: 230');

    const sessionAfterAll = (await (
      await fetch(`${baseUrl}/__flowmotion/api/ai/session/ChatSync`)
    ).json()) as PersistedVideoRecord;
    expect(sessionAfterAll.durationInFrames).toBe(350);
    expect(sessionAfterAll.narrations?.map((n) => n.startFrame)).toEqual([8, 164, 230]);
  }, 60000);
});
