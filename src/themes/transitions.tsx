import type { CSSProperties, ReactNode } from 'react';
import { Easing, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from '../core/index.js';

export type TransitionType = 'fade' | 'slide-up' | 'slide-left' | 'slide-right' | 'scale' | 'wipe';

export interface TransitionProps {
  type?: TransitionType;
  durationInFrames?: number;
  enterDelay?: number;
  exitAt?: number;
  exitDurationInFrames?: number;
  style?: CSSProperties;
  children: ReactNode;
}

/**
 * Deterministic frame-driven entrance and optional exit transition wrapper.
 */
export function Transition({
  type = 'fade',
  durationInFrames = 16,
  enterDelay = 0,
  exitAt,
  exitDurationInFrames = 12,
  style,
  children,
}: TransitionProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enterFrame = Math.max(0, frame - enterDelay);
  const enter =
    type === 'scale' || type === 'slide-up' || type === 'slide-left' || type === 'slide-right'
      ? spring({
          frame: enterFrame,
          fps,
          durationInFrames: Math.max(1, durationInFrames),
          config: { damping: 18, mass: 1, stiffness: 140 },
        })
      : interpolate(enterFrame, [0, Math.max(1, durationInFrames)], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.out(Easing.cubic),
        });

  const exitProgress =
    typeof exitAt === 'number'
      ? interpolate(frame, [exitAt, exitAt + Math.max(1, exitDurationInFrames)], [1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.in(Easing.cubic),
        })
      : 1;

  const progress = Math.max(0, Math.min(1, enter * exitProgress));

  const computedStyle: CSSProperties = {
    width: '100%',
    height: '100%',
    opacity: type === 'wipe' ? exitProgress : progress,
  };

  if (type === 'slide-up') {
    const dy = (1 - enter) * 48 - (1 - exitProgress) * 28;
    computedStyle.transform = `translateY(${dy.toFixed(2)}px)`;
  } else if (type === 'slide-left') {
    const dx = (1 - enter) * 72 - (1 - exitProgress) * 48;
    computedStyle.transform = `translateX(${dx.toFixed(2)}px)`;
  } else if (type === 'slide-right') {
    const dx = -(1 - enter) * 72 + (1 - exitProgress) * 48;
    computedStyle.transform = `translateX(${dx.toFixed(2)}px)`;
  } else if (type === 'scale') {
    const sc = 0.9 + 0.1 * enter - (1 - exitProgress) * 0.04;
    computedStyle.transform = `scale(${sc.toFixed(4)})`;
  } else if (type === 'wipe') {
    const pctRight = Math.max(0, Math.min(100, (1 - enter) * 100));
    computedStyle.clipPath = `inset(0 ${pctRight.toFixed(2)}% 0 0)`;
  }

  return <div style={{ ...computedStyle, ...style }}>{children}</div>;
}

export interface SceneDeckItem {
  id?: string;
  durationInFrames: number;
  content: ReactNode;
  transition?: TransitionType;
}

export interface SceneDeckProps {
  scenes: SceneDeckItem[];
  transition?: TransitionType;
  transitionDurationInFrames?: number;
}

/**
 * Plays a sequence of scenes with smooth overlapping deterministic transitions.
 */
export function SceneDeck({
  scenes,
  transition = 'fade',
  transitionDurationInFrames = 12,
}: SceneDeckProps) {
  const overlap = Math.max(0, transitionDurationInFrames);
  let cursor = 0;

  return (
    <>
      {scenes.map((scene, idx) => {
        const from = cursor;
        const duration = Math.max(1, scene.durationInFrames);
        const step = Math.max(1, duration - (idx < scenes.length - 1 ? overlap : 0));
        cursor += step;

        const exitAt = idx < scenes.length - 1 && overlap > 0 ? duration - overlap : undefined;

        return (
          <Sequence key={scene.id ?? idx} from={from} durationInFrames={duration}>
            <Transition
              type={scene.transition ?? transition}
              durationInFrames={Math.min(18, Math.max(1, overlap || 12))}
              exitAt={exitAt}
              exitDurationInFrames={overlap || 1}
            >
              {scene.content}
            </Transition>
          </Sequence>
        );
      })}
    </>
  );
}
