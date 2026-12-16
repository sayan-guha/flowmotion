import { useEffect, useId, useRef } from 'react';
import {
  useAudioSampleCollector,
  useCurrentFrame,
  useSequenceContext,
  useTimelineState,
  useVideoConfig,
} from './context.js';

export type VolumeProp = number | ((localFrame: number) => number);

export interface AudioProps {
  src: string;
  startFrom?: number;
  endAt?: number;
  volume?: VolumeProp;
  loop?: boolean;
  playbackRate?: number;
  muted?: boolean;
  name?: string;
}

function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.min(1, Math.max(0, v));
}

/**
 * Frame-synchronized audio track for both Studio playback and sample-accurate headless FFmpeg mixing.
 */
export function Audio({
  src,
  startFrom = 0,
  endAt,
  volume = 1,
  loop = false,
  playbackRate = 1,
  muted = false,
  name,
}: AudioProps) {
  const trackId = useId();
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeline = useTimelineState();
  const sequence = useSequenceContext();
  const collectAudioSample = useAudioSampleCollector();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const resolvedVolume = clampVolume(typeof volume === 'function' ? volume(localFrame) : volume);
  const effectiveEndAt = endAt;
  const withinBounds =
    localFrame >= 0 && (effectiveEndAt === undefined || localFrame < effectiveEndAt);

  // In headless render mode, report this frame's exact audio parameters to the collector
  if (timeline.isRendering && collectAudioSample && withinBounds && src) {
    collectAudioSample({
      trackId,
      src,
      globalFrame: timeline.frame,
      localFrame,
      sequenceFrom: sequence.absoluteFrom,
      startFrom,
      endAt: effectiveEndAt,
      loop,
      playbackRate: Math.max(0.1, playbackRate),
      volume: resolvedVolume,
      muted: muted || timeline.muted,
      name,
    });
  }

  // In browser Player/Studio mode, synchronize a real HTMLAudioElement
  useEffect(() => {
    if (timeline.isRendering) {
      return;
    }
    const el = audioRef.current;
    if (!el || !src) {
      return;
    }

    const rate = Math.max(0.1, playbackRate * timeline.playbackRate);
    el.playbackRate = rate;
    el.loop = loop;
    el.muted = muted || timeline.muted;
    el.volume = clampVolume(resolvedVolume * timeline.volume);

    if (!withinBounds || !timeline.playing) {
      if (!el.paused) {
        el.pause();
      }
      if (withinBounds) {
        const targetSec = (localFrame / fps) * Math.max(0.1, playbackRate) + startFrom / fps;
        if (Number.isFinite(el.duration) && el.duration > 0) {
          const wrapped = loop ? targetSec % el.duration : Math.min(el.duration, Math.max(0, targetSec));
          if (Math.abs(el.currentTime - wrapped) > 0.08) {
            el.currentTime = wrapped;
          }
        }
      }
      return;
    }

    const targetSec = (localFrame / fps) * Math.max(0.1, playbackRate) + startFrom / fps;
    if (Number.isFinite(el.duration) && el.duration > 0) {
      const wrapped = loop ? targetSec % el.duration : targetSec;
      if (!loop && wrapped >= el.duration) {
        if (!el.paused) el.pause();
        return;
      }
      if (Math.abs(el.currentTime - wrapped) > 0.15) {
        el.currentTime = Math.max(0, wrapped);
      }
    }

    if (el.paused) {
      void el.play().catch(() => {
        // Browser autoplay policy may block audio until user interacts with controls
      });
    }
  }, [
    timeline.isRendering,
    timeline.playing,
    timeline.playbackRate,
    timeline.muted,
    timeline.volume,
    localFrame,
    fps,
    src,
    startFrom,
    playbackRate,
    loop,
    muted,
    resolvedVolume,
    withinBounds,
  ]);

  if (timeline.isRendering) {
    return null;
  }

  return <audio ref={audioRef} src={src} preload="auto" style={{ display: 'none' }} />;
}
