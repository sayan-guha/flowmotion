import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AUDIO_CHANNELS,
  AUDIO_SAMPLE_RATE,
  consolidateAudioSamples,
  decodeAudioToPcm,
  encodeWav,
  mixAudioClipsToBuffer,
  resolveAudioSourceFile,
  resolveFfmpegPath,
} from '../../src/renderer/index.js';
import type { AudioTrackFrameSample } from '../../src/core/index.js';

describe('audio-mixer', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });
  it('consolidates per-frame audio samples into contiguous descriptors', () => {
    const samples: AudioTrackFrameSample[] = [
      {
        trackId: 't1',
        src: '/a.wav',
        globalFrame: 2,
        localFrame: 2,
        sequenceFrom: 0,
        startFrom: 0,
        loop: false,
        playbackRate: 1,
        volume: 1,
        muted: false,
      },
      {
        trackId: 't1',
        src: '/a.wav',
        globalFrame: 0,
        localFrame: 0,
        sequenceFrom: 0,
        startFrom: 0,
        loop: false,
        playbackRate: 1,
        volume: 0.2,
        muted: false,
      },
      {
        trackId: 't1',
        src: '/a.wav',
        globalFrame: 1,
        localFrame: 1,
        sequenceFrom: 0,
        startFrom: 0,
        loop: false,
        playbackRate: 1,
        volume: 0.6,
        muted: false,
      },
    ];

    const descriptors = consolidateAudioSamples(samples, 30);
    expect(descriptors).toHaveLength(1);
    expect(descriptors[0]?.timelineStartFrame).toBe(0);
    expect(descriptors[0]?.timelineEndFrame).toBe(3);
    expect(descriptors[0]?.volumes).toEqual([0.2, 0.6, 1]);
  });

  it('mixes PCM clips with linearly interpolated volume envelopes and writes valid WAV', () => {
    const fps = 30;
    const totalFrames = 3;
    const durationSec = totalFrames / fps;
    const clipSampleCount = Math.ceil(durationSec * AUDIO_SAMPLE_RATE);
    const pcm = new Float32Array(clipSampleCount * AUDIO_CHANNELS);
    pcm.fill(0.5);

    const mixed = mixAudioClipsToBuffer(
      [
        {
          descriptor: {
            trackId: 't1',
            src: '/tone.wav',
            timelineStartFrame: 0,
            timelineEndFrame: 3,
            startFrom: 0,
            loop: false,
            playbackRate: 1,
            volumes: [0, 0.5, 1],
            muted: false,
          },
          pcm,
        },
      ],
      durationSec,
      fps,
    );

    // First sample at frame 0 has gain 0
    expect(mixed[0]).toBeCloseTo(0, 4);
    // Midpoint sample around frame 1 has gain ~0.5 => 0.5 * 0.5 = 0.25
    const frame1Sample = Math.round((1 / fps) * AUDIO_SAMPLE_RATE) * AUDIO_CHANNELS;
    expect(mixed[frame1Sample]).toBeCloseTo(0.25, 2);

    const wav = encodeWav(mixed);
    expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(wav.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(wav.length).toBe(44 + mixed.length * 2);
  });

  it('resolves data:audio/wav;base64 URIs directly to disk without fetching and decodes via FFmpeg', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-data-audio-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    const pcm = new Float32Array(Math.ceil(0.25 * AUDIO_SAMPLE_RATE) * AUDIO_CHANNELS);
    for (let i = 0; i < pcm.length; i += 2) {
      const sample = Math.sin(i * 0.05) * 0.3;
      pcm[i] = sample;
      pcm[i + 1] = sample;
    }
    const wavBytes = encodeWav(pcm);
    const dataUri = `data:audio/wav;base64,${wavBytes.toString('base64')}`;

    const resolvedPath = await resolveAudioSourceFile(
      dataUri,
      'http://127.0.0.1:9',
      undefined,
      workDir,
      0,
    );
    expect(resolvedPath.endsWith('.wav')).toBe(true);
    expect(existsSync(resolvedPath)).toBe(true);
    const diskBytes = await readFile(resolvedPath);
    expect(diskBytes).toEqual(wavBytes);

    const decoded = await decodeAudioToPcm({
      ffmpegPath: resolveFfmpegPath(),
      inputPath: resolvedPath,
      startFromSec: 0,
      durationSec: 0.2,
      loop: false,
      playbackRate: 1,
    });
    expect(decoded.length).toBeGreaterThan(0);

    await expect(
      resolveAudioSourceFile(
        'blob:http://127.0.0.1:3300/abc-123',
        'http://127.0.0.1:3300',
        undefined,
        workDir,
        1,
      ),
    ).rejects.toThrow(/Cannot export blob: audio URL/);
  });
});
