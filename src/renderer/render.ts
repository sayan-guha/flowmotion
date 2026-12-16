import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { cpus, tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import type { Browser, Page } from 'playwright';
import type { AudioTrackFrameSample, ResolvedCompositionMetadata } from '../core/index.js';
import { mixAndMuxAudio } from './audio-mixer.js';
import { resolveFfmpegPath } from './ffmpeg.js';
import { serveStaticBundle } from './serve.js';

export type RenderCodec = 'h264' | 'gif';
export type StillImageFormat = 'png' | 'jpeg';

export interface RenderProgress {
  renderedFrames: number;
  encodedFrames: number;
  totalFrames: number;
  progress: number;
  stage: 'rendering' | 'muxing' | 'done';
}

interface FlowmotionBrowserBridge {
  getCompositions: (inputProps?: Record<string, unknown>) => Promise<ResolvedCompositionMetadata[]>;
  selectComposition: (
    id: string,
    inputProps?: Record<string, unknown>,
  ) => Promise<ResolvedCompositionMetadata>;
  seekToFrame: (frame: number) => Promise<AudioTrackFrameSample[]>;
}

interface RenderWindow extends Window {
  __FLOWMOTION__?: FlowmotionBrowserBridge;
  __FLOWMOTION_READY__?: boolean;
}

async function resolveServeTarget(serveUrlOrDir: string): Promise<{
  serveUrl: string;
  resolveAssetPath?: (urlPath: string) => string | null;
  cleanup: () => Promise<void>;
}> {
  if (/^https?:\/\//i.test(serveUrlOrDir)) {
    return {
      serveUrl: serveUrlOrDir,
      cleanup: async () => {},
    };
  }
  const server = await serveStaticBundle(serveUrlOrDir);
  return {
    serveUrl: server.serveUrl,
    resolveAssetPath: server.resolveAssetPath,
    cleanup: server.close,
  };
}

async function launchChromium(): Promise<Browser> {
  const { chromium } = await import('playwright');
  try {
    return await chromium.launch({
      headless: true,
      args: [
        '--disable-dev-shm-usage',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
      ],
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Failed to launch Playwright Chromium. If the browser binary is missing, run "npx playwright install chromium".\nOriginal error: ${msg}`,
    );
  }
}

async function openReadyPage(
  browser: Browser,
  serveUrl: string,
  width: number,
  height: number,
  deviceScaleFactor: number,
  timeoutMs: number,
): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor,
  });
  const page = await context.newPage();

  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(serveUrl, { waitUntil: 'load', timeout: timeoutMs });
  await page.waitForFunction(
    () => Boolean((window as RenderWindow).__FLOWMOTION_READY__),
    undefined,
    { timeout: timeoutMs },
  );

  if (pageErrors.length > 0) {
    await context.close();
    throw new Error(`Page error during Flowmotion initialization:\n${pageErrors.join('\n')}`);
  }

  return page;
}

/**
 * Discovers all compositions exported by a bundled Flowmotion project.
 */
export async function getCompositions(
  serveUrlOrDir: string,
  options: { inputProps?: Record<string, unknown>; timeoutInMilliseconds?: number } = {},
): Promise<ResolvedCompositionMetadata[]> {
  const timeoutMs = options.timeoutInMilliseconds ?? 30000;
  const target = await resolveServeTarget(serveUrlOrDir);
  const browser = await launchChromium();

  try {
    const page = await openReadyPage(browser, target.serveUrl, 1280, 720, 1, timeoutMs);
    const list = await page.evaluate(
      async (props) => {
        const bridge = (window as RenderWindow).__FLOWMOTION__;
        if (!bridge) throw new Error('Flowmotion bridge not initialized.');
        return bridge.getCompositions(props);
      },
      options.inputProps,
    );
    return list;
  } finally {
    await browser.close();
    await target.cleanup();
  }
}

/**
 * Selects a specific composition by ID and resolves its final metadata (`calculateMetadata` + `inputProps`).
 */
export async function selectComposition({
  serveUrl,
  id,
  inputProps,
  timeoutInMilliseconds = 30000,
}: {
  serveUrl: string;
  id: string;
  inputProps?: Record<string, unknown>;
  timeoutInMilliseconds?: number;
}): Promise<ResolvedCompositionMetadata> {
  const target = await resolveServeTarget(serveUrl);
  const browser = await launchChromium();

  try {
    const page = await openReadyPage(browser, target.serveUrl, 1280, 720, 1, timeoutInMilliseconds);
    return await page.evaluate(
      async ({ compId, props }) => {
        const bridge = (window as RenderWindow).__FLOWMOTION__;
        if (!bridge) throw new Error('Flowmotion bridge not initialized.');
        return bridge.selectComposition(compId, props);
      },
      { compId: id, props: inputProps },
    );
  } finally {
    await browser.close();
    await target.cleanup();
  }
}

/**
 * Captures a single frame of a composition as a PNG or JPEG file.
 */
export async function renderStill({
  serveUrl,
  composition,
  output,
  frame = 0,
  imageFormat = 'png',
  jpegQuality = 90,
  scale = 1,
  inputProps,
  timeoutInMilliseconds = 30000,
}: {
  serveUrl: string;
  composition: ResolvedCompositionMetadata;
  output: string;
  frame?: number;
  imageFormat?: StillImageFormat;
  jpegQuality?: number;
  scale?: number;
  inputProps?: Record<string, unknown>;
  timeoutInMilliseconds?: number;
}): Promise<{ output: string; frame: number; width: number; height: number }> {
  const absOut = resolve(output);
  await mkdir(dirname(absOut), { recursive: true });

  const target = await resolveServeTarget(serveUrl);
  const browser = await launchChromium();

  try {
    const page = await openReadyPage(
      browser,
      target.serveUrl,
      composition.width,
      composition.height,
      scale,
      timeoutInMilliseconds,
    );

    const mergedProps = inputProps ? { ...composition.props, ...inputProps } : composition.props;
    const resolvedMeta = await page.evaluate(
      async ({ compId, props }) => {
        const bridge = (window as RenderWindow).__FLOWMOTION__;
        if (!bridge) throw new Error('Flowmotion bridge not initialized.');
        return bridge.selectComposition(compId, props);
      },
      { compId: composition.id, props: mergedProps },
    );

    if (
      resolvedMeta.width !== composition.width ||
      resolvedMeta.height !== composition.height
    ) {
      await page.setViewportSize({
        width: resolvedMeta.width,
        height: resolvedMeta.height,
      });
    }

    const clampedFrame = Math.min(Math.max(0, frame), Math.max(0, resolvedMeta.durationInFrames - 1));
    await page.evaluate(async (f) => {
      const bridge = (window as RenderWindow).__FLOWMOTION__;
      if (!bridge) throw new Error('Flowmotion bridge not initialized.');
      await bridge.seekToFrame(f);
    }, clampedFrame);

    const stage = page.locator('#flowmotion-stage');
    const buf = await stage.screenshot({
      type: imageFormat,
      quality: imageFormat === 'jpeg' ? jpegQuality : undefined,
      animations: 'disabled',
    });

    await writeFile(absOut, buf);
    return {
      output: absOut,
      frame: clampedFrame,
      width: Math.round(resolvedMeta.width * scale),
      height: Math.round(resolvedMeta.height * scale),
    };
  } finally {
    await browser.close();
    await target.cleanup();
  }
}

function inferCodec(codec: RenderCodec | undefined, output: string): RenderCodec {
  if (codec) return codec;
  const ext = extname(output).toLowerCase();
  if (ext === '.gif') return 'gif';
  return 'h264';
}

function writeChunkWithBackpressure(
  stream: NodeJS.WritableStream,
  chunk: Buffer,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (err: Error) => {
      stream.removeListener('drain', onDrain);
      reject(err);
    };
    const onDrain = () => {
      stream.removeListener('error', onError);
      resolve();
    };
    stream.once('error', onError);
    const ok = stream.write(chunk);
    if (ok) {
      stream.removeListener('error', onError);
      resolve();
    } else {
      stream.once('drain', onDrain);
    }
  });
}

/**
 * Renders a Flowmotion composition to MP4 (H.264 + sample-accurate mixed AAC audio) or animated GIF
 * using parallel Playwright browser tabs piped directly into FFmpeg.
 */
export async function renderMedia({
  serveUrl,
  composition,
  output,
  codec: explicitCodec,
  imageFormat = 'png',
  jpegQuality = 90,
  crf = 18,
  scale = 1,
  concurrency: explicitConcurrency,
  frameRange,
  inputProps,
  overwrite = true,
  ffmpegPath: explicitFfmpegPath,
  timeoutInMilliseconds = 60000,
  onProgress,
  signal,
}: {
  serveUrl: string;
  composition: ResolvedCompositionMetadata;
  output: string;
  codec?: RenderCodec;
  imageFormat?: StillImageFormat;
  jpegQuality?: number;
  crf?: number;
  scale?: number;
  concurrency?: number;
  frameRange?: [number, number];
  inputProps?: Record<string, unknown>;
  overwrite?: boolean;
  ffmpegPath?: string;
  timeoutInMilliseconds?: number;
  onProgress?: (progress: RenderProgress) => void;
  signal?: AbortSignal;
}): Promise<{ output: string; codec: RenderCodec; renderedFrames: number }> {
  const absOut = resolve(output);
  if (!overwrite && existsSync(absOut)) {
    throw new Error(`Output file already exists: ${absOut} (pass overwrite: true or --overwrite).`);
  }
  await mkdir(dirname(absOut), { recursive: true });

  const codec = inferCodec(explicitCodec, absOut);
  const ffmpegPath = resolveFfmpegPath(explicitFfmpegPath);
  const effectiveImageFormat: StillImageFormat = codec === 'gif' ? 'png' : imageFormat;

  const target = await resolveServeTarget(serveUrl);
  const browser = await launchChromium();
  const tempWorkDir = await mkdtemp(join(tmpdir(), 'flowmotion-render-'));

  let ffmpegProcess: ReturnType<typeof spawn> | null = null;

  try {
    const mergedProps = inputProps ? { ...composition.props, ...inputProps } : composition.props;
    const defaultConcurrency = Math.min(4, Math.max(1, cpus().length - 1));

    // Use first tab to resolve exact metadata (duration/dimensions)
    const probePage = await openReadyPage(
      browser,
      target.serveUrl,
      composition.width,
      composition.height,
      scale,
      timeoutInMilliseconds,
    );

    const resolvedMeta = await probePage.evaluate(
      async ({ compId, props }) => {
        const bridge = (window as RenderWindow).__FLOWMOTION__;
        if (!bridge) throw new Error('Flowmotion bridge not initialized.');
        return bridge.selectComposition(compId, props);
      },
      { compId: composition.id, props: mergedProps },
    );

    if (
      resolvedMeta.width !== composition.width ||
      resolvedMeta.height !== composition.height
    ) {
      await probePage.setViewportSize({
        width: resolvedMeta.width,
        height: resolvedMeta.height,
      });
    }

    const startFrame = Math.max(0, frameRange ? frameRange[0] : 0);
    const endFrame = Math.min(
      resolvedMeta.durationInFrames - 1,
      frameRange ? frameRange[1] : resolvedMeta.durationInFrames - 1,
    );

    if (endFrame < startFrame) {
      throw new Error(`Invalid frameRange [${startFrame}, ${endFrame}] for duration ${resolvedMeta.durationInFrames}.`);
    }

    const totalFrames = endFrame - startFrame + 1;
    const workerCount = Math.min(
      totalFrames,
      Math.max(1, explicitConcurrency ?? defaultConcurrency),
    );

    const pages: Page[] = [probePage];
    for (let i = 1; i < workerCount; i++) {
      const p = await openReadyPage(
        browser,
        target.serveUrl,
        resolvedMeta.width,
        resolvedMeta.height,
        scale,
        timeoutInMilliseconds,
      );
      await p.evaluate(
        async ({ compId, props }) => {
          const bridge = (window as RenderWindow).__FLOWMOTION__;
          if (!bridge) throw new Error('Flowmotion bridge not initialized.');
          return bridge.selectComposition(compId, props);
        },
        { compId: resolvedMeta.id, props: resolvedMeta.props },
      );
      pages.push(p);
    }

    const videoTargetPath =
      codec === 'h264' ? join(tempWorkDir, 'video-only.mp4') : absOut;

    const inputCodec = effectiveImageFormat === 'jpeg' ? 'mjpeg' : 'png';
    const ffmpegArgs: string[] = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-vcodec',
      inputCodec,
      '-framerate',
      String(resolvedMeta.fps),
      '-i',
      'pipe:0',
    ];

    if (codec === 'h264') {
      ffmpegArgs.push(
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        String(crf),
        '-preset',
        'medium',
        '-vf',
        'pad=ceil(iw/2)*2:ceil(ih/2)*2',
        '-movflags',
        '+faststart',
        '-y',
        videoTargetPath,
      );
    } else {
      ffmpegArgs.push(
        '-vf',
        'split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3',
        '-loop',
        '0',
        '-y',
        videoTargetPath,
      );
    }

    ffmpegProcess = spawn(ffmpegPath, ffmpegArgs, {
      stdio: ['pipe', 'ignore', 'pipe'],
      windowsHide: true,
    });

    let ffmpegStderr = '';
    ffmpegProcess.stderr?.on('data', (chunk: Buffer) => {
      ffmpegStderr += chunk.toString('utf8');
    });

    const ffmpegExitPromise = new Promise<void>((resolveExit, rejectExit) => {
      ffmpegProcess!.on('error', (err) => {
        rejectExit(new Error(`Failed to spawn FFmpeg (${ffmpegPath}): ${err.message}`));
      });
      ffmpegProcess!.on('close', (code) => {
        if ((code ?? 1) !== 0) {
          rejectExit(new Error(`FFmpeg encoding failed (code ${code}):\n${ffmpegStderr.slice(-2000)}`));
        } else {
          resolveExit();
        }
      });
    });

    let nextFrameToAssign = startFrame;
    let nextFrameToEncode = startFrame;
    let renderedFrames = 0;
    let encodedFrames = 0;
    let fatalError: Error | null = null;

    const frameBuffers = new Map<number, Buffer>();
    const allAudioSamples: AudioTrackFrameSample[] = [];
    let flushingPromise: Promise<void> | null = null;
    const flusherWaiters = new Set<() => void>();

    const wakeWaiters = () => {
      for (const resolveWaiter of flusherWaiters) {
        resolveWaiter();
      }
      flusherWaiters.clear();
    };

    ffmpegProcess.stdin?.on('error', (err) => {
      fatalError = err instanceof Error ? err : new Error(String(err));
      wakeWaiters();
    });

    const flushInOrder = async () => {
      if (flushingPromise) {
        await flushingPromise;
      }
      while (frameBuffers.has(nextFrameToEncode) && !fatalError) {
        if (flushingPromise) {
          await flushingPromise;
          continue;
        }
        flushingPromise = (async () => {
          try {
            while (frameBuffers.has(nextFrameToEncode) && !fatalError) {
              const buf = frameBuffers.get(nextFrameToEncode)!;
              frameBuffers.delete(nextFrameToEncode);
              await writeChunkWithBackpressure(ffmpegProcess!.stdin!, buf);
              encodedFrames++;
              nextFrameToEncode++;
              onProgress?.({
                renderedFrames,
                encodedFrames,
                totalFrames,
                progress: (renderedFrames * 0.7 + encodedFrames * 0.3) / totalFrames,
                stage: 'rendering',
              });
              wakeWaiters();
            }
          } catch (err) {
            fatalError = err instanceof Error ? err : new Error(String(err));
            wakeWaiters();
          } finally {
            flushingPromise = null;
          }
        })();
        await flushingPromise;
      }
    };

    const worker = async (page: Page) => {
      const stage = page.locator('#flowmotion-stage');
      while (!fatalError) {
        if (signal?.aborted) {
          fatalError = new Error('Render aborted.');
          wakeWaiters();
          break;
        }
        if (nextFrameToAssign > endFrame) {
          break;
        }
        const frame = nextFrameToAssign++;

        // Prevent unbounded memory growth if FFmpeg lags behind tabs
        while (frame - nextFrameToEncode > workerCount * 3 && !fatalError) {
          await new Promise<void>((r) => {
            flusherWaiters.add(r);
          });
        }
        if (fatalError) break;

        const frameAudioSamples = await page.evaluate(async (f) => {
          const bridge = (window as RenderWindow).__FLOWMOTION__;
          if (!bridge) throw new Error('Flowmotion bridge not initialized.');
          return bridge.seekToFrame(f);
        }, frame);

        for (const sample of frameAudioSamples) {
          allAudioSamples.push({
            ...sample,
            // Normalize globalFrame to start at 0 relative to rendered clip if frameRange is used
            globalFrame: sample.globalFrame - startFrame,
          });
        }

        const buf = await stage.screenshot({
          type: effectiveImageFormat,
          quality: effectiveImageFormat === 'jpeg' ? jpegQuality : undefined,
          animations: 'disabled',
        });

        frameBuffers.set(frame, buf);
        renderedFrames++;
        await flushInOrder();
      }
    };

    await Promise.all(pages.map((p) => worker(p)));
    await flushInOrder();

    if (fatalError) {
      throw fatalError;
    }

    if (encodedFrames !== totalFrames) {
      throw new Error(`Expected ${totalFrames} encoded frames, but encoded ${encodedFrames}.`);
    }

    ffmpegProcess.stdin?.end();
    await ffmpegExitPromise;

    if (codec === 'h264') {
      if (allAudioSamples.length > 0) {
        onProgress?.({
          renderedFrames,
          encodedFrames,
          totalFrames,
          progress: 0.92,
          stage: 'muxing',
        });
        await mixAndMuxAudio({
          ffmpegPath,
          videoOnlyPath: videoTargetPath,
          outputPath: absOut,
          samples: allAudioSamples,
          fps: resolvedMeta.fps,
          totalFrames,
          serveUrl: target.serveUrl,
          resolveLocalAsset: target.resolveAssetPath,
          signal,
        });
      } else {
        await rm(absOut, { force: true });
        try {
          await rename(videoTargetPath, absOut);
        } catch (err) {
          if ((err as NodeJS.ErrnoException)?.code === 'EXDEV') {
            await copyFile(videoTargetPath, absOut);
            await rm(videoTargetPath, { force: true });
          } else {
            throw err;
          }
        }
      }
    }

    onProgress?.({
      renderedFrames,
      encodedFrames,
      totalFrames,
      progress: 1,
      stage: 'done',
    });

    return {
      output: absOut,
      codec,
      renderedFrames,
    };
  } finally {
    if (ffmpegProcess && !ffmpegProcess.killed && ffmpegProcess.exitCode === null) {
      ffmpegProcess.kill('SIGTERM');
    }
    await browser.close();
    await target.cleanup();
    await rm(tempWorkDir, { recursive: true, force: true });
  }
}
