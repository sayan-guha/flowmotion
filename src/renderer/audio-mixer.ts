import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AudioTrackDescriptor, AudioTrackFrameSample } from '../core/index.js';
import { runFfmpeg } from './ffmpeg.js';

export const AUDIO_SAMPLE_RATE = 48000;
export const AUDIO_CHANNELS = 2;

/**
 * Consolidates per-frame audio samples collected across parallel browser tabs
 * into contiguous timeline clip descriptors with per-frame volume envelopes.
 */
export function consolidateAudioSamples(
  samples: readonly AudioTrackFrameSample[],
  masterFps: number,
): AudioTrackDescriptor[] {
  if (samples.length === 0) {
    return [];
  }

  const byTrack = new Map<string, AudioTrackFrameSample[]>();
  for (const sample of samples) {
    const existing = byTrack.get(sample.trackId) ?? [];
    existing.push(sample);
    byTrack.set(sample.trackId, existing);
  }

  const descriptors: AudioTrackDescriptor[] = [];

  for (const [trackId, trackSamples] of byTrack.entries()) {
    const sorted = [...trackSamples].sort((a, b) => a.globalFrame - b.globalFrame);

    // Split into contiguous segments if a track unmounted and remounted
    let segment: AudioTrackFrameSample[] = [];
    const flushSegment = () => {
      if (segment.length === 0) return;
      const first = segment[0]!;
      const last = segment[segment.length - 1]!;
      const volumes = segment.map((s) => (s.muted ? 0 : s.volume));
      const sampleFps = Math.max(1, first.fps ?? masterFps);
      const safeMasterFps = Math.max(1, masterFps);
      const ownRate = first.audioPlaybackRate ?? first.playbackRate;
      const trimmedSourceFrames =
        first.localFrame > 0 ? first.localFrame * Math.max(0.1, ownRate) : 0;
      const effectiveStartFrom =
        ((first.startFrom + trimmedSourceFrames) * safeMasterFps) / sampleFps;

      descriptors.push({
        trackId,
        src: first.src,
        timelineStartFrame: first.globalFrame,
        timelineEndFrame: last.globalFrame + 1,
        startFrom: effectiveStartFrom,
        endAt: first.endAt,
        loop: first.loop,
        playbackRate: first.playbackRate,
        volumes,
        muted: segment.every((s) => s.muted),
        name: first.name,
      });
      segment = [];
    };

    for (const s of sorted) {
      if (segment.length === 0) {
        segment.push(s);
        continue;
      }
      const prev = segment[segment.length - 1]!;
      if (s.globalFrame === prev.globalFrame + 1 && s.src === prev.src) {
        segment.push(s);
      } else if (s.globalFrame === prev.globalFrame) {
        // Duplicate frame sample (keep latest)
        segment[segment.length - 1] = s;
      } else {
        flushSegment();
        segment.push(s);
      }
    }
    flushSegment();
  }

  return descriptors.filter((d) => !d.muted && d.volumes.some((v) => v > 0));
}

function buildAtempoFilter(playbackRate: number): string | null {
  if (Math.abs(playbackRate - 1) < 1e-4) {
    return null;
  }
  const filters: string[] = [];
  let remaining = playbackRate;
  while (remaining > 2.0) {
    filters.push('atempo=2.0');
    remaining /= 2.0;
  }
  while (remaining < 0.5) {
    filters.push('atempo=0.5');
    remaining /= 0.5;
  }
  filters.push(`atempo=${remaining.toFixed(6)}`);
  return filters.join(',');
}

/**
 * Decodes an audio file into interleaved 48kHz stereo f32le PCM samples,
 * applying `startFromSec`, `loop`, `playbackRate`, and target clip `durationSec`.
 */
export function decodeAudioToPcm({
  ffmpegPath,
  inputPath,
  startFromSec,
  durationSec,
  loop,
  playbackRate,
  sampleRate = AUDIO_SAMPLE_RATE,
  channels = AUDIO_CHANNELS,
}: {
  ffmpegPath: string;
  inputPath: string;
  startFromSec: number;
  durationSec: number;
  loop: boolean;
  playbackRate: number;
  sampleRate?: number;
  channels?: number;
}): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const args: string[] = ['-hide_banner', '-loglevel', 'error'];
    if (loop) {
      args.push('-stream_loop', '-1');
    }
    if (startFromSec > 0) {
      args.push('-ss', startFromSec.toFixed(6));
    }
    args.push('-i', inputPath);
    args.push('-t', Math.max(0.001, durationSec).toFixed(6));

    const atempo = buildAtempoFilter(playbackRate);
    if (atempo) {
      args.push('-filter:a', atempo);
    }

    args.push('-vn', '-ac', String(channels), '-ar', String(sampleRate), '-f', 'f32le', 'pipe:1');

    const child = spawn(ffmpegPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    const chunks: Buffer[] = [];
    let stderr = '';

    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      reject(new Error(`Failed to decode audio "${inputPath}": ${err.message}`));
    });

    child.on('close', (code) => {
      if ((code ?? 1) !== 0) {
        reject(new Error(`FFmpeg audio decode failed for "${inputPath}" (code ${code}): ${stderr}`));
        return;
      }
      const raw = Buffer.concat(chunks);
      const alignedBytes = raw.byteLength - (raw.byteLength % 4);
      const floats = new Float32Array(alignedBytes / 4);
      for (let i = 0; i < floats.length; i++) {
        floats[i] = raw.readFloatLE(i * 4);
      }
      resolve(floats);
    });
  });
}

export interface DecodedAudioClip {
  descriptor: AudioTrackDescriptor;
  pcm: Float32Array;
}

/**
 * Mixes decoded stereo PCM clips onto a single timeline buffer with sample-level
 * linearly interpolated per-frame volume envelopes.
 */
export function mixAudioClipsToBuffer(
  clips: readonly DecodedAudioClip[],
  totalDurationSec: number,
  fps: number,
  sampleRate = AUDIO_SAMPLE_RATE,
  channels = AUDIO_CHANNELS,
): Float32Array {
  const totalFramesInSamples = Math.max(1, Math.ceil(totalDurationSec * sampleRate));
  const out = new Float32Array(totalFramesInSamples * channels);
  const samplesPerVideoFrame = sampleRate / fps;

  for (const { descriptor, pcm } of clips) {
    const startSample = Math.max(0, Math.round((descriptor.timelineStartFrame / fps) * sampleRate));
    const endSample = Math.min(
      totalFramesInSamples,
      Math.round((descriptor.timelineEndFrame / fps) * sampleRate),
    );
    const clipSampleCount = Math.floor(pcm.length / channels);
    const numVolumePoints = descriptor.volumes.length;

    if (numVolumePoints === 0 || clipSampleCount === 0 || endSample <= startSample) {
      continue;
    }

    for (let s = startSample; s < endSample; s++) {
      const localSampleIdx = s - startSample;
      if (localSampleIdx >= clipSampleCount) {
        break;
      }

      // Linear interpolation across per-frame volume keyframes for click-free automation
      const exactFrame = localSampleIdx / samplesPerVideoFrame;
      const f0 = Math.min(numVolumePoints - 1, Math.max(0, Math.floor(exactFrame)));
      const f1 = Math.min(numVolumePoints - 1, f0 + 1);
      const frac = exactFrame - f0;
      const v0 = descriptor.volumes[f0] ?? 1;
      const v1 = descriptor.volumes[f1] ?? v0;
      const gain = v0 + (v1 - v0) * frac;

      if (gain <= 0) continue;

      const srcBase = localSampleIdx * channels;
      const dstBase = s * channels;
      for (let ch = 0; ch < channels; ch++) {
        out[dstBase + ch] = out[dstBase + ch]! + pcm[srcBase + ch]! * gain;
      }
    }
  }

  // Soft clamp to [-1, 1]
  for (let i = 0; i < out.length; i++) {
    const v = out[i]!;
    if (v > 1) out[i] = 1;
    else if (v < -1) out[i] = -1;
  }

  return out;
}

/**
 * Encodes an interleaved Float32Array PCM buffer as a 16-bit PCM WAV file buffer.
 */
export function encodeWav(
  pcm: Float32Array,
  sampleRate = AUDIO_SAMPLE_RATE,
  channels = AUDIO_CHANNELS,
): Buffer {
  const bytesPerSample = 2;
  const dataSize = pcm.length * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * channels * bytesPerSample, 28);
  buffer.writeUInt16LE(channels * bytesPerSample, 32);
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < pcm.length; i++) {
    const clamped = Math.max(-1, Math.min(1, pcm[i]!));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    buffer.writeInt16LE(int16, offset);
    offset += 2;
  }

  return buffer;
}

function extensionForAudioMime(mime: string): string {
  const clean = mime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (clean === 'audio/wav' || clean === 'audio/wave' || clean === 'audio/x-wav') return '.wav';
  if (clean === 'audio/mpeg' || clean === 'audio/mp3') return '.mp3';
  if (clean === 'audio/ogg' || clean === 'audio/opus') return '.ogg';
  if (clean === 'audio/aac') return '.aac';
  if (clean === 'audio/mp4' || clean === 'audio/m4a' || clean === 'audio/x-m4a') return '.m4a';
  if (clean === 'audio/flac') return '.flac';
  if (clean === 'audio/webm') return '.webm';
  return '.audio';
}

function summarizeAudioSrcForError(src: string): string {
  return src.length > 120 ? `${src.slice(0, 120)}...` : src;
}

/**
 * Resolves an `<Audio src>` URI (including inline `data:` URIs, `file://` URLs,
 * local bundled files, and HTTP assets) to a local file path for FFmpeg decoding.
 */
export async function resolveAudioSourceFile(
  src: string,
  serveUrl: string,
  resolveLocalAsset: ((urlPath: string) => string | null) | undefined,
  tempDir: string,
  index: number,
): Promise<string> {
  // Handle inline data: URIs directly without HTTP fetch
  if (/^data:/i.test(src)) {
    const commaIdx = src.indexOf(',');
    if (commaIdx === -1) {
      throw new Error(`Invalid data: audio URI "${summarizeAudioSrcForError(src)}".`);
    }
    const header = src.slice(5, commaIdx);
    const payload = src.slice(commaIdx + 1);
    const headerParts = header.split(';').map((p) => p.trim().toLowerCase());
    const mime = headerParts[0] && !headerParts[0].includes('=') ? headerParts[0] : '';
    const isBase64 = headerParts.includes('base64');
    const ext = extensionForAudioMime(mime);
    const bytes = isBase64
      ? Buffer.from(payload, 'base64')
      : Buffer.from(decodeURIComponent(payload), 'utf8');
    const tempFile = join(tempDir, `audio-${index}${ext}`);
    await writeFile(tempFile, bytes);
    return tempFile;
  }

  if (/^blob:/i.test(src)) {
    throw new Error(
      `Cannot export blob: audio URL "${summarizeAudioSrcForError(src)}". Use a data: URI or staticFile(...) instead.`,
    );
  }

  if (/^file:\/\//i.test(src)) {
    const localPath = fileURLToPath(src);
    if (existsSync(localPath)) {
      return localPath;
    }
    throw new Error(`Local audio file not found: "${localPath}".`);
  }

  // Handle absolute/relative URLs served from the bundle directory
  let pathname = src;
  let isRemote = false;

  if (/^https?:\/\//i.test(src)) {
    if (src.startsWith(serveUrl)) {
      pathname = src.slice(serveUrl.length);
    } else {
      isRemote = true;
    }
  }

  if (!isRemote && resolveLocalAsset) {
    const localPath = resolveLocalAsset(pathname);
    if (localPath && existsSync(localPath)) {
      return localPath;
    }
  }

  const fetchUrl = isRemote
    ? src
    : `${serveUrl.replace(/\/$/, '')}/${pathname.replace(/^\/+/, '')}`;

  let response: Response;
  try {
    response = await fetch(fetchUrl);
  } catch (err) {
    const cause =
      err instanceof Error
        ? (err as Error & { cause?: unknown }).cause
        : undefined;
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
    const baseMsg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Failed to fetch audio asset "${summarizeAudioSrcForError(src)}": ${baseMsg}${causeDetail ? ` (${causeDetail})` : ''}`,
    );
  }
  if (!response.ok) {
    throw new Error(
      `Failed to fetch audio asset "${summarizeAudioSrcForError(src)}" (${response.status} ${response.statusText})`,
    );
  }
  const arrBuf = await response.arrayBuffer();
  const extMatch = pathname.match(/\.[a-zA-Z0-9]+(?=$|\?)/);
  const ext = extMatch ? extMatch[0] : '.audio';
  const tempFile = join(tempDir, `audio-${index}${ext}`);
  await writeFile(tempFile, Buffer.from(arrBuf));
  return tempFile;
}

/**
 * Decodes, mixes, and muxes all collected `<Audio>` tracks with a rendered video-only MP4.
 */
export async function mixAndMuxAudio({
  ffmpegPath,
  videoOnlyPath,
  outputPath,
  samples,
  fps,
  totalFrames,
  serveUrl,
  resolveLocalAsset,
  signal,
}: {
  ffmpegPath: string;
  videoOnlyPath: string;
  outputPath: string;
  samples: readonly AudioTrackFrameSample[];
  fps: number;
  totalFrames: number;
  serveUrl: string;
  resolveLocalAsset?: (urlPath: string) => string | null;
  signal?: AbortSignal;
}): Promise<void> {
  const descriptors = consolidateAudioSamples(samples, fps);
  const tempDir = await mkdtemp(join(tmpdir(), 'flowmotion-audio-'));

  try {
    const decodedClips: DecodedAudioClip[] = [];
    const resolvedCache = new Map<string, string>();

    for (let i = 0; i < descriptors.length; i++) {
      const desc = descriptors[i]!;
      let localPath = resolvedCache.get(desc.src);
      if (!localPath) {
        localPath = await resolveAudioSourceFile(desc.src, serveUrl, resolveLocalAsset, tempDir, i);
        resolvedCache.set(desc.src, localPath);
      }
      const clipDurationSec = (desc.timelineEndFrame - desc.timelineStartFrame) / fps;
      const startFromSec = desc.startFrom / fps;

      const pcm = await decodeAudioToPcm({
        ffmpegPath,
        inputPath: localPath,
        startFromSec,
        durationSec: clipDurationSec,
        loop: desc.loop,
        playbackRate: desc.playbackRate,
      });

      decodedClips.push({ descriptor: desc, pcm });
    }

    const totalDurationSec = totalFrames / fps;
    const mixedPcm = mixAudioClipsToBuffer(decodedClips, totalDurationSec, fps);
    const wavBuffer = encodeWav(mixedPcm);
    const wavPath = join(tempDir, 'mixed.wav');
    await writeFile(wavPath, wavBuffer);

    await runFfmpeg(
      ffmpegPath,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        videoOnlyPath,
        '-i',
        wavPath,
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        '-y',
        outputPath,
      ],
      { signal },
    );
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
