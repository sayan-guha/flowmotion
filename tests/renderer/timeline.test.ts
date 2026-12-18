import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  bundle,
  extractTimelineConfigFromTsx,
  renderMedia,
  selectComposition,
  startStudioServer,
} from '../../src/renderer/index.js';
import type { PersistedVideoRecord, SaveTimelineResponse } from '../../src/renderer/index.js';

function extractCookie(res: Response): string {
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
}

describe('Composition Stitching & Frame Editing Backend (/save-timeline)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('generates stitched TSX composition, bundles cleanly, exports MP4, persists session config, and supports /revert', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-timeline-save-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, {
      recursive: true,
      filter: (src) => !/[\\/]\.flowmotion(?:[\\/]|$)/.test(src),
    });

    const server = await startStudioServer({
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      auth: false,
    });
    cleanups.push(server.close);

    // Stitch HelloFlowmotion (1280x720, 30fps, trimmed 10..40 -> 30f)
    // + 10f freeze frame
    // + SpinningBadge (320x320, 15fps, trimmed 0..10 @ 2x -> 10f at 30fps, dissolve 6f)
    // Schedule: 30 + 10 + 10 - 6 = 44 frames
    const saveRes = await fetch(`${server.url}__flowmotion/api/ai/save-timeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetCompositionId: 'StitchedDemo',
        config: {
          version: 1,
          masterWidth: 640,
          masterHeight: 360,
          masterFps: 30,
          clips: [
            {
              id: 'clip-1',
              kind: 'composition',
              compositionId: 'HelloFlowmotion',
              sourceWidth: 1280,
              sourceHeight: 720,
              sourceFps: 30,
              sourceDurationInFrames: 120,
              trimStart: 10,
              trimEnd: 40,
              speed: 1,
              fitMode: 'contain',
              transitionIn: { type: 'cut', durationInFrames: 0 },
            },
            {
              id: 'freeze-1',
              kind: 'freeze',
              compositionId: 'HelloFlowmotion',
              sourceWidth: 1280,
              sourceHeight: 720,
              sourceFps: 30,
              sourceDurationInFrames: 120,
              trimStart: 40,
              trimEnd: 41,
              freezeDurationInFrames: 10,
              speed: 1,
              fitMode: 'contain',
              muted: true,
              volume: 0,
              transitionIn: { type: 'cut', durationInFrames: 0 },
            },
            {
              id: 'clip-2',
              kind: 'composition',
              compositionId: 'SpinningBadge',
              sourceWidth: 320,
              sourceHeight: 320,
              sourceFps: 15,
              sourceDurationInFrames: 30,
              trimStart: 0,
              trimEnd: 10,
              speed: 2,
              fitMode: 'cover',
              transitionIn: { type: 'dissolve', durationInFrames: 6 },
            },
          ],
        },
      }),
    });

    expect(saveRes.status).toBe(200);
    const saved = (await saveRes.json()) as SaveTimelineResponse;
    expect(saved.compositionId).toBe('StitchedDemo');
    expect(saved.durationInFrames).toBe(45);
    expect(saved.width).toBe(640);
    expect(saved.height).toBe(360);
    expect(saved.fps).toBe(30);

    const compPath = join(workDir, 'src', 'compositions', 'StitchedDemo.tsx');
    expect(existsSync(compPath)).toBe(true);
    const tsxContent = await readFile(compPath, 'utf8');
    expect(tsxContent).toContain('TIMELINE_CONFIG');
    expect(extractTimelineConfigFromTsx(tsxContent)?.clips).toHaveLength(3);

    const rootSource = await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8');
    expect(rootSource).toContain('id="StitchedDemo"');
    expect(rootSource).toContain('durationInFrames={45}');

    // Session endpoint hydrates timelineConfig cleanly
    const sessionRes = await fetch(`${server.url}__flowmotion/api/ai/session/StitchedDemo`);
    expect(sessionRes.status).toBe(200);
    const session = (await sessionRes.json()) as PersistedVideoRecord;
    expect(session.timelineConfig?.clips).toHaveLength(3);

    // Bundle and render StitchedDemo to an actual MP4!
    const bundled = await bundle({ entryPoint: join(workDir, 'src', 'index.tsx') });
    cleanups.push(bundled.cleanup);

    const compMeta = await selectComposition({
      serveUrl: bundled.bundleDir,
      id: 'StitchedDemo',
    });
    expect(compMeta.durationInFrames).toBe(45);
    expect(compMeta.width).toBe(640);
    expect(compMeta.height).toBe(360);

    const outMp4 = join(workDir, 'out-stitched.mp4');
    await renderMedia({
      composition: compMeta,
      serveUrl: bundled.bundleDir,
      output: outMp4,
      codec: 'h264',
      frameRange: [0, 8],
    });
    expect(existsSync(outMp4)).toBe(true);

    // Revert restores Root.tsx and removes generated TSX
    const revertRes = await fetch(`${server.url}__flowmotion/api/ai/revert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId: saved.snapshotId }),
    });
    expect(revertRes.status).toBe(200);
    expect(existsSync(compPath)).toBe(false);
    const revertedRoot = await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8');
    expect(revertedRoot).not.toContain('StitchedDemo');
  }, 60000);

  it('prevents a Member from stitching another user’s compositions when auth is enabled', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-timeline-auth-'));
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

    // Admin claims existing project compositions
    const setupRes = await fetch(`${server.url}__flowmotion/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin',
        email: 'admin@example.com',
        displayName: 'Admin',
        password: 'AdminPassword123!',
      }),
    });
    expect(setupRes.status).toBe(200);
    const adminCookie = extractCookie(setupRes);

    // Admin creates Member Bob
    await fetch(`${server.url}__flowmotion/api/auth/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        username: 'bob',
        email: 'bob@example.com',
        displayName: 'Bob',
        role: 'member',
        password: 'BobPassword123!',
      }),
    });

    const bobLogin = await fetch(`${server.url}__flowmotion/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'bob', password: 'BobPassword123!' }),
    });
    const bobCookie = extractCookie(bobLogin);

    // Bob cannot stitch Admin's HelloFlowmotion -> 403
    const forbidden = await fetch(`${server.url}__flowmotion/api/ai/save-timeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({
        targetCompositionId: 'StolenMashup',
        config: {
          version: 1,
          masterWidth: 1280,
          masterHeight: 720,
          masterFps: 30,
          clips: [
            {
              id: 'c1',
              kind: 'composition',
              compositionId: 'HelloFlowmotion',
              sourceWidth: 1280,
              sourceHeight: 720,
              sourceFps: 30,
              sourceDurationInFrames: 120,
              trimStart: 0,
              trimEnd: 60,
              speed: 1,
              fitMode: 'contain',
            },
          ],
        },
      }),
    });
    expect(forbidden.status).toBe(403);
  });
});
