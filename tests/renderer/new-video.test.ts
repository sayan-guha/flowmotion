import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bundle, sanitizeCompositionId, startStudioServer } from '../../src/renderer/index.js';

describe('New Video Workspace Reset', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('sanitizes composition names into valid PascalCase identifiers', () => {
    expect(sanitizeCompositionId('')).toBe('NewVideo');
    expect(sanitizeCompositionId('   ')).toBe('NewVideo');
    expect(sanitizeCompositionId('my fresh video!')).toBe('MyFreshVideo');
    expect(sanitizeCompositionId('product-launch_v2')).toBe('ProductLaunchV2');
    expect(sanitizeCompositionId('123intro')).toBe('Video123intro');
  });

  it('keeps existing compositions by default, deduplicates names, supports clearExisting, and reverts', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-new-video-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });
    const originalRoot = await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8');
    const originalHello = await readFile(
      join(workDir, 'src', 'compositions', 'HelloFlowmotion.tsx'),
      'utf8',
    );

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');
    // 1. Default non-destructive mode: keeps existing videos while adding FreshPromo
    const createRes = await fetch(`${baseUrl}/__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'FreshPromo',
        width: 1080,
        height: 1920,
        fps: 30,
        durationInFrames: 90,
      }),
    });

    expect(createRes.status).toBe(200);
    const created = (await createRes.json()) as {
      compositionId: string;
      createdFiles: string[];
      removedFiles: string[];
      snapshotId: string;
    };

    expect(created.compositionId).toBe('FreshPromo');
    expect(created.createdFiles).toEqual(['src/compositions/FreshPromo.tsx', 'src/Root.tsx']);
    expect(created.removedFiles).toEqual([]);
    expect(created.snapshotId).toBeTruthy();

    expect(existsSync(join(workDir, 'src', 'compositions', 'HelloFlowmotion.tsx'))).toBe(true);
    expect(existsSync(join(workDir, 'src', 'compositions', 'SpinningBadge.tsx'))).toBe(true);
    expect(existsSync(join(workDir, 'src', 'compositions', 'FreshPromo.tsx'))).toBe(true);

    const nextRoot = await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8');
    expect(nextRoot).toContain('id="FreshPromo"');
    expect(nextRoot).toContain('id="HelloFlowmotion"');
    expect(nextRoot).toContain('width={1080}');
    expect(nextRoot).toContain('height={1920}');
    expect(nextRoot).toContain('durationInFrames={90}');

    // Auto-deduplicates when requesting FreshPromo again
    const dupRes = await fetch(`${baseUrl}/__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ compositionId: 'FreshPromo' }),
    });
    expect(dupRes.status).toBe(200);
    const dupJson = (await dupRes.json()) as { compositionId: string };
    expect(dupJson.compositionId).toBe('FreshPromo2');

    const bundleResult = await bundle({
      entryPoint: join(workDir, 'src', 'index.tsx'),
    });
    cleanups.push(bundleResult.cleanup);
    expect(existsSync(join(bundleResult.bundleDir, 'index.html'))).toBe(true);

    // Explicit clearExisting: true clears previous compositions and is still revertible
    const clearRes = await fetch(`${baseUrl}/__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ compositionId: 'CleanSlate', clearExisting: true }),
    });
    expect(clearRes.status).toBe(200);
    const cleared = (await clearRes.json()) as { removedFiles: string[]; snapshotId: string };
    expect(cleared.removedFiles).toContain('src/compositions/HelloFlowmotion.tsx');
    expect(existsSync(join(workDir, 'src', 'compositions', 'HelloFlowmotion.tsx'))).toBe(false);

    const revertClear = await fetch(`${baseUrl}/__flowmotion/api/ai/revert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId: cleared.snapshotId }),
    });
    expect(revertClear.status).toBe(200);
    expect(existsSync(join(workDir, 'src', 'compositions', 'HelloFlowmotion.tsx'))).toBe(true);
    expect(await readFile(join(workDir, 'src', 'compositions', 'HelloFlowmotion.tsx'), 'utf8')).toBe(
      originalHello,
    );
    expect(await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8')).toContain('id="FreshPromo2"');
    expect(originalRoot).toContain('id="HelloFlowmotion"');
  });

  it('creates a starter composition importing a built-in theme and bundles cleanly', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-new-video-theme-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);
    const baseUrl = server.url.replace(/\/$/, '');

    const res = await fetch(`${baseUrl}/__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'StickStarter',
        theme: 'stick',
      }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { compositionId: string };
    expect(json.compositionId).toBe('StickStarter');

    const compSource = await readFile(
      join(workDir, 'src', 'compositions', 'StickStarter.tsx'),
      'utf8',
    );
    expect(compSource).toContain("from 'flowmotion/themes/stick'");
    expect(compSource).toContain('<StickStoryTemplate');

    const bundleResult = await bundle({
      entryPoint: join(workDir, 'src', 'index.tsx'),
    });
    cleanups.push(bundleResult.cleanup);
    expect(existsSync(join(bundleResult.bundleDir, 'index.html'))).toBe(true);
  });
});
