import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { sanitizeExportFileName, startStudioServer } from '../../src/renderer/index.js';
import type { StudioExportJobInfo } from '../../src/renderer/index.js';

describe('Studio MP4 Export Jobs', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('sanitizes export filenames and enforces extension per codec', () => {
    expect(sanitizeExportFileName(undefined, 'MyVideo', 'h264')).toBe('MyVideo.mp4');
    expect(sanitizeExportFileName('custom-clip', 'MyVideo', 'h264')).toBe('custom-clip.mp4');
    expect(sanitizeExportFileName('../../evil/path/clip.mp4', 'MyVideo', 'h264')).toBe('clip.mp4');
    expect(sanitizeExportFileName('clip.mp4', 'MyVideo', 'gif')).toBe('clip.gif');
    expect(sanitizeExportFileName('...', 'MyVideo', 'h264')).toBe('MyVideo.mp4');
  });

  it('exports SpinningBadge to valid MP4 via Studio export endpoints and serves download', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-export-job-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, {
      recursive: true,
      filter: (src) => !/[\\/]\.flowmotion(?:[\\/]|$)/.test(src),
    });

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);
    const baseUrl = server.url.replace(/\/$/, '');

    const startRes = await fetch(`${baseUrl}/__flowmotion/api/export/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'SpinningBadge',
        codec: 'h264',
        fileName: 'badge-export.mp4',
        frameRange: [0, 9],
      }),
    });
    expect(startRes.status).toBe(202);
    const started = (await startRes.json()) as StudioExportJobInfo;
    expect(started.jobId).toBeTruthy();
    expect(started.fileName).toBe('badge-export.mp4');
    expect(started.outputPath).toBe('out/badge-export.mp4');

    let finalJob = started;
    const deadline = Date.now() + 90000;
    while (
      Date.now() < deadline &&
      (finalJob.status === 'bundling' ||
        finalJob.status === 'rendering' ||
        finalJob.status === 'muxing')
    ) {
      await new Promise((r) => setTimeout(r, 250));
      const statusRes = await fetch(`${baseUrl}/__flowmotion/api/export/status/${started.jobId}`);
      expect(statusRes.status).toBe(200);
      finalJob = (await statusRes.json()) as StudioExportJobInfo;
    }

    expect(finalJob.status).toBe('done');
    expect(finalJob.progress).toBe(1);
    expect(finalJob.renderedFrames).toBe(10);
    expect(finalJob.downloadUrl).toBe(`/__flowmotion/api/export/download/${started.jobId}`);

    const absMp4 = join(workDir, 'out', 'badge-export.mp4');
    expect(existsSync(absMp4)).toBe(true);
    const diskBytes = await readFile(absMp4);
    expect(diskBytes.subarray(4, 8).toString('ascii')).toBe('ftyp');

    const dlRes = await fetch(`${baseUrl}${finalJob.downloadUrl}`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get('content-type')).toBe('video/mp4');
    const dlBytes = Buffer.from(await dlRes.arrayBuffer());
    expect(dlBytes.length).toBe(diskBytes.length);
  });

  it('supports cancelling an active export job cleanly', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-export-cancel-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, {
      recursive: true,
      filter: (src) => !/[\\/]\.flowmotion(?:[\\/]|$)/.test(src),
    });

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      exportOverride: async ({ outputPath, signal }) => {
        await new Promise<void>((resolveWait) => {
          if (signal.aborted) {
            resolveWait();
            return;
          }
          signal.addEventListener('abort', () => resolveWait(), { once: true });
        });
        if (!signal.aborted) {
          await writeFile(outputPath, 'stub');
        }
        return { output: outputPath, renderedFrames: 0 };
      },
    });
    cleanups.push(server.close);
    const baseUrl = server.url.replace(/\/$/, '');

    const startRes = await fetch(`${baseUrl}/__flowmotion/api/export/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'SpinningBadge',
        codec: 'h264',
      }),
    });
    expect(startRes.status).toBe(202);
    const started = (await startRes.json()) as StudioExportJobInfo;

    const cancelRes = await fetch(`${baseUrl}/__flowmotion/api/export/cancel/${started.jobId}`, {
      method: 'POST',
    });
    expect(cancelRes.status).toBe(200);

    const statusRes = await fetch(`${baseUrl}/__flowmotion/api/export/status/${started.jobId}`);
    const statusJson = (await statusRes.json()) as StudioExportJobInfo;
    expect(statusJson.status).toBe('cancelled');
  });

  it('exports TheBestPossible (with inline data:audio/wav track and narration MP3s) to MP4 without fetch failed', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-export-data-audio-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, {
      recursive: true,
      filter: (src) => !/[\\/]\.flowmotion(?:[\\/]|$)/.test(src),
    });

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);
    const baseUrl = server.url.replace(/\/$/, '');

    const startRes = await fetch(`${baseUrl}/__flowmotion/api/export/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'TheBestPossible',
        codec: 'h264',
        frameRange: [0, 3],
        fileName: 'the-best-possible-check.mp4',
      }),
    });
    expect(startRes.status).toBe(202);
    const started = (await startRes.json()) as StudioExportJobInfo;

    let finalJob: StudioExportJobInfo | null = null;
    for (let i = 0; i < 240; i++) {
      await new Promise((r) => setTimeout(r, 250));
      const statusRes = await fetch(`${baseUrl}/__flowmotion/api/export/status/${started.jobId}`);
      expect(statusRes.status).toBe(200);
      const job = (await statusRes.json()) as StudioExportJobInfo;
      if (job.status === 'done' || job.status === 'error' || job.status === 'cancelled') {
        finalJob = job;
        break;
      }
    }

    expect(finalJob?.error).toBeUndefined();
    expect(finalJob?.status).toBe('done');
    expect(finalJob?.outputPath).toBe('out/the-best-possible-check.mp4');
    const outFile = join(workDir, 'out', 'the-best-possible-check.mp4');
    expect(existsSync(outFile)).toBe(true);
    const bytes = await readFile(outFile);
    expect(bytes.length).toBeGreaterThan(1000);
  }, 90000);
});
