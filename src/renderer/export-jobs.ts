import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isAbsolute, relative, resolve } from 'node:path';
import type { AuthenticatedRequest } from './auth/middleware.js';
import type { UserAuthStore } from './auth/store.js';
import { bundle } from './bundle.js';
import { renderMedia, selectComposition } from './render.js';
import type { RenderCodec } from './render.js';

export const STUDIO_EXPORT_BASE_PATH = '/__flowmotion/api/export';

export type StudioExportJobStatus =
  | 'bundling'
  | 'rendering'
  | 'muxing'
  | 'done'
  | 'error'
  | 'cancelled';

export interface StudioExportRequest {
  compositionId: string;
  inputProps?: Record<string, unknown>;
  codec?: RenderCodec;
  crf?: number;
  scale?: number;
  frameRange?: [number, number];
  fileName?: string;
}

export interface StudioExportJobInfo {
  jobId: string;
  compositionId: string;
  codec: RenderCodec;
  status: StudioExportJobStatus;
  stage: StudioExportJobStatus;
  progress: number;
  renderedFrames: number;
  encodedFrames: number;
  totalFrames: number;
  fileName: string;
  outputPath: string;
  fileSizeBytes?: number;
  downloadUrl?: string;
  error?: string;
  startedAt: number;
  finishedAt?: number;
}

export type StudioExportHandler = (input: {
  projectRoot: string;
  entryPoint: string;
  compositionId: string;
  outputPath: string;
  codec: RenderCodec;
  crf: number;
  scale: number;
  frameRange?: [number, number];
  inputProps?: Record<string, unknown>;
  signal: AbortSignal;
  onProgress: (update: Partial<StudioExportJobInfo>) => void;
}) => Promise<{ output: string; renderedFrames: number }>;

interface InternalExportJob extends StudioExportJobInfo {
  absOutputPath: string;
  controller: AbortController;
  ownerUserId?: string;
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {} as T;
  }
  return JSON.parse(raw) as T;
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

/**
 * Normalizes a requested export filename into a safe file inside `out/`.
 */
export function sanitizeExportFileName(
  raw: string | undefined,
  compositionId: string,
  codec: RenderCodec,
): string {
  const ext = codec === 'gif' ? '.gif' : '.mp4';
  const fallbackStem =
    compositionId.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'video';

  const baseInput = (raw ?? '')
    .trim()
    .split(/[\\/]/)
    .pop() ?? '';

  let cleaned = baseInput
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^\.+/, '')
    .replace(/^-+|-+$/g, '');

  if (!cleaned) {
    cleaned = fallbackStem;
  }

  const lower = cleaned.toLowerCase();
  if (lower.endsWith('.mp4') || lower.endsWith('.gif')) {
    cleaned = cleaned.replace(/\.(mp4|gif)$/i, ext);
  } else {
    cleaned = `${cleaned}${ext}`;
  }

  return cleaned;
}

function resolveOutFile(projectRoot: string, fileName: string): {
  relPath: string;
  absPath: string;
} {
  const outDir = resolve(projectRoot, 'out');
  const absPath = resolve(outDir, fileName);
  const rel = relative(outDir, absPath);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`Invalid export filename "${fileName}".`);
  }
  return {
    relPath: `out/${rel.replace(/\\/g, '/')}`,
    absPath,
  };
}

function toPublicJob(job: InternalExportJob): StudioExportJobInfo {
  const { absOutputPath: _abs, controller: _ctrl, ...pub } = job;
  return { ...pub };
}

function normalizeFrameRange(raw: unknown): [number, number] | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const a = Number(raw[0]);
  const b = Number(raw[1]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return undefined;
  const start = Math.max(0, Math.round(a));
  const end = Math.max(start, Math.round(b));
  return [start, end];
}

export type ExportConnectMiddleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
) => void;

/**
 * Creates the Connect/Vite middleware managing background Studio MP4/GIF exports.
 */
export function createStudioExportMiddleware({
  projectRoot,
  userEntryPath,
  exportOverride,
  authStore,
  authEnabled = false,
}: {
  projectRoot: string;
  userEntryPath: string;
  exportOverride?: StudioExportHandler;
  authStore?: UserAuthStore;
  authEnabled?: boolean;
}): ExportConnectMiddleware {
  const jobs = new Map<string, InternalExportJob>();
  let activeJobId: string | null = null;

  const runJob = async (job: InternalExportJob, reqBody: StudioExportRequest) => {
    const crf = Math.round(clampNumber(reqBody.crf, 18, 0, 51));
    const scale = clampNumber(reqBody.scale, 1, 0.25, 4);
    const frameRange = normalizeFrameRange(reqBody.frameRange);

    let bundleCleanup: (() => Promise<void>) | undefined;

    try {
      await mkdir(resolve(projectRoot, 'out'), { recursive: true });

      if (exportOverride) {
        const res = await exportOverride({
          projectRoot,
          entryPoint: userEntryPath,
          compositionId: job.compositionId,
          outputPath: job.absOutputPath,
          codec: job.codec,
          crf,
          scale,
          frameRange,
          inputProps: reqBody.inputProps,
          signal: job.controller.signal,
          onProgress: (update) => {
            if (job.controller.signal.aborted) return;
            Object.assign(job, update);
          },
        });
        if (job.controller.signal.aborted) {
          job.status = 'cancelled';
          job.stage = 'cancelled';
          job.finishedAt = Date.now();
          return;
        }
        job.renderedFrames = res.renderedFrames;
        job.encodedFrames = res.renderedFrames;
      } else {
        job.status = 'bundling';
        job.stage = 'bundling';
        job.progress = 0.04;

        const b = await bundle({
          entryPoint: userEntryPath,
          cwd: projectRoot,
        });
        bundleCleanup = b.cleanup;

        if (job.controller.signal.aborted) {
          job.status = 'cancelled';
          job.stage = 'cancelled';
          job.finishedAt = Date.now();
          return;
        }

        job.progress = 0.08;
        const composition = await selectComposition({
          serveUrl: b.bundleDir,
          id: job.compositionId,
          inputProps: reqBody.inputProps,
        });

        if (job.controller.signal.aborted) {
          job.status = 'cancelled';
          job.stage = 'cancelled';
          job.finishedAt = Date.now();
          return;
        }

        const startF = frameRange ? Math.max(0, frameRange[0]) : 0;
        const endF = frameRange
          ? Math.min(composition.durationInFrames - 1, frameRange[1])
          : composition.durationInFrames - 1;
        job.totalFrames = Math.max(1, endF - startF + 1);
        job.status = 'rendering';
        job.stage = 'rendering';
        job.progress = 0.1;

        const result = await renderMedia({
          serveUrl: b.bundleDir,
          composition,
          output: job.absOutputPath,
          codec: job.codec,
          crf,
          scale,
          frameRange,
          inputProps: reqBody.inputProps,
          overwrite: true,
          signal: job.controller.signal,
          onProgress: (p) => {
            if (job.controller.signal.aborted) return;
            job.renderedFrames = p.renderedFrames;
            job.encodedFrames = p.encodedFrames;
            job.totalFrames = p.totalFrames;
            if (p.stage === 'muxing') {
              job.status = 'muxing';
              job.stage = 'muxing';
              job.progress = 0.92;
            } else if (p.stage === 'rendering') {
              job.status = 'rendering';
              job.stage = 'rendering';
              job.progress = Math.min(0.9, 0.1 + p.progress * 0.8);
            }
          },
        });

        job.renderedFrames = result.renderedFrames;
        job.encodedFrames = result.renderedFrames;
      }

      if (job.controller.signal.aborted) {
        job.status = 'cancelled';
        job.stage = 'cancelled';
        job.finishedAt = Date.now();
        return;
      }

      const info = await stat(job.absOutputPath);
      job.fileSizeBytes = info.size;
      job.status = 'done';
      job.stage = 'done';
      job.progress = 1;
      job.downloadUrl = `${STUDIO_EXPORT_BASE_PATH}/download/${job.jobId}`;
      job.finishedAt = Date.now();
    } catch (err) {
      if (job.controller.signal.aborted) {
        job.status = 'cancelled';
        job.stage = 'cancelled';
      } else {
        job.status = 'error';
        job.stage = 'error';
        if (err instanceof Error) {
          const cause = (err as Error & { cause?: unknown }).cause;
          const causeDetail =
            cause && typeof cause === 'object'
              ? [
                  'code' in cause && typeof (cause as { code?: unknown }).code === 'string'
                    ? (cause as { code: string }).code
                    : '',
                  'message' in cause && typeof (cause as { message?: unknown }).message === 'string'
                    ? (cause as { message: string }).message
                    : '',
                ]
                  .filter(Boolean)
                  .join(': ')
              : '';
          job.error =
            causeDetail && !err.message.includes(causeDetail)
              ? `${err.message} (${causeDetail})`
              : err.message;
        } else {
          job.error = String(err);
        }
      }
      job.finishedAt = Date.now();
    } finally {
      if (activeJobId === job.jobId) {
        activeJobId = null;
      }
      await bundleCleanup?.().catch(() => {});
    }
  };

  return (req, res, next) => {
    const urlObj = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = urlObj.pathname;
    if (!pathname.startsWith(STUDIO_EXPORT_BASE_PATH)) {
      next();
      return;
    }

    const subRoute = pathname.slice(STUDIO_EXPORT_BASE_PATH.length);
    const user = (req as AuthenticatedRequest).flowmotionUser ?? null;

    void (async () => {
      try {
        if (req.method === 'POST' && subRoute === '/start') {
          if (activeJobId !== null) {
            sendJson(res, 409, {
              error: 'An export is already in progress. Cancel it or wait for it to finish.',
            });
            return;
          }

          const body = await readJsonBody<Partial<StudioExportRequest>>(req);
          const compositionId = typeof body.compositionId === 'string' ? body.compositionId.trim() : '';
          if (!compositionId) {
            sendJson(res, 400, { error: 'compositionId is required.' });
            return;
          }

          if (authEnabled && authStore && user && !authStore.isVideoOwnedBy(compositionId, user.id)) {
            sendJson(res, 403, { error: 'You do not have permission to export this composition.' });
            return;
          }

          const codec: RenderCodec = body.codec === 'gif' ? 'gif' : 'h264';
          const fileName = sanitizeExportFileName(body.fileName, compositionId, codec);
          const { relPath, absPath } = resolveOutFile(projectRoot, fileName);

          const jobId = randomUUID();
          const job: InternalExportJob = {
            jobId,
            compositionId,
            codec,
            status: 'bundling',
            stage: 'bundling',
            progress: 0.02,
            renderedFrames: 0,
            encodedFrames: 0,
            totalFrames: 0,
            fileName,
            outputPath: relPath,
            absOutputPath: absPath,
            controller: new AbortController(),
            startedAt: Date.now(),
            ownerUserId: user?.id,
          };

          jobs.set(jobId, job);
          activeJobId = jobId;

          if (authEnabled && authStore && user) {
            authStore.recordAudit({
              actorUserId: user.id,
              actorUsername: user.username,
              action: 'video.export',
              targetType: 'composition',
              targetId: compositionId,
              details: { codec, fileName },
            });
          }

          void runJob(job, {
            compositionId,
            inputProps: body.inputProps,
            codec,
            crf: body.crf,
            scale: body.scale,
            frameRange: body.frameRange,
            fileName,
          });

          sendJson(res, 202, toPublicJob(job));
          return;
        }

        if (req.method === 'GET' && subRoute === '/jobs') {
          const list = Array.from(jobs.values())
            .filter((j) => !authEnabled || !user || j.ownerUserId === user.id)
            .sort((a, b) => b.startedAt - a.startedAt)
            .map(toPublicJob);
          sendJson(res, 200, { jobs: list });
          return;
        }

        if (req.method === 'GET' && subRoute.startsWith('/status/')) {
          const jobId = subRoute.slice('/status/'.length);
          const job = jobs.get(jobId);
          if (!job) {
            sendJson(res, 404, { error: `Export job "${jobId}" not found.` });
            return;
          }
          if (authEnabled && user && job.ownerUserId !== user.id) {
            sendJson(res, 403, { error: 'You do not have permission to access this export job.' });
            return;
          }
          sendJson(res, 200, toPublicJob(job));
          return;
        }

        if (req.method === 'POST' && subRoute.startsWith('/cancel/')) {
          const jobId = subRoute.slice('/cancel/'.length);
          const job = jobs.get(jobId);
          if (!job) {
            sendJson(res, 404, { error: `Export job "${jobId}" not found.` });
            return;
          }
          if (authEnabled && user && job.ownerUserId !== user.id) {
            sendJson(res, 403, { error: 'You do not have permission to cancel this export job.' });
            return;
          }
          if (job.status !== 'done' && job.status !== 'error') {
            job.controller.abort();
            job.status = 'cancelled';
            job.stage = 'cancelled';
            job.finishedAt = Date.now();
            if (activeJobId === jobId) {
              activeJobId = null;
            }
          }
          sendJson(res, 200, { ok: true, jobId, status: job.status });
          return;
        }

        if (req.method === 'GET' && subRoute.startsWith('/download/')) {
          const jobId = subRoute.slice('/download/'.length);
          const job = jobs.get(jobId);
          if (!job) {
            sendJson(res, 404, { error: `Export job "${jobId}" not found.` });
            return;
          }
          if (authEnabled && user && job.ownerUserId !== user.id) {
            sendJson(res, 403, { error: 'You do not have permission to download this export.' });
            return;
          }
          if (job.status !== 'done' || !existsSync(job.absOutputPath)) {
            sendJson(res, 409, { error: 'Exported video file is not ready yet.' });
            return;
          }

          const fileStat = await stat(job.absOutputPath);
          const totalSize = fileStat.size;
          const contentType = job.codec === 'gif' ? 'image/gif' : 'video/mp4';
          const inline = urlObj.searchParams.get('inline') === '1';

          res.setHeader('Content-Type', contentType);
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader(
            'Content-Disposition',
            `${inline ? 'inline' : 'attachment'}; filename="${job.fileName}"`,
          );

          const rangeHeader = req.headers.range;
          if (rangeHeader && totalSize > 0) {
            const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
            if (match) {
              const start = match[1] ? Number(match[1]) : 0;
              const end = match[2] ? Math.min(totalSize - 1, Number(match[2])) : totalSize - 1;
              if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < totalSize) {
                res.statusCode = 206;
                res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
                res.setHeader('Content-Length', String(end - start + 1));
                createReadStream(job.absOutputPath, { start, end }).pipe(res);
                return;
              }
            }
          }

          res.statusCode = 200;
          res.setHeader('Content-Length', String(totalSize));
          createReadStream(job.absOutputPath).pipe(res);
          return;
        }

        sendJson(res, 404, { error: `Unknown Studio Export endpoint: ${req.method} ${pathname}` });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        sendJson(res, 500, { error: message });
      }
    })();
  };
}
