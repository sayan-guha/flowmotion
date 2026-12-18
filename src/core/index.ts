export type {
  AudioTrackDescriptor,
  AudioTrackFrameSample,
  CalculateMetadataContext,
  CalculateMetadataFunction,
  CalculateMetadataResult,
  CompositionDefinition,
  EasingFunction,
  ExtrapolateType,
  InterpolateOptions,
  MeasureSpringOptions,
  ResolvedCompositionMetadata,
  SequenceContextValue,
  SpringConfig,
  SpringOptions,
  TimelineState,
  VideoConfig,
} from './types.js';

export { Easing } from './easing.js';
export { interpolate, interpolateColors } from './interpolate.js';
export { spring, measureSpring } from './spring.js';
export { random } from './random.js';
export {
  delayRender,
  continueRender,
  cancelRender,
  getPendingDelays,
  resetDelays,
  waitForAllDelays,
} from './delay-render.js';
export {
  FlowmotionProvider,
  SequenceScopeProvider,
  VideoConfigScopeProvider,
  useCurrentFrame,
  useVideoConfig,
  useTimelineState,
  useIsRendering,
  useSequenceContext,
  useAudioSampleCollector,
} from './context.js';
export type { AudioSampleCollector, FlowmotionProviderProps } from './context.js';
export {
  registerRoot,
  getRegisteredRoot,
  clearRegisteredRoot,
  CompositionCollector,
  Composition,
  Folder,
  resolveCompositionMetadata,
} from './registry.js';
export type { CompositionCollectorProps, CompositionProps, FolderProps } from './registry.js';
export { staticFile, setStaticBasePath } from './static-file.js';
export { AbsoluteFill, Sequence, Series, Img } from './components.js';
export type {
  AbsoluteFillProps,
  ImgProps,
  SequenceProps,
  SeriesProps,
  SeriesSequenceProps,
} from './components.js';
export { Audio } from './audio.js';
export type { AudioProps, VolumeProp } from './audio.js';
export {
  Clip,
  Freeze,
  StitchedTimeline,
  appendCompositionClip,
  computeClipOutputDuration,
  computeTimelineSchedule,
  cutRangeFromTimeline,
  duplicateClip,
  insertFreezeFrameAtPlayhead,
  mapMasterFrameToSourceFrame,
  normalizeClipBounds,
  removeClip,
  reorderClip,
  setClipAudio,
  setClipFitMode,
  setClipSpeed,
  setClipTransition,
  splitClipAtMasterFrame,
  trimClip,
} from './timeline.js';
export type {
  ClipFitMode,
  ClipProps,
  ClipTransitionType,
  FreezeProps,
  ScheduledTimelineClip,
  StitchedTimelineProps,
  TimelineClip,
  TimelineConfig,
  TimelineScheduleResult,
  TimelineTransition,
} from './timeline.js';
