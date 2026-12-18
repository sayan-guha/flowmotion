import { createContext, useContext } from 'react';
import type { Context, ReactNode } from 'react';
import type {
  AudioTrackFrameSample,
  SequenceContextValue,
  TimelineState,
  VideoConfig,
} from './types.js';

export type AudioSampleCollector = (sample: AudioTrackFrameSample) => void;

const CONTEXT_STORE_KEY = '__FLOWMOTION_CONTEXTS__';

export function getSharedContext<T>(key: string, defaultValue: T): Context<T> {
  const g = globalThis as Record<string, unknown>;
  if (!g[CONTEXT_STORE_KEY]) {
    g[CONTEXT_STORE_KEY] = new Map<string, Context<unknown>>();
  }
  const map = g[CONTEXT_STORE_KEY] as Map<string, Context<unknown>>;
  let ctx = map.get(key);
  if (!ctx) {
    ctx = createContext<T>(defaultValue) as Context<unknown>;
    map.set(key, ctx);
  }
  return ctx as Context<T>;
}

const VideoConfigContext = getSharedContext<VideoConfig | null>('VideoConfigContext', null);
const TimelineContext = getSharedContext<TimelineState | null>('TimelineContext', null);
const SequenceContext = getSharedContext<SequenceContextValue | null>('SequenceContext', null);
const AudioCollectorContext = getSharedContext<AudioSampleCollector | null>(
  'AudioCollectorContext',
  null,
);

export interface FlowmotionProviderProps {
  videoConfig: VideoConfig;
  timelineState: TimelineState;
  onCollectAudioSample?: AudioSampleCollector | null;
  children: ReactNode;
}

/**
 * Provides video metadata, current frame timeline state, and optional audio collection for rendering.
 */
export function FlowmotionProvider({
  videoConfig,
  timelineState,
  onCollectAudioSample = null,
  children,
}: FlowmotionProviderProps) {
  return (
    <VideoConfigContext.Provider value={videoConfig}>
      <TimelineContext.Provider value={timelineState}>
        <SequenceContext.Provider
          value={{
            absoluteFrom: 0,
            relativeFrom: 0,
            durationInFrames: videoConfig.durationInFrames,
          }}
        >
          <AudioCollectorContext.Provider value={onCollectAudioSample}>
            {children}
          </AudioCollectorContext.Provider>
        </SequenceContext.Provider>
      </TimelineContext.Provider>
    </VideoConfigContext.Provider>
  );
}

export function SequenceScopeProvider({
  value,
  children,
}: {
  value: SequenceContextValue;
  children: ReactNode;
}) {
  return <SequenceContext.Provider value={value}>{children}</SequenceContext.Provider>;
}

/**
 * Overrides `useVideoConfig()` for descendant elements (used by `<Clip>` to preserve
 * each child composition's native dimensions and FPS).
 */
export function VideoConfigScopeProvider({
  value,
  children,
}: {
  value: VideoConfig;
  children: ReactNode;
}) {
  return <VideoConfigContext.Provider value={value}>{children}</VideoConfigContext.Provider>;
}

/**
 * Returns the current frame number relative to the nearest parent <Sequence>, <Clip>, <Freeze>,
 * or 0-based global frame.
 */
export function useCurrentFrame(): number {
  const timeline = useContext(TimelineContext);
  if (!timeline) {
    throw new Error('useCurrentFrame must be used inside a Flowmotion <Composition>, <Player>, or render context.');
  }
  const sequence = useContext(SequenceContext);
  if (sequence && typeof sequence.frameOverride === 'number') {
    return sequence.frameOverride;
  }
  const offset = sequence ? sequence.absoluteFrom : 0;
  return timeline.frame - offset;
}

/**
 * Returns the active composition configuration (`width`, `height`, `fps`, `durationInFrames`, `id`, `defaultProps`).
 */
export function useVideoConfig(): VideoConfig {
  const config = useContext(VideoConfigContext);
  if (!config) {
    throw new Error('useVideoConfig must be used inside a Flowmotion <Composition>, <Player>, or render context.');
  }
  return config;
}

/**
 * Returns full timeline playback state including `playing`, `playbackRate`, `isRendering`, `muted`, and `volume`.
 */
export function useTimelineState(): TimelineState {
  const timeline = useContext(TimelineContext);
  if (!timeline) {
    throw new Error('useTimelineState must be used inside a Flowmotion <Composition>, <Player>, or render context.');
  }
  return timeline;
}

/**
 * Returns true when running inside the headless video/still renderer.
 */
export function useIsRendering(): boolean {
  const timeline = useContext(TimelineContext);
  return timeline ? timeline.isRendering : false;
}

export function useSequenceContext(): SequenceContextValue {
  const seq = useContext(SequenceContext);
  if (!seq) {
    return {
      absoluteFrom: 0,
      relativeFrom: 0,
      durationInFrames: Number.POSITIVE_INFINITY,
    };
  }
  return seq;
}

export function useAudioSampleCollector(): AudioSampleCollector | null {
  return useContext(AudioCollectorContext);
}
