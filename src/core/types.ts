import type { ComponentType } from 'react';

export type ExtrapolateType = 'extend' | 'clamp' | 'identity';

export type EasingFunction = (t: number) => number;

export interface InterpolateOptions {
  extrapolateLeft?: ExtrapolateType;
  extrapolateRight?: ExtrapolateType;
  easing?: EasingFunction;
}

export interface SpringConfig {
  damping?: number;
  mass?: number;
  stiffness?: number;
  overshootClamping?: boolean;
}

export interface SpringOptions {
  frame: number;
  fps: number;
  config?: SpringConfig;
  from?: number;
  to?: number;
  durationInFrames?: number;
  durationRestThreshold?: number;
  delay?: number;
  reverse?: boolean;
}

export interface MeasureSpringOptions {
  fps: number;
  config?: SpringConfig;
  threshold?: number;
}

export interface VideoConfig {
  id: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  defaultProps: Record<string, unknown>;
}

export interface CalculateMetadataContext<TProps extends Record<string, unknown> = Record<string, unknown>> {
  props: TProps;
  defaultProps: TProps;
  abortSignal: AbortSignal;
  compositionId: string;
}

export interface CalculateMetadataResult<TProps extends Record<string, unknown> = Record<string, unknown>> {
  durationInFrames?: number;
  width?: number;
  height?: number;
  fps?: number;
  props?: TProps;
}

export type CalculateMetadataFunction<TProps extends Record<string, unknown> = Record<string, unknown>> = (
  context: CalculateMetadataContext<TProps>,
) => CalculateMetadataResult<TProps> | Promise<CalculateMetadataResult<TProps>>;

export interface CompositionDefinition<TProps extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  component: ComponentType<TProps>;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  defaultProps: TProps;
  folderPath: string[];
  calculateMetadata?: CalculateMetadataFunction<TProps>;
}

export interface ResolvedCompositionMetadata<TProps extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  props: TProps;
  defaultProps: TProps;
  folderPath: string[];
}

export interface TimelineState {
  frame: number;
  playing: boolean;
  playbackRate: number;
  isRendering: boolean;
  muted: boolean;
  volume: number;
}

export interface SequenceContextValue {
  absoluteFrom: number;
  relativeFrom: number;
  durationInFrames: number;
  /** Optional explicit frame override injected by <Clip> or <Freeze>. */
  frameOverride?: number;
  /** Playback speed multiplier inherited from an enclosing <Clip>. */
  speedMultiplier?: number;
  /** Forces audio muted when true (e.g. inside <Freeze> or muted <Clip>). */
  clipMuted?: boolean;
  /** Volume multiplier (0..1) inherited from an enclosing <Clip>. */
  clipVolume?: number;
}

export interface AudioTrackFrameSample {
  trackId: string;
  src: string;
  globalFrame: number;
  localFrame: number;
  sequenceFrom: number;
  startFrom: number;
  endAt?: number;
  loop: boolean;
  playbackRate: number;
  /** Native <Audio> playbackRate before applying enclosing <Clip> speed. */
  audioPlaybackRate?: number;
  /** Video FPS of the composition owning this <Audio> element. */
  fps?: number;
  volume: number;
  muted: boolean;
  name?: string;
}

export interface AudioTrackDescriptor {
  trackId: string;
  src: string;
  timelineStartFrame: number;
  timelineEndFrame: number;
  startFrom: number;
  endAt?: number;
  loop: boolean;
  playbackRate: number;
  volumes: number[];
  muted: boolean;
  name?: string;
}
