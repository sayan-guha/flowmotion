import type { ComponentType, CSSProperties, ReactNode } from 'react';
import { Sequence } from './components.js';
import {
  SequenceScopeProvider,
  VideoConfigScopeProvider,
  useCurrentFrame,
  useVideoConfig,
} from './context.js';
import { Easing } from './easing.js';
import { interpolate } from './interpolate.js';

export type ClipTransitionType =
  | 'cut'
  | 'fade'
  | 'dissolve'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'wipe'
  | 'scale';

export type ClipFitMode = 'contain' | 'cover';

export interface TimelineTransition {
  type: ClipTransitionType;
  durationInFrames: number;
}

export interface TimelineClip {
  id: string;
  kind: 'composition' | 'freeze';
  compositionId: string;
  label?: string;
  sourceWidth: number;
  sourceHeight: number;
  sourceFps: number;
  sourceDurationInFrames: number;
  trimStart: number;
  trimEnd: number;
  freezeDurationInFrames?: number;
  speed: number;
  fitMode: ClipFitMode;
  backgroundColor?: string;
  muted?: boolean;
  volume?: number;
  transitionIn?: TimelineTransition;
  props?: Record<string, unknown>;
}

export interface TimelineConfig {
  version: 1;
  masterWidth: number;
  masterHeight: number;
  masterFps: number;
  clips: TimelineClip[];
}

export interface ScheduledTimelineClip {
  clip: TimelineClip;
  index: number;
  masterStartFrame: number;
  masterEndFrame: number;
  outputDurationInFrames: number;
  overlapInFrames: number;
  overlapOutFrames: number;
}

export interface TimelineScheduleResult {
  items: ScheduledTimelineClip[];
  totalDurationInFrames: number;
}

let fallbackIdCounter = 1;

function nextClipId(prefix = 'clip'): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  if (typeof g.crypto?.randomUUID === 'function') {
    return `${prefix}-${g.crypto.randomUUID().slice(0, 8)}`;
  }
  fallbackIdCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${fallbackIdCounter}`;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function normalizeClipBounds(clip: TimelineClip): TimelineClip {
  const maxFrames = Math.max(1, Math.round(clip.sourceDurationInFrames));
  const trimStart = clamp(Math.round(clip.trimStart), 0, maxFrames - 1);
  const trimEnd = clamp(Math.round(clip.trimEnd), trimStart + 1, maxFrames);
  const speed = clamp(Number(clip.speed) || 1, 0.25, 4);
  const freezeDurationInFrames =
    clip.kind === 'freeze'
      ? Math.max(1, Math.round(clip.freezeDurationInFrames ?? 30))
      : undefined;
  const volume = clip.volume !== undefined ? clamp(Number(clip.volume), 0, 1) : 1;

  return {
    ...clip,
    sourceWidth: Math.max(16, Math.round(clip.sourceWidth)),
    sourceHeight: Math.max(16, Math.round(clip.sourceHeight)),
    sourceFps: clamp(Number(clip.sourceFps) || 30, 1, 120),
    sourceDurationInFrames: maxFrames,
    trimStart,
    trimEnd,
    ...(freezeDurationInFrames !== undefined ? { freezeDurationInFrames } : {}),
    speed,
    volume,
    transitionIn: clip.transitionIn
      ? {
          type: clip.transitionIn.type,
          durationInFrames:
            clip.transitionIn.type === 'cut'
              ? 0
              : Math.max(1, Math.round(clip.transitionIn.durationInFrames)),
        }
      : { type: 'cut', durationInFrames: 0 },
  };
}

/**
 * Computes the duration in master frames occupied by a single `TimelineClip` after
 * applying trim bounds, freeze hold length, speed factor, and FPS ratio.
 */
export function computeClipOutputDuration(clip: TimelineClip, masterFps: number): number {
  const norm = normalizeClipBounds(clip);
  if (norm.kind === 'freeze') {
    return Math.max(1, Math.round(norm.freezeDurationInFrames ?? 30));
  }
  const sourceSpan = Math.max(1, norm.trimEnd - norm.trimStart);
  const safeMasterFps = Math.max(1, masterFps);
  const fpsRatio = safeMasterFps / Math.max(1, norm.sourceFps);
  return Math.max(1, Math.round((sourceSpan * fpsRatio) / Math.max(0.25, norm.speed)));
}

/**
 * Resolves exact master timeline placement (`masterStartFrame`, `masterEndFrame`,
 * overlapping transitions, and total composition duration) for an ordered list of clips.
 */
export function computeTimelineSchedule(
  clips: readonly TimelineClip[],
  masterFps: number,
): TimelineScheduleResult {
  if (clips.length === 0) {
    return { items: [], totalDurationInFrames: 1 };
  }

  const items: ScheduledTimelineClip[] = [];
  for (let i = 0; i < clips.length; i++) {
    const clip = normalizeClipBounds(clips[i]!);
    const dur = computeClipOutputDuration(clip, masterFps);

    if (i === 0) {
      items.push({
        clip,
        index: 0,
        masterStartFrame: 0,
        masterEndFrame: dur,
        outputDurationInFrames: dur,
        overlapInFrames: 0,
        overlapOutFrames: 0,
      });
      continue;
    }

    const prev = items[i - 1]!;
    const tr = clip.transitionIn;
    const requestedOverlap =
      tr && tr.type !== 'cut' && tr.durationInFrames > 0 ? Math.round(tr.durationInFrames) : 0;
    const maxSafeOverlap = Math.max(
      0,
      Math.min(
        Math.floor(prev.outputDurationInFrames / 2),
        Math.floor(dur / 2),
        prev.outputDurationInFrames - 1,
      ),
    );
    const overlap = Math.min(requestedOverlap, maxSafeOverlap);
    const start = Math.max(0, prev.masterEndFrame - overlap);
    prev.overlapOutFrames = overlap;

    items.push({
      clip,
      index: i,
      masterStartFrame: start,
      masterEndFrame: start + dur,
      outputDurationInFrames: dur,
      overlapInFrames: overlap,
      overlapOutFrames: 0,
    });
  }

  const maxEnd = items.reduce((acc, item) => Math.max(acc, item.masterEndFrame), 1);
  return {
    items,
    totalDurationInFrames: Math.max(1, maxEnd),
  };
}

/**
 * Maps a master timeline frame to the exact integer source frame inside `item`.
 */
export function mapMasterFrameToSourceFrame(
  item: ScheduledTimelineClip,
  masterFrame: number,
  masterFps: number,
): number {
  const clip = item.clip;
  if (clip.kind === 'freeze') {
    return clip.trimStart;
  }
  const localMasterFrame = Math.max(0, masterFrame - item.masterStartFrame);
  const fpsRate = clip.sourceFps / Math.max(1, masterFps);
  const rawSource = clip.trimStart + localMasterFrame * clip.speed * fpsRate;
  return clamp(Math.floor(rawSource), clip.trimStart, Math.max(clip.trimStart, clip.trimEnd - 1));
}

export function trimClip(
  clips: readonly TimelineClip[],
  clipId: string,
  patch: { trimStart?: number; trimEnd?: number; freezeDurationInFrames?: number },
): TimelineClip[] {
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    if (clip.kind === 'freeze') {
      const nextHold =
        patch.freezeDurationInFrames !== undefined
          ? Math.max(1, Math.round(patch.freezeDurationInFrames))
          : clip.freezeDurationInFrames;
      const nextFrame =
        patch.trimStart !== undefined
          ? clamp(Math.round(patch.trimStart), 0, clip.sourceDurationInFrames - 1)
          : clip.trimStart;
      return normalizeClipBounds({
        ...clip,
        trimStart: nextFrame,
        trimEnd: nextFrame + 1,
        freezeDurationInFrames: nextHold,
      });
    }
    const maxF = Math.max(1, clip.sourceDurationInFrames);
    let nextStart =
      patch.trimStart !== undefined ? clamp(Math.round(patch.trimStart), 0, maxF - 1) : clip.trimStart;
    let nextEnd =
      patch.trimEnd !== undefined ? clamp(Math.round(patch.trimEnd), 1, maxF) : clip.trimEnd;
    if (nextEnd <= nextStart) {
      if (patch.trimStart !== undefined) {
        nextStart = Math.max(0, nextEnd - 1);
      } else {
        nextEnd = Math.min(maxF, nextStart + 1);
      }
    }
    return normalizeClipBounds({
      ...clip,
      trimStart: nextStart,
      trimEnd: nextEnd,
    });
  });
}

export function splitClipAtMasterFrame(
  clips: readonly TimelineClip[],
  masterFrame: number,
  masterFps: number,
): { clips: TimelineClip[]; splitClipId?: string } {
  const { items } = computeTimelineSchedule(clips, masterFps);
  const target = items.find(
    (item) => masterFrame > item.masterStartFrame && masterFrame < item.masterEndFrame,
  );
  if (!target) {
    return { clips: [...clips] };
  }

  const clip = target.clip;
  if (clip.kind === 'freeze') {
    const totalHold = Math.max(1, Math.round(clip.freezeDurationInFrames ?? 30));
    const leftHold = clamp(masterFrame - target.masterStartFrame, 1, totalHold - 1);
    const rightHold = totalHold - leftHold;
    if (leftHold < 1 || rightHold < 1) {
      return { clips: [...clips] };
    }
    const left = normalizeClipBounds({ ...clip, freezeDurationInFrames: leftHold });
    const rightId = nextClipId('freeze');
    const right = normalizeClipBounds({
      ...clip,
      id: rightId,
      freezeDurationInFrames: rightHold,
      transitionIn: { type: 'cut', durationInFrames: 0 },
    });
    const next = [...clips];
    next.splice(target.index, 1, left, right);
    return { clips: next, splitClipId: rightId };
  }

  const sourceSpan = clip.trimEnd - clip.trimStart;
  if (sourceSpan < 2) {
    return { clips: [...clips] };
  }

  const splitSource = clamp(
    mapMasterFrameToSourceFrame(target, masterFrame, masterFps),
    clip.trimStart + 1,
    clip.trimEnd - 1,
  );

  const left = normalizeClipBounds({
    ...clip,
    trimEnd: splitSource,
  });
  const rightId = nextClipId('clip');
  const right = normalizeClipBounds({
    ...clip,
    id: rightId,
    trimStart: splitSource,
    transitionIn: { type: 'cut', durationInFrames: 0 },
  });

  const next = [...clips];
  next.splice(target.index, 1, left, right);
  return { clips: next, splitClipId: rightId };
}

/**
 * Ripple-deletes `[inFrame, outFrame)` across one or multiple clips on the timeline.
 * Refuses to delete every clip if the range spans the entire timeline.
 */
export function cutRangeFromTimeline(
  clips: readonly TimelineClip[],
  inFrame: number,
  outFrame: number,
  masterFps: number,
): TimelineClip[] {
  const cutStart = Math.max(0, Math.round(Math.min(inFrame, outFrame)));
  const cutEnd = Math.max(0, Math.round(Math.max(inFrame, outFrame)));
  if (cutEnd <= cutStart || clips.length === 0) {
    return [...clips];
  }

  const { items } = computeTimelineSchedule(clips, masterFps);
  const next: TimelineClip[] = [];

  for (const item of items) {
    const { clip, masterStartFrame, masterEndFrame } = item;

    // 1. Disjoint
    if (cutEnd <= masterStartFrame || cutStart >= masterEndFrame) {
      next.push(clip);
      continue;
    }

    // 2. Completely covered by cut range -> drop
    if (cutStart <= masterStartFrame && cutEnd >= masterEndFrame) {
      continue;
    }

    if (clip.kind === 'freeze') {
      const removed = Math.min(masterEndFrame, cutEnd) - Math.max(masterStartFrame, cutStart);
      const remainingHold = Math.max(0, item.outputDurationInFrames - removed);
      if (remainingHold >= 1) {
        next.push(
          normalizeClipBounds({
            ...clip,
            freezeDurationInFrames: remainingHold,
          }),
        );
      }
      continue;
    }

    // 3. Strictly inside single clip -> preserve left + right fragments
    if (cutStart > masterStartFrame && cutEnd < masterEndFrame) {
      const srcA = clamp(
        mapMasterFrameToSourceFrame(item, cutStart, masterFps),
        clip.trimStart,
        clip.trimEnd,
      );
      const srcB = clamp(
        mapMasterFrameToSourceFrame(item, cutEnd, masterFps),
        srcA,
        clip.trimEnd,
      );
      if (srcA > clip.trimStart) {
        next.push(normalizeClipBounds({ ...clip, trimEnd: srcA }));
      }
      if (clip.trimEnd > srcB) {
        next.push(
          normalizeClipBounds({
            ...clip,
            id: srcA > clip.trimStart ? nextClipId('clip') : clip.id,
            trimStart: srcB,
            transitionIn:
              srcA > clip.trimStart ? { type: 'cut', durationInFrames: 0 } : clip.transitionIn,
          }),
        );
      }
      continue;
    }

    // 4. Cut overlaps start of clip
    if (cutStart <= masterStartFrame && cutEnd < masterEndFrame) {
      const srcB = clamp(
        mapMasterFrameToSourceFrame(item, cutEnd, masterFps),
        clip.trimStart,
        clip.trimEnd,
      );
      if (clip.trimEnd > srcB) {
        next.push(
          normalizeClipBounds({
            ...clip,
            trimStart: srcB,
            transitionIn: { type: 'cut', durationInFrames: 0 },
          }),
        );
      }
      continue;
    }

    // 5. Cut overlaps end of clip
    if (cutStart > masterStartFrame && cutEnd >= masterEndFrame) {
      const srcA = clamp(
        mapMasterFrameToSourceFrame(item, cutStart, masterFps),
        clip.trimStart,
        clip.trimEnd,
      );
      if (srcA > clip.trimStart) {
        next.push(normalizeClipBounds({ ...clip, trimEnd: srcA }));
      }
    }
  }

  return next.length > 0 ? next : [...clips];
}

/**
 * Inserts a paused freeze-frame hold clip at `masterFrame`.
 * If `masterFrame` lands strictly inside a composition clip, splits that clip cleanly around the hold.
 */
export function insertFreezeFrameAtPlayhead(
  clips: readonly TimelineClip[],
  masterFrame: number,
  holdFrames: number,
  masterFps: number,
): { clips: TimelineClip[]; freezeClipId?: string } {
  const safeHold = Math.max(1, Math.round(holdFrames));
  const { items } = computeTimelineSchedule(clips, masterFps);
  const target =
    items.find((item) => masterFrame >= item.masterStartFrame && masterFrame < item.masterEndFrame) ??
    items[items.length - 1];
  if (!target) {
    return { clips: [...clips] };
  }

  const clip = target.clip;
  const holdSourceFrame = mapMasterFrameToSourceFrame(target, masterFrame, masterFps);
  const freezeClipId = nextClipId('freeze');
  const freezeClip = normalizeClipBounds({
    id: freezeClipId,
    kind: 'freeze',
    compositionId: clip.compositionId,
    label: `${clip.label || clip.compositionId} (Hold ${holdSourceFrame}f)`,
    sourceWidth: clip.sourceWidth,
    sourceHeight: clip.sourceHeight,
    sourceFps: clip.sourceFps,
    sourceDurationInFrames: clip.sourceDurationInFrames,
    trimStart: holdSourceFrame,
    trimEnd: holdSourceFrame + 1,
    freezeDurationInFrames: safeHold,
    speed: 1,
    fitMode: clip.fitMode,
    backgroundColor: clip.backgroundColor,
    muted: true,
    volume: 0,
    transitionIn: { type: 'cut', durationInFrames: 0 },
    props: clip.props,
  });

  const next = [...clips];
  if (
    clip.kind === 'composition' &&
    holdSourceFrame > clip.trimStart &&
    holdSourceFrame < clip.trimEnd
  ) {
    const left = normalizeClipBounds({ ...clip, trimEnd: holdSourceFrame });
    const right = normalizeClipBounds({
      ...clip,
      id: nextClipId('clip'),
      trimStart: holdSourceFrame,
      transitionIn: { type: 'cut', durationInFrames: 0 },
    });
    next.splice(target.index, 1, left, freezeClip, right);
    return { clips: next, freezeClipId };
  }

  const insertAt = masterFrame <= target.masterStartFrame ? target.index : target.index + 1;
  next.splice(insertAt, 0, freezeClip);
  return { clips: next, freezeClipId };
}

export function setClipSpeed(
  clips: readonly TimelineClip[],
  clipId: string,
  speed: number,
): TimelineClip[] {
  return clips.map((c) =>
    c.id === clipId && c.kind === 'composition'
      ? normalizeClipBounds({ ...c, speed })
      : c,
  );
}

export function setClipTransition(
  clips: readonly TimelineClip[],
  clipId: string,
  transition: TimelineTransition,
): TimelineClip[] {
  return clips.map((c) =>
    c.id === clipId ? normalizeClipBounds({ ...c, transitionIn: transition }) : c,
  );
}

export function setClipFitMode(
  clips: readonly TimelineClip[],
  clipId: string,
  fitMode: ClipFitMode,
): TimelineClip[] {
  return clips.map((c) => (c.id === clipId ? { ...c, fitMode } : c));
}

export function setClipAudio(
  clips: readonly TimelineClip[],
  clipId: string,
  patch: { muted?: boolean; volume?: number },
): TimelineClip[] {
  return clips.map((c) =>
    c.id === clipId ? normalizeClipBounds({ ...c, ...patch }) : c,
  );
}

export function reorderClip(
  clips: readonly TimelineClip[],
  clipId: string,
  delta: -1 | 1,
): TimelineClip[] {
  const idx = clips.findIndex((c) => c.id === clipId);
  const targetIdx = idx + delta;
  if (idx === -1 || targetIdx < 0 || targetIdx >= clips.length) {
    return [...clips];
  }
  const next = [...clips];
  const [moved] = next.splice(idx, 1);
  if (moved) {
    next.splice(targetIdx, 0, moved);
  }
  return next;
}

export function duplicateClip(
  clips: readonly TimelineClip[],
  clipId: string,
): { clips: TimelineClip[]; duplicatedId?: string } {
  const idx = clips.findIndex((c) => c.id === clipId);
  if (idx === -1) return { clips: [...clips] };
  const original = clips[idx]!;
  const duplicatedId = nextClipId(original.kind === 'freeze' ? 'freeze' : 'clip');
  const copy = normalizeClipBounds({
    ...original,
    id: duplicatedId,
    transitionIn: { type: 'cut', durationInFrames: 0 },
  });
  const next = [...clips];
  next.splice(idx + 1, 0, copy);
  return { clips: next, duplicatedId };
}

export function removeClip(clips: readonly TimelineClip[], clipId: string): TimelineClip[] {
  if (clips.length <= 1) return [...clips];
  const filtered = clips.filter((c) => c.id !== clipId);
  return filtered.length > 0 ? filtered : [...clips];
}

export function appendCompositionClip(
  clips: readonly TimelineClip[],
  source: {
    compositionId: string;
    width: number;
    height: number;
    fps: number;
    durationInFrames: number;
    defaultProps?: Record<string, unknown>;
    fitMode?: ClipFitMode;
    transitionIn?: TimelineTransition;
  },
): { clips: TimelineClip[]; addedClipId: string } {
  const addedClipId = nextClipId('clip');
  const created = normalizeClipBounds({
    id: addedClipId,
    kind: 'composition',
    compositionId: source.compositionId,
    sourceWidth: source.width,
    sourceHeight: source.height,
    sourceFps: source.fps,
    sourceDurationInFrames: Math.max(1, source.durationInFrames),
    trimStart: 0,
    trimEnd: Math.max(1, source.durationInFrames),
    speed: 1,
    fitMode: source.fitMode ?? 'contain',
    muted: false,
    volume: 1,
    transitionIn: source.transitionIn ?? { type: 'cut', durationInFrames: 0 },
    props: source.defaultProps,
  });
  return {
    clips: [...clips, created],
    addedClipId,
  };
}

export interface FreezeProps {
  /** Exact 0-based frame number to hold for descendants, silencing audio. */
  frame: number;
  children: ReactNode;
}

/**
 * Locks `useCurrentFrame()` and nested `<Sequence>` evaluations to a single fixed frame
 * and mutes child `<Audio>` playback so frame-holds render cleanly.
 */
export function Freeze({ frame, children }: FreezeProps) {
  const clamped = Math.max(0, Math.round(frame));
  return (
    <SequenceScopeProvider
      value={{
        absoluteFrom: 0,
        relativeFrom: 0,
        durationInFrames: Number.POSITIVE_INFINITY,
        frameOverride: clamped,
        clipMuted: true,
        clipVolume: 0,
      }}
    >
      {children}
    </SequenceScopeProvider>
  );
}

export interface ClipProps {
  component: ComponentType<any>;
  compositionId?: string;
  props?: Record<string, unknown>;
  kind?: 'composition' | 'freeze';
  sourceWidth: number;
  sourceHeight: number;
  sourceFps: number;
  sourceDurationInFrames: number;
  trimStart?: number;
  trimEnd?: number;
  speed?: number;
  fitMode?: ClipFitMode;
  backgroundColor?: string;
  muted?: boolean;
  volume?: number;
  transitionIn?: TimelineTransition;
  overlapInFrames?: number;
  overlapOutFrames?: number;
  outputDurationInFrames?: number;
}

function computeClipTransitionEffect(
  localMasterFrame: number,
  outputDuration: number,
  transitionIn: TimelineTransition | undefined,
  overlapIn: number,
  overlapOut: number,
): {
  opacity: number;
  transform?: string;
  clipPath?: string;
  audioFade: number;
} {
  let opacity = 1;
  let audioFade = 1;
  let transform: string | undefined;
  let clipPath: string | undefined;

  if (transitionIn && transitionIn.type !== 'cut' && overlapIn > 0 && localMasterFrame < overlapIn) {
    const t = interpolate(localMasterFrame, [0, Math.max(1, overlapIn)], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    });
    audioFade *= t;

    switch (transitionIn.type) {
      case 'fade':
      case 'dissolve':
        opacity *= t;
        break;
      case 'slide-left':
        transform = `translateX(${((1 - t) * 100).toFixed(2)}%)`;
        break;
      case 'slide-right':
        transform = `translateX(${(-(1 - t) * 100).toFixed(2)}%)`;
        break;
      case 'slide-up':
        transform = `translateY(${((1 - t) * 100).toFixed(2)}%)`;
        break;
      case 'wipe': {
        const rightInset = Math.max(0, Math.min(100, (1 - t) * 100));
        clipPath = `inset(0 ${rightInset.toFixed(2)}% 0 0)`;
        break;
      }
      case 'scale':
        opacity *= t;
        transform = `scale(${(0.86 + 0.14 * t).toFixed(4)})`;
        break;
      default:
        break;
    }
  }

  if (overlapOut > 0 && localMasterFrame >= Math.max(0, outputDuration - overlapOut)) {
    const exitStart = Math.max(0, outputDuration - overlapOut);
    const outT = interpolate(localMasterFrame, [exitStart, outputDuration], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.in(Easing.cubic),
    });
    opacity *= outT;
    audioFade *= outT;
  }

  return { opacity, transform, clipPath, audioFade };
}

/**
 * Renders a child Flowmotion composition inside a trimmed, speed-remapped, frozen, or
 * aspect-adapted timeline clip while preserving its native `useVideoConfig()`.
 */
export function Clip({
  component: Comp,
  compositionId = 'clip',
  props = {},
  kind = 'composition',
  sourceWidth,
  sourceHeight,
  sourceFps,
  sourceDurationInFrames,
  trimStart = 0,
  trimEnd = sourceDurationInFrames,
  speed = 1,
  fitMode = 'contain',
  backgroundColor = '#000000',
  muted = false,
  volume = 1,
  transitionIn,
  overlapInFrames = 0,
  overlapOutFrames = 0,
  outputDurationInFrames,
}: ClipProps) {
  const localMasterFrame = useCurrentFrame();
  const masterConfig = useVideoConfig();

  const safeMasterFps = Math.max(1, masterConfig.fps);
  const safeSourceFps = Math.max(1, sourceFps);
  const safeSourceW = Math.max(16, sourceWidth);
  const safeSourceH = Math.max(16, sourceHeight);
  const safeTrimStart = clamp(Math.round(trimStart), 0, Math.max(0, sourceDurationInFrames - 1));
  const safeTrimEnd = clamp(Math.round(trimEnd), safeTrimStart + 1, Math.max(1, sourceDurationInFrames));
  const safeSpeed = clamp(speed, 0.25, 4);

  const remappedSourceFrame =
    kind === 'freeze'
      ? safeTrimStart
      : clamp(
          Math.floor(
            safeTrimStart + Math.max(0, localMasterFrame) * safeSpeed * (safeSourceFps / safeMasterFps),
          ),
          safeTrimStart,
          Math.max(safeTrimStart, safeTrimEnd - 1),
        );

  const resolvedDuration =
    outputDurationInFrames ??
    Math.max(
      1,
      Math.round(((safeTrimEnd - safeTrimStart) * (safeMasterFps / safeSourceFps)) / safeSpeed),
    );

  const fx = computeClipTransitionEffect(
    localMasterFrame,
    resolvedDuration,
    transitionIn,
    overlapInFrames,
    overlapOutFrames,
  );

  const scaleX = masterConfig.width / safeSourceW;
  const scaleY = masterConfig.height / safeSourceH;
  const fitScale = fitMode === 'cover' ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);

  const wrapperStyle: CSSProperties = {
    position: 'absolute',
    inset: 0,
    overflow: 'hidden',
    backgroundColor,
    opacity: fx.opacity,
    ...(fx.transform ? { transform: fx.transform } : {}),
    ...(fx.clipPath ? { clipPath: fx.clipPath } : {}),
  };

  const innerStageStyle: CSSProperties = {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: safeSourceW,
    height: safeSourceH,
    transform: `translate(-50%, -50%) scale(${fitScale.toFixed(6)})`,
    transformOrigin: 'center center',
    overflow: 'hidden',
  };

  const childVideoConfig = {
    id: compositionId,
    width: safeSourceW,
    height: safeSourceH,
    fps: safeSourceFps,
    durationInFrames: Math.max(1, sourceDurationInFrames),
    defaultProps: props,
  };

  return (
    <div style={wrapperStyle}>
      <div style={innerStageStyle}>
        <VideoConfigScopeProvider value={childVideoConfig}>
          <SequenceScopeProvider
            value={{
              absoluteFrom: 0,
              relativeFrom: 0,
              durationInFrames: safeTrimEnd,
              frameOverride: remappedSourceFrame,
              speedMultiplier: kind === 'freeze' ? 1 : safeSpeed,
              clipMuted: kind === 'freeze' ? true : muted,
              clipVolume: kind === 'freeze' ? 0 : clamp(volume, 0, 1) * fx.audioFade,
            }}
          >
            <Comp {...props} />
          </SequenceScopeProvider>
        </VideoConfigScopeProvider>
      </div>
    </div>
  );
}

export interface StitchedTimelineProps {
  config: TimelineConfig;
  components: Record<string, ComponentType<any>>;
}

/**
 * Declarative multi-clip timeline player that stitches multiple compositions,
 * frame-level trims, cuts, freeze-frames, speed overrides, and transitions.
 */
export function StitchedTimeline({ config, components }: StitchedTimelineProps) {
  const { items } = computeTimelineSchedule(config.clips, config.masterFps);

  return (
    <div style={{ position: 'absolute', inset: 0, backgroundColor: '#000000', overflow: 'hidden' }}>
      {items.map((item) => {
        const Comp = components[item.clip.compositionId];
        if (!Comp) {
          return (
            <Sequence
              key={item.clip.id}
              from={item.masterStartFrame}
              durationInFrames={item.outputDurationInFrames}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#121210',
                  color: '#fca5a5',
                  fontSize: 28,
                  fontFamily: 'system-ui, sans-serif',
                }}
              >
                Missing composition: {item.clip.compositionId}
              </div>
            </Sequence>
          );
        }

        return (
          <Sequence
            key={item.clip.id}
            from={item.masterStartFrame}
            durationInFrames={item.outputDurationInFrames}
            name={item.clip.label ?? item.clip.compositionId}
          >
            <Clip
              component={Comp}
              compositionId={item.clip.compositionId}
              props={item.clip.props}
              kind={item.clip.kind}
              sourceWidth={item.clip.sourceWidth}
              sourceHeight={item.clip.sourceHeight}
              sourceFps={item.clip.sourceFps}
              sourceDurationInFrames={item.clip.sourceDurationInFrames}
              trimStart={item.clip.trimStart}
              trimEnd={item.clip.trimEnd}
              speed={item.clip.speed}
              fitMode={item.clip.fitMode}
              backgroundColor={item.clip.backgroundColor}
              muted={item.clip.muted}
              volume={item.clip.volume}
              transitionIn={item.clip.transitionIn}
              overlapInFrames={item.overlapInFrames}
              overlapOutFrames={item.overlapOutFrames}
              outputDurationInFrames={item.outputDurationInFrames}
            />
          </Sequence>
        );
      })}
    </div>
  );
}
