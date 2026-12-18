import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ComponentType, CSSProperties, KeyboardEvent, ReactNode, RefObject } from 'react';
import { FlowmotionProvider } from '../core/index.js';
import type { TimelineState, VideoConfig } from '../core/index.js';

export interface PlayerRef {
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seekTo: (frame: number) => void;
  getCurrentFrame: () => number;
  isPlaying: () => boolean;
  mute: () => void;
  unmute: () => void;
  setVolume: (volume: number) => void;
}

export interface PlayerProps<TProps extends Record<string, unknown> = Record<string, unknown>> {
  component: ComponentType<TProps>;
  compositionWidth: number;
  compositionHeight: number;
  fps: number;
  durationInFrames: number;
  inputProps?: TProps;
  compositionId?: string;
  controls?: boolean;
  loop?: boolean;
  autoPlay?: boolean;
  initialFrame?: number;
  playbackRate?: number;
  showCheckerboard?: boolean;
  showSafeArea?: boolean;
  zoom?: 'fit' | number;
  onFrameUpdate?: (frame: number) => void;
  onPlayStateChange?: (playing: boolean) => void;
  markIn?: number | null;
  markOut?: number | null;
  onMarkIn?: (frame: number) => void;
  onMarkOut?: (frame: number) => void;
  onClearMarkers?: () => void;
  onSplitAtFrame?: (frame: number) => void;
  stageRef?: RefObject<HTMLDivElement | null>;
  stageOverlay?: ReactNode;
  style?: CSSProperties;
  className?: string;
}

function clampFrame(frame: number, durationInFrames: number): number {
  const max = Math.max(0, durationInFrames - 1);
  return Math.min(max, Math.max(0, Math.round(frame)));
}

function formatTimecode(frame: number, fps: number): string {
  const totalSeconds = Math.max(0, frame / Math.max(1, fps));
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  const remFrames = frame % Math.max(1, Math.round(fps));
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(remFrames).padStart(2, '0')}`;
}

const CHECKERBOARD_BG =
  'linear-gradient(45deg, #1b1a17 25%, transparent 25%), ' +
  'linear-gradient(-45deg, #1b1a17 25%, transparent 25%), ' +
  'linear-gradient(45deg, transparent 75%, #1b1a17 75%), ' +
  'linear-gradient(-45deg, transparent 75%, #1b1a17 75%)';

/**
 * Interactive embeddable React video player with frame-accurate rAF timing,
 * responsive scaling, keyboard shortcuts, and optional transport controls.
 */
export const Player = forwardRef<PlayerRef, PlayerProps<any>>(function Player(
  {
    component: Component,
    compositionWidth,
    compositionHeight,
    fps,
    durationInFrames,
    inputProps = {},
    compositionId = 'player-composition',
    controls = true,
    loop = true,
    autoPlay = false,
    initialFrame = 0,
    playbackRate: initialPlaybackRate = 1,
    showCheckerboard = false,
    showSafeArea = false,
    zoom = 'fit',
    onFrameUpdate,
    onPlayStateChange,
    markIn = null,
    markOut = null,
    onMarkIn,
    onMarkOut,
    onClearMarkers,
    onSplitAtFrame,
    stageRef,
    stageOverlay,
    style,
    className,
  },
  ref,
) {
  const [frame, setFrame] = useState<number>(() => clampFrame(initialFrame, durationInFrames));
  const [playing, setPlaying] = useState<boolean>(autoPlay);
  const [looping, setLooping] = useState<boolean>(loop);
  const [playbackRate, setPlaybackRate] = useState<number>(initialPlaybackRate);
  const [muted, setMuted] = useState<boolean>(false);
  const [volume, setVolumeState] = useState<number>(1);
  const [jumpDraft, setJumpDraft] = useState<string>(() =>
    String(clampFrame(initialFrame, durationInFrames)),
  );
  const [editingJump, setEditingJump] = useState<boolean>(false);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 640,
    height: 360,
  });

  const frameRef = useRef(frame);
  frameRef.current = frame;

  const playingRef = useRef(playing);
  playingRef.current = playing;

  useEffect(() => {
    setLooping(loop);
  }, [loop]);

  useEffect(() => {
    setPlaybackRate(initialPlaybackRate);
  }, [initialPlaybackRate]);

  useEffect(() => {
    setFrame((prev) => clampFrame(prev, durationInFrames));
  }, [durationInFrames]);

  useEffect(() => {
    onFrameUpdate?.(frame);
    if (!editingJump) {
      setJumpDraft(String(frame));
    }
  }, [frame, onFrameUpdate, editingJump]);

  useEffect(() => {
    onPlayStateChange?.(playing);
  }, [playing, onPlayStateChange]);

  // Observe viewport size for responsive 'fit' scaling
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Frame-accurate rAF loop driven by wall-clock elapsed ms
  useEffect(() => {
    if (!playing || durationInFrames <= 1) {
      return;
    }

    let rafId = 0;
    let lastTimestamp = performance.now();
    let frameAccumulator = frameRef.current;

    const tick = (now: number) => {
      const elapsedSec = Math.max(0, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      frameAccumulator += elapsedSec * fps * playbackRate;
      const maxFrame = durationInFrames - 1;

      if (frameAccumulator >= durationInFrames) {
        if (looping) {
          frameAccumulator = frameAccumulator % durationInFrames;
        } else {
          frameAccumulator = maxFrame;
          setFrame(maxFrame);
          setPlaying(false);
          return;
        }
      }

      const nextFrame = clampFrame(Math.floor(frameAccumulator), durationInFrames);
      if (nextFrame !== frameRef.current) {
        setFrame(nextFrame);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, fps, durationInFrames, playbackRate, looping]);

  const seekTo = useCallback(
    (target: number) => {
      setFrame(clampFrame(target, durationInFrames));
    },
    [durationInFrames],
  );

  const play = useCallback(() => {
    if (frameRef.current >= durationInFrames - 1) {
      setFrame(0);
    }
    setPlaying(true);
  }, [durationInFrames]);

  const pause = useCallback(() => {
    setPlaying(false);
  }, []);

  const toggle = useCallback(() => {
    if (playingRef.current) {
      pause();
    } else {
      play();
    }
  }, [pause, play]);

  useImperativeHandle(
    ref,
    () => ({
      play,
      pause,
      toggle,
      seekTo,
      getCurrentFrame: () => frameRef.current,
      isPlaying: () => playingRef.current,
      mute: () => setMuted(true),
      unmute: () => setMuted(false),
      setVolume: (v: number) => setVolumeState(Math.min(1, Math.max(0, v))),
    }),
    [play, pause, toggle, seekTo],
  );

  const scale = useMemo(() => {
    if (typeof zoom === 'number') {
      return Math.max(0.05, zoom);
    }
    const pad = 36;
    const availW = Math.max(100, containerSize.width - pad);
    const availH = Math.max(100, containerSize.height - pad);
    return Math.min(availW / compositionWidth, availH / compositionHeight);
  }, [zoom, containerSize, compositionWidth, compositionHeight]);

  const videoConfig: VideoConfig = useMemo(
    () => ({
      id: compositionId,
      width: compositionWidth,
      height: compositionHeight,
      fps,
      durationInFrames,
      defaultProps: inputProps,
    }),
    [compositionId, compositionWidth, compositionHeight, fps, durationInFrames, inputProps],
  );

  const timelineState: TimelineState = useMemo(
    () => ({
      frame,
      playing,
      playbackRate,
      isRendering: false,
      muted,
      volume,
    }),
    [frame, playing, playbackRate, muted, volume],
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      toggle();
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault();
      pause();
      seekTo(frame - (e.shiftKey ? 10 : 1));
    } else if (e.code === 'ArrowRight') {
      e.preventDefault();
      pause();
      seekTo(frame + (e.shiftKey ? 10 : 1));
    } else if (e.code === 'Home') {
      e.preventDefault();
      pause();
      seekTo(0);
    } else if (e.code === 'End') {
      e.preventDefault();
      pause();
      seekTo(durationInFrames - 1);
    } else if (e.code === 'KeyI' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      onMarkIn?.(frame);
    } else if (e.code === 'KeyO' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      onMarkOut?.(frame);
    } else if (e.code === 'KeyX' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      onClearMarkers?.();
    } else if (e.code === 'KeyS' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      onSplitAtFrame?.(frame);
    }
  };

  const commitJumpFrame = () => {
    setEditingJump(false);
    const parsed = Number(jumpDraft.trim());
    if (Number.isFinite(parsed)) {
      pause();
      seekTo(parsed);
    } else {
      setJumpDraft(String(frame));
    }
  };

  const maxFrameIdx = Math.max(1, durationInFrames - 1);
  const hasIn = typeof markIn === 'number' && Number.isFinite(markIn);
  const hasOut = typeof markOut === 'number' && Number.isFinite(markOut);
  const clampedIn = hasIn ? clampFrame(markIn!, durationInFrames) : null;
  const clampedOut = hasOut ? clampFrame(markOut!, durationInFrames) : null;
  const rangeLeftPct =
    clampedIn !== null && clampedOut !== null
      ? (Math.min(clampedIn, clampedOut) / maxFrameIdx) * 100
      : null;
  const rangeRightPct =
    clampedIn !== null && clampedOut !== null
      ? (Math.max(clampedIn, clampedOut) / maxFrameIdx) * 100
      : null;

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: '#090908',
        color: '#eeeae2',
        outline: 'none',
        userSelect: 'none',
        fontFamily: '"Segoe UI Variable Text", "Avenir Next", "Helvetica Neue", "Segoe UI", sans-serif',
        ...style,
      }}
    >
      {/* Scaled Viewport */}
      <div
        ref={stageContainerRef}
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: zoom === 'fit' ? 'hidden' : 'auto',
          position: 'relative',
          backgroundColor: '#090908',
        }}
      >
        <div
          style={{
            width: compositionWidth * scale,
            height: compositionHeight * scale,
            position: 'relative',
            flexShrink: 0,
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.82)',
            outline: '1px solid #282722',
            backgroundColor: showCheckerboard ? '#12110f' : '#000000',
            backgroundImage: showCheckerboard ? CHECKERBOARD_BG : undefined,
            backgroundSize: showCheckerboard ? '20px 20px' : undefined,
            backgroundPosition: showCheckerboard ? '0 0, 0 10px, 10px -10px, -10px 0px' : undefined,
          }}
        >
          <div
            ref={stageRef}
            style={{
              width: compositionWidth,
              height: compositionHeight,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <FlowmotionProvider videoConfig={videoConfig} timelineState={timelineState}>
              <Component {...inputProps} />
            </FlowmotionProvider>

            {showSafeArea && (
              <div
                data-fm-studio-overlay="true"
                style={{
                  position: 'absolute',
                  inset: '5%',
                  border: '1px dashed rgba(224, 86, 56, 0.65)',
                  pointerEvents: 'none',
                  zIndex: 9999,
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    inset: '5%',
                    border: '1px dashed rgba(212, 155, 61, 0.5)',
                  }}
                />
              </div>
            )}

            {stageOverlay && (
              <div
                data-fm-studio-overlay="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  zIndex: 10000,
                }}
              >
                {stageOverlay}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Transport Controls */}
      {controls && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 12px',
            backgroundColor: '#121210',
            borderTop: '1px solid #282722',
            fontSize: 11.5,
          }}
        >
          <button
            type="button"
            onClick={toggle}
            title={playing ? 'Pause (Space)' : 'Play (Space)'}
            style={controlButtonStyle}
          >
            {playing ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={() => {
              pause();
              seekTo(frame - 10);
            }}
            title="Step back 10 frames (Shift+Left)"
            style={iconButtonStyle}
          >
            -10f
          </button>

          <button
            type="button"
            onClick={() => {
              pause();
              seekTo(frame - 1);
            }}
            title="Previous frame (Left Arrow)"
            style={iconButtonStyle}
          >
            -1f
          </button>

          <button
            type="button"
            onClick={() => {
              pause();
              seekTo(frame + 1);
            }}
            title="Next frame (Right Arrow)"
            style={iconButtonStyle}
          >
            +1f
          </button>

          <button
            type="button"
            onClick={() => {
              pause();
              seekTo(frame + 10);
            }}
            title="Step forward 10 frames (Shift+Right)"
            style={iconButtonStyle}
          >
            +10f
          </button>

          <div
            style={{
              position: 'relative',
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              height: 18,
            }}
          >
            {rangeLeftPct !== null && rangeRightPct !== null && (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: `${rangeLeftPct}%`,
                  width: `${Math.max(0.5, rangeRightPct - rangeLeftPct)}%`,
                  height: 6,
                  backgroundColor: 'rgba(212, 155, 61, 0.35)',
                  borderLeft: '2px solid #d49b3d',
                  borderRight: '2px solid #d49b3d',
                  borderRadius: 2,
                  pointerEvents: 'none',
                }}
              />
            )}
            <input
              type="range"
              aria-label="Timeline scrubber"
              min={0}
              max={Math.max(0, durationInFrames - 1)}
              value={frame}
              onChange={(e) => {
                pause();
                seekTo(Number(e.target.value));
              }}
              style={{
                width: '100%',
                accentColor: '#e05638',
                cursor: 'pointer',
                height: 4,
                position: 'relative',
                zIndex: 1,
              }}
            />
          </div>

          <input
            type="number"
            aria-label="Jump to frame"
            title="Jump to frame number"
            min={0}
            max={Math.max(0, durationInFrames - 1)}
            value={jumpDraft}
            onFocus={() => setEditingJump(true)}
            onChange={(e) => {
              setEditingJump(true);
              setJumpDraft(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitJumpFrame();
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setEditingJump(false);
                setJumpDraft(String(frame));
                e.currentTarget.blur();
              }
            }}
            onBlur={commitJumpFrame}
            style={{
              ...selectStyle,
              width: 58,
              textAlign: 'right',
            }}
          />

          <span
            style={{
              fontFamily: '"Cascadia Mono", "JetBrains Mono", "SF Mono", Consolas, ui-monospace, monospace',
              fontVariantNumeric: 'tabular-nums',
              color: '#d49b3d',
              backgroundColor: '#171714',
              border: '1px solid #282722',
              borderRadius: 3,
              padding: '3px 7px',
              minWidth: 144,
              textAlign: 'right',
              fontSize: 11,
            }}
          >
            {frame} / {Math.max(0, durationInFrames - 1)} ({formatTimecode(frame, fps)})
          </span>

          <select
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            title="Playback speed"
            style={selectStyle}
          >
            <option value={0.25}>0.25x</option>
            <option value={0.5}>0.5x</option>
            <option value={1}>1x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2x</option>
          </select>

          <button
            type="button"
            onClick={() => setLooping((prev) => !prev)}
            style={{
              ...iconButtonStyle,
              backgroundColor: looping ? 'rgba(224, 86, 56, 0.16)' : '#1e1d19',
              borderColor: looping ? 'rgba(224, 86, 56, 0.48)' : '#38362f',
              color: looping ? '#eeeae2' : '#8a857b',
            }}
            title="Toggle loop"
          >
            Loop
          </button>

          <button
            type="button"
            onClick={() => setMuted((prev) => !prev)}
            style={{
              ...iconButtonStyle,
              backgroundColor: muted ? 'rgba(214, 69, 69, 0.18)' : '#1e1d19',
              borderColor: muted ? 'rgba(214, 69, 69, 0.45)' : '#38362f',
              color: muted ? '#f5b4b4' : '#b5afa4',
            }}
            title={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? 'Muted' : 'Audio'}
          </button>
        </div>
      )}
    </div>
  );
});

const controlButtonStyle: CSSProperties = {
  backgroundColor: '#e05638',
  color: '#ffffff',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  borderRadius: 4,
  padding: '4px 12px',
  fontSize: 11.5,
  fontWeight: 600,
  cursor: 'pointer',
  minWidth: 56,
};

const iconButtonStyle: CSSProperties = {
  backgroundColor: '#1e1d19',
  color: '#b5afa4',
  border: '1px solid #38362f',
  borderRadius: 4,
  padding: '3px 8px',
  fontFamily: '"Cascadia Mono", "JetBrains Mono", ui-monospace, monospace',
  fontSize: 11,
  cursor: 'pointer',
};

const selectStyle: CSSProperties = {
  backgroundColor: '#171714',
  color: '#eeeae2',
  border: '1px solid #38362f',
  borderRadius: 4,
  padding: '3px 6px',
  fontFamily: '"Cascadia Mono", "JetBrains Mono", ui-monospace, monospace',
  fontSize: 11,
  cursor: 'pointer',
};
