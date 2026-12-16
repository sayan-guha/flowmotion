import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bundle,
  getCompositions,
  renderMedia,
  renderStill,
  resolveFfmpegPath,
  runFfmpeg,
  selectComposition,
} from '../../src/renderer/index.js';
import type { BundleResult } from '../../src/renderer/index.js';

const execFileAsync = promisify(execFile);

describe('E2E rendering pipeline', () => {
  let bundleResult: BundleResult;
  let outDir: string;

  beforeAll(async () => {
    outDir = await mkdtemp(join(tmpdir(), 'flowmotion-e2e-'));
    bundleResult = await bundle({
      entryPoint: resolve('examples/basic/src/index.tsx'),
    });
  });

  afterAll(async () => {
    await bundleResult?.cleanup();
    await rm(outDir, { recursive: true, force: true });
  });

  it('discovers compositions and applies calculateMetadata with inputProps', async () => {
    const comps = await getCompositions(bundleResult.bundleDir);
    const ids = comps.map((c) => c.id);
    expect(ids).toContain('HelloFlowmotion');
    expect(ids).toContain('SpinningBadge');
    expect(ids).toContain('StickExplainerDemo');
    expect(ids).toContain('ChatDialogueDemo');
    expect(ids).toContain('TextImageReelDemo');
    expect(ids).toContain('DataChartsDemo');

    const overridden = await selectComposition({
      serveUrl: bundleResult.bundleDir,
      id: 'HelloFlowmotion',
      inputProps: { durationSeconds: 1.5, title: 'Custom E2E' },
    });

    expect(overridden.durationInFrames).toBe(45);
    expect(overridden.fps).toBe(30);
    expect(overridden.props.title).toBe('Custom E2E');
  });

  it('renders a themed DataChartsDemo frame via Playwright', async () => {
    const comp = await selectComposition({
      serveUrl: bundleResult.bundleDir,
      id: 'DataChartsDemo',
    });
    const pngPath = join(outDir, 'charts-theme-still.png');
    const res = await renderStill({
      serveUrl: bundleResult.bundleDir,
      composition: comp,
      output: pngPath,
      frame: 30,
    });
    expect(res.width).toBe(1280);
    expect(res.height).toBe(720);
    const bytes = await readFile(pngPath);
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.length).toBeGreaterThan(5000);

    const chatComp = await selectComposition({
      serveUrl: bundleResult.bundleDir,
      id: 'ChatDialogueDemo',
    });
    const chatPngPath = join(outDir, 'conversation-theme-still.png');
    await renderStill({
      serveUrl: bundleResult.bundleDir,
      composition: chatComp,
      output: chatPngPath,
      frame: 24,
    });
    const chatBytes = await readFile(chatPngPath);
    expect(chatBytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(chatBytes.length).toBeGreaterThan(5000);
  });

  it('renders a still PNG frame', async () => {
    const comp = await selectComposition({
      serveUrl: bundleResult.bundleDir,
      id: 'HelloFlowmotion',
    });
    const pngPath = join(outDir, 'still.png');
    const res = await renderStill({
      serveUrl: bundleResult.bundleDir,
      composition: comp,
      output: pngPath,
      frame: 20,
    });

    expect(res.width).toBe(1280);
    expect(res.height).toBe(720);

    const bytes = await readFile(pngPath);
    // PNG magic header: 89 50 4E 47 0D 0A 1A 0A
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.length).toBeGreaterThan(5000);
  });

  it('renders HelloFlowmotion to MP4 with H.264 video and mixed AAC audio', async () => {
    const comp = await selectComposition({
      serveUrl: bundleResult.bundleDir,
      id: 'HelloFlowmotion',
      inputProps: { durationSeconds: 1 },
    });

    const mp4Path = join(outDir, 'hello.mp4');
    const result = await renderMedia({
      serveUrl: bundleResult.bundleDir,
      composition: comp,
      output: mp4Path,
      concurrency: 2,
    });

    expect(result.codec).toBe('h264');
    expect(result.renderedFrames).toBe(30);

    const fileStat = await stat(mp4Path);
    expect(fileStat.size).toBeGreaterThan(5000);

    const ffmpegPath = resolveFfmpegPath();
    const probe = await runFfmpeg(ffmpegPath, ['-hide_banner', '-i', mp4Path], {
      allowNonZero: true,
    });

    expect(probe.stderr).toMatch(/Video:\s*h264/i);
    expect(probe.stderr).toMatch(/yuv420p/i);
    expect(probe.stderr).toMatch(/1280x720/);
    expect(probe.stderr).toMatch(/Audio:\s*aac/i);
  });

  it('renders SpinningBadge to an animated GIF', async () => {
    const comp = await selectComposition({
      serveUrl: bundleResult.bundleDir,
      id: 'SpinningBadge',
    });

    const gifPath = join(outDir, 'badge.gif');
    const result = await renderMedia({
      serveUrl: bundleResult.bundleDir,
      composition: comp,
      output: gifPath,
      frameRange: [0, 14],
      concurrency: 2,
    });

    expect(result.codec).toBe('gif');
    expect(result.renderedFrames).toBe(15);

    const bytes = await readFile(gifPath);
    expect(bytes.subarray(0, 6).toString('ascii')).toBe('GIF89a');

    const ffmpegPath = resolveFfmpegPath();
    const probe = await runFfmpeg(ffmpegPath, ['-hide_banner', '-i', gifPath], {
      allowNonZero: true,
    });
    expect(probe.stderr).toMatch(/Video:\s*gif/i);
    expect(probe.stderr).toMatch(/320x320/);
  });

  it('executes built CLI commands (compositions, still, render)', async () => {
    const cliPath = resolve('dist/cli/index.js');

    const { stdout: listOut } = await execFileAsync(process.execPath, [
      cliPath,
      'compositions',
      'examples/basic/src/index.tsx',
      '--json',
    ]);
    const parsed = JSON.parse(listOut) as Array<{ id: string }>;
    const cliIds = parsed.map((c) => c.id);
    expect(cliIds).toContain('HelloFlowmotion');
    expect(cliIds).toContain('SpinningBadge');

    const cliStill = join(outDir, 'cli-still.png');
    await execFileAsync(process.execPath, [
      cliPath,
      'still',
      'examples/basic/src/index.tsx',
      'SpinningBadge',
      cliStill,
      '--frame',
      '5',
    ]);
    const stillBytes = await readFile(cliStill);
    expect(stillBytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');

    const cliMp4 = join(outDir, 'cli-render.mp4');
    await execFileAsync(process.execPath, [
      cliPath,
      'render',
      'examples/basic/src/index.tsx',
      'SpinningBadge',
      cliMp4,
      '--frames',
      '0-9',
    ]);
    const mp4Stat = await stat(cliMp4);
    expect(mp4Stat.size).toBeGreaterThan(2000);
  });
});
