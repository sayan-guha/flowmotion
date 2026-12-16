import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, Series, interpolate, spring, useCurrentFrame, useVideoConfig } from '../../core/index.js';
import { useResponsiveLayout } from '../layout.js';
import { useTheme } from '../theme.js';
import { Transition } from '../transitions.js';

export type StickPose =
  | 'idle'
  | 'wave'
  | 'walk'
  | 'run'
  | 'jump'
  | 'think'
  | 'point'
  | 'celebrate'
  | 'shrug'
  | 'talk';

export type StickExpression =
  | 'neutral'
  | 'happy'
  | 'surprised'
  | 'thinking'
  | 'talking'
  | 'excited';

export type StickPropType =
  | 'laptop'
  | 'lightbulb'
  | 'coffee'
  | 'whiteboard'
  | 'megaphone'
  | 'checkmark';

export interface StickFigureProps {
  pose?: StickPose;
  expression?: StickExpression;
  color?: string;
  headColor?: string;
  strokeWidth?: number;
  scale?: number;
  flipX?: boolean;
  name?: string;
  x?: number;
  y?: number;
  style?: CSSProperties;
}

/**
 * Articulated SVG stick figure with deterministic frame-driven limbs, expressions, and blinking.
 */
export function StickFigure({
  pose = 'idle',
  expression = 'happy',
  color,
  headColor,
  strokeWidth = 6,
  scale = 1,
  flipX = false,
  name = 'Stick Figure',
  x = 0,
  y = 0,
  style,
}: StickFigureProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useTheme();
  const stroke = color ?? theme.colors.text;
  const faceBg = headColor ?? theme.colors.surface;
  const t = frame / Math.max(1, fps);

  const bob =
    pose === 'walk'
      ? -Math.abs(Math.sin(t * 7)) * 6
      : pose === 'run'
        ? -Math.abs(Math.sin(t * 12)) * 10
        : pose === 'jump'
          ? -Math.abs(Math.sin(t * 5)) * 28
          : pose === 'celebrate'
            ? -Math.abs(Math.sin(t * 6)) * 12
            : Math.sin(t * 2.5) * 2.5;

  const stride = pose === 'walk' ? Math.sin(t * 7) : pose === 'run' ? Math.sin(t * 12) * 1.4 : 0;

  let leftHand: [number, number] = [-36, 48];
  let leftElbow: [number, number] = [-26, 22];
  let rightHand: [number, number] = [36, 48];
  let rightElbow: [number, number] = [26, 22];
  let leftFoot: [number, number] = [-18, 128];
  let leftKnee: [number, number] = [-14, 90];
  let rightFoot: [number, number] = [18, 128];
  let rightKnee: [number, number] = [14, 90];

  if (pose === 'wave') {
    const waveAngle = Math.sin(t * 9) * 16;
    rightElbow = [34, -2];
    rightHand = [48 + waveAngle * 0.6, -42];
    leftElbow = [-26, 24];
    leftHand = [-32, 52];
  } else if (pose === 'walk' || pose === 'run') {
    const legSpan = pose === 'run' ? 32 : 22;
    const armSpan = pose === 'run' ? 34 : 20;
    leftFoot = [-stride * legSpan, 126 - Math.max(0, stride) * 12];
    leftKnee = [-stride * legSpan * 0.45 + 5, 92 - Math.max(0, stride) * 6];
    rightFoot = [stride * legSpan, 126 - Math.max(0, -stride) * 12];
    rightKnee = [stride * legSpan * 0.45 + 5, 92 - Math.max(0, -stride) * 6];
    leftElbow = [-16 + stride * 12, 22];
    leftHand = [-10 + stride * armSpan, 46];
    rightElbow = [16 - stride * 12, 22];
    rightHand = [10 - stride * armSpan, 46];
  } else if (pose === 'jump' || pose === 'celebrate') {
    const lift = pose === 'celebrate' ? Math.sin(t * 10) * 6 : 0;
    leftElbow = [-34, -6 + lift];
    leftHand = [-44, -44 + lift];
    rightElbow = [34, -6 - lift];
    rightHand = [44, -44 - lift];
    if (pose === 'jump') {
      leftKnee = [-22, 82];
      leftFoot = [-14, 114];
      rightKnee = [22, 82];
      rightFoot = [14, 114];
    }
  } else if (pose === 'think') {
    rightElbow = [28, 14];
    rightHand = [14, -18];
    leftElbow = [-26, 26];
    leftHand = [-14, 48];
  } else if (pose === 'point') {
    rightElbow = [34, 4];
    rightHand = [66, -2];
    leftElbow = [-24, 24];
    leftHand = [-28, 52];
  } else if (pose === 'shrug') {
    const lift = Math.sin(t * 4) * 3;
    leftElbow = [-30, 14 + lift];
    leftHand = [-48, 4 + lift];
    rightElbow = [30, 14 + lift];
    rightHand = [48, 4 + lift];
  } else if (pose === 'talk') {
    const gesture = Math.sin(t * 7) * 10;
    rightElbow = [28, 16];
    rightHand = [46, 4 + gesture];
    leftElbow = [-24, 22];
    leftHand = [-32, 42 - gesture * 0.5];
  }

  const blink = Math.sin(t * 1.9) > 0.96;
  const eyeRy = blink ? 0.8 : expression === 'surprised' ? 4 : 2.8;
  const talkOpen = expression === 'talking' || pose === 'talk' ? Math.abs(Math.sin(t * 13)) * 5 : 0;

  return (
    <svg
      width={180}
      height={240}
      viewBox="-90 -95 180 240"
      data-fm-type="character"
      data-fm-element={name}
      style={{
        overflow: 'visible',
        transform: `translate(${x}px, ${y}px) scale(${flipX ? -scale : scale}, ${scale})`,
        ...style,
      }}
    >
      {/* Ground shadow */}
      <ellipse
        cx={0}
        cy={132}
        rx={Math.max(18, 34 + bob * 0.3)}
        ry={6}
        fill="rgba(0,0,0,0.22)"
      />
      <g transform={`translate(0 ${bob.toFixed(2)})`}>
        {/* Legs */}
        <path
          d={`M 0 58 L ${leftKnee[0].toFixed(1)} ${leftKnee[1].toFixed(1)} L ${leftFoot[0].toFixed(1)} ${leftFoot[1].toFixed(1)}`}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d={`M 0 58 L ${rightKnee[0].toFixed(1)} ${rightKnee[1].toFixed(1)} L ${rightFoot[0].toFixed(1)} ${rightFoot[1].toFixed(1)}`}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Torso */}
        <path
          d="M 0 -18 L 0 58"
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
        />

        {/* Arms */}
        <path
          d={`M 0 -6 L ${leftElbow[0].toFixed(1)} ${leftElbow[1].toFixed(1)} L ${leftHand[0].toFixed(1)} ${leftHand[1].toFixed(1)}`}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d={`M 0 -6 L ${rightElbow[0].toFixed(1)} ${rightElbow[1].toFixed(1)} L ${rightHand[0].toFixed(1)} ${rightHand[1].toFixed(1)}`}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Head */}
        <circle cx={0} cy={-44} r={26} fill={faceBg} stroke={stroke} strokeWidth={strokeWidth} />

        {/* Eyes */}
        <ellipse cx={-9} cy={-48} rx={2.8} ry={eyeRy} fill={stroke} />
        <ellipse cx={9} cy={-48} rx={2.8} ry={eyeRy} fill={stroke} />

        {/* Mouth */}
        {talkOpen > 0.6 ? (
          <ellipse cx={0} cy={-34} rx={7} ry={2 + talkOpen} fill={stroke} />
        ) : expression === 'happy' || expression === 'excited' ? (
          <path
            d="M -10 -37 Q 0 -27 10 -37"
            stroke={stroke}
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
          />
        ) : expression === 'surprised' ? (
          <circle cx={0} cy={-34} r={4.5} stroke={stroke} strokeWidth={2.5} fill="none" />
        ) : expression === 'thinking' ? (
          <path d="M -7 -34 Q 0 -37 8 -33" stroke={stroke} strokeWidth={2.8} strokeLinecap="round" fill="none" />
        ) : (
          <path d="M -8 -35 L 8 -35" stroke={stroke} strokeWidth={2.8} strokeLinecap="round" fill="none" />
        )}
      </g>
    </svg>
  );
}

export interface StickPropProps {
  type: StickPropType;
  x?: number;
  y?: number;
  scale?: number;
  color?: string;
  accentColor?: string;
}

/**
 * Animated SVG prop tailored for stick-figure explainer scenes.
 */
export function StickProp({
  type,
  x = 0,
  y = 0,
  scale = 1,
  color,
  accentColor,
}: StickPropProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useTheme();
  const stroke = color ?? theme.colors.text;
  const accent = accentColor ?? theme.colors.accent;
  const floatY = Math.sin((frame / Math.max(1, fps)) * 3) * 4;

  return (
    <svg
      width={100}
      height={100}
      viewBox="-50 -50 100 100"
      data-fm-type="object"
      data-fm-element={`Prop: ${type}`}
      style={{
        overflow: 'visible',
        transform: `translate(${x}px, ${(y + floatY).toFixed(2)}px) scale(${scale})`,
      }}
    >
      {type === 'lightbulb' && (
        <g>
          <circle cx={0} cy={-6} r={18} fill={accent} opacity={0.25} />
          <path
            d="M -11 -2 A 14 14 0 1 1 11 -2 C 11 6 6 9 6 14 L -6 14 C -6 9 -11 6 -11 -2 Z"
            fill={accent}
            stroke={stroke}
            strokeWidth={3.5}
          />
          <path d="M -6 20 H 6 M -4 25 H 4" stroke={stroke} strokeWidth={3.5} strokeLinecap="round" />
        </g>
      )}
      {type === 'laptop' && (
        <g>
          <rect x={-26} y={-20} width={52} height={34} rx={4} fill={theme.colors.surface} stroke={stroke} strokeWidth={3.5} />
          <path d="M -34 14 H 34 L 28 22 H -28 Z" fill={accent} stroke={stroke} strokeWidth={3} />
          <path d="M -14 -8 H 14 M -14 0 H 6" stroke={theme.colors.secondary} strokeWidth={3} strokeLinecap="round" />
        </g>
      )}
      {type === 'coffee' && (
        <g>
          <rect x={-14} y={-8} width={28} height={30} rx={5} fill={theme.colors.surface} stroke={stroke} strokeWidth={3.5} />
          <path d="M 14 -2 C 25 -2 25 14 14 14" stroke={stroke} strokeWidth={3.5} fill="none" />
          <path d="M -5 -16 Q -8 -24 -2 -30 M 5 -16 Q 2 -24 8 -30" stroke={accent} strokeWidth={3} strokeLinecap="round" fill="none" />
        </g>
      )}
      {type === 'whiteboard' && (
        <g>
          <rect x={-32} y={-26} width={64} height={42} rx={4} fill={theme.colors.surface} stroke={stroke} strokeWidth={3.5} />
          <path d="M -20 -12 H 18 M -20 -2 H 8 M -20 8 L -6 4 L 8 10 L 20 -6" stroke={accent} strokeWidth={3} strokeLinecap="round" fill="none" />
          <path d="M -16 16 L -22 32 M 16 16 L 22 32" stroke={stroke} strokeWidth={3.5} strokeLinecap="round" />
        </g>
      )}
      {type === 'megaphone' && (
        <g>
          <path d="M -22 -4 L 18 -20 V 18 L -22 4 Z" fill={accent} stroke={stroke} strokeWidth={3.5} strokeLinejoin="round" />
          <path d="M -10 5 L -6 22" stroke={stroke} strokeWidth={4} strokeLinecap="round" />
          <path d="M 26 -8 Q 34 -1 26 6" stroke={theme.colors.secondary} strokeWidth={3} strokeLinecap="round" fill="none" />
        </g>
      )}
      {type === 'checkmark' && (
        <g>
          <circle cx={0} cy={0} r={26} fill={theme.colors.success} opacity={0.2} stroke={theme.colors.success} strokeWidth={3.5} />
          <path d="M -11 1 L -3 10 L 14 -10" stroke={theme.colors.success} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      )}
    </svg>
  );
}

export interface StickStageProps {
  background?: string;
  groundColor?: string;
  showGrid?: boolean;
  children: ReactNode;
}

/**
 * Full-bleed stage canvas for stick-figure animations with subtle grid and ground line.
 */
export function StickStage({
  background,
  groundColor,
  showGrid = true,
  children,
}: StickStageProps) {
  const theme = useTheme();
  const layout = useResponsiveLayout();
  const bg = background ?? theme.colors.background;
  const line = groundColor ?? theme.colors.surfaceBorder;

  return (
    <AbsoluteFill
      data-fm-type="background"
      data-fm-element="Stick Animation Stage"
      style={{
        background: bg,
        fontFamily: theme.typography.bodyFont,
        color: theme.colors.text,
        overflow: 'hidden',
      }}
    >
      {showGrid && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `radial-gradient(${theme.colors.surfaceBorder} 1.25px, transparent 1.25px)`,
            backgroundSize: '36px 36px',
            opacity: 0.75,
          }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          left: layout.safePadding,
          right: layout.safePadding,
          bottom: Math.round(layout.height * 0.14),
          height: 2,
          background: line,
        }}
      />
      {children}
    </AbsoluteFill>
  );
}

export interface StickSceneItem {
  caption: string;
  subcaption?: string;
  pose?: StickPose;
  expression?: StickExpression;
  prop?: StickPropType;
  characterName?: string;
  durationInFrames?: number;
}

export interface StickStoryTemplateProps {
  title: string;
  subtitle?: string;
  scenes: StickSceneItem[];
}

function StickSceneView({
  title,
  subtitle,
  scene,
  isPortrait,
  fontScale,
  safePadding,
}: {
  title: string;
  subtitle?: string;
  scene: StickSceneItem;
  isPortrait: boolean;
  fontScale: number;
  safePadding: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useTheme();
  const pop = spring({ frame, fps, config: theme.motion.springConfig });
  const textOpacity = interpolate(frame, [4, 18], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <Transition type="slide-up" durationInFrames={14}>
      <div
        style={{
          width: '100%',
          height: '100%',
          padding: safePadding,
          display: 'flex',
          flexDirection: isPortrait ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: Math.round(32 * fontScale),
        }}
      >
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            opacity: textOpacity,
          }}
        >
          <span
            data-fm-type="text"
            data-fm-element="Story Title"
            style={{
              fontSize: Math.round(16 * fontScale),
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: theme.colors.primary,
            }}
          >
            {title}
          </span>
          <div
            data-fm-type="text"
            data-fm-element="Scene Caption"
            style={{
              fontFamily: theme.typography.displayFont,
              fontWeight: theme.typography.headingWeight,
              fontSize: Math.round((isPortrait ? 44 : 52) * fontScale),
              lineHeight: 1.12,
              color: theme.colors.text,
            }}
          >
            {scene.caption}
          </div>
          {(scene.subcaption ?? subtitle) && (
            <div
              data-fm-type="text"
              data-fm-element="Scene Subcaption"
              style={{
                fontSize: Math.round(22 * fontScale),
                color: theme.colors.textMuted,
                lineHeight: 1.4,
              }}
            >
              {scene.subcaption ?? subtitle}
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            transform: `scale(${(0.85 + 0.15 * pop).toFixed(4)})`,
          }}
        >
          <StickFigure
            pose={scene.pose ?? 'wave'}
            expression={scene.expression ?? 'happy'}
            name={scene.characterName ?? 'Narrator'}
            scale={isPortrait ? 1.2 : 1.35}
          />
          {scene.prop && <StickProp type={scene.prop} y={-28} scale={1.15} />}
        </div>
      </div>
    </Transition>
  );
}

/**
 * Complete multi-scene stick-figure explainer template driven by `<Series>`.
 */
export function StickStoryTemplate({ title, subtitle, scenes }: StickStoryTemplateProps) {
  const layout = useResponsiveLayout();
  const safeScenes =
    scenes.length > 0
      ? scenes
      : [{ caption: title, subcaption: subtitle, pose: 'wave' as StickPose, durationInFrames: 90 }];

  return (
    <StickStage>
      <Series>
        {safeScenes.map((scene, idx) => (
          <Series.Sequence key={`${scene.caption}-${idx}`} durationInFrames={scene.durationInFrames ?? 90}>
            <StickSceneView
              title={title}
              subtitle={subtitle}
              scene={scene}
              isPortrait={layout.isPortrait}
              fontScale={layout.fontScale}
              safePadding={layout.safePadding}
            />
          </Series.Sequence>
        ))}
      </Series>
    </StickStage>
  );
}
