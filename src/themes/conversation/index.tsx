import type { CSSProperties } from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from '../../core/index.js';
import { useResponsiveLayout } from '../layout.js';
import { useTheme } from '../theme.js';

export type ConversationSetting = 'office' | 'cafe' | 'park' | 'studio' | 'minimal';
export type ConversationExpression = 'neutral' | 'happy' | 'curious' | 'surprised' | 'thoughtful';
export type CharacterHairStyle = 'short' | 'wavy' | 'bun' | 'curly' | 'bob';

export interface ConversationCharacterSpec {
  id: string;
  name: string;
  role?: string;
  facing?: 'left' | 'right';
  skinTone?: string;
  hairColor?: string;
  hairStyle?: CharacterHairStyle;
  shirtColor?: string;
  pantsColor?: string;
  accentColor?: string;
}

export interface ConversationLine {
  id?: string;
  speakerId: string;
  text: string;
  expression?: ConversationExpression;
  startFrame?: number;
  durationInFrames?: number;
}

const CHARACTER_PRESETS: Array<{
  skinTone: string;
  hairColor: string;
  hairStyle: CharacterHairStyle;
  shirtColor: string;
  pantsColor: string;
  accentColor: string;
}> = [
  {
    skinTone: '#e8b48e',
    hairColor: '#292524',
    hairStyle: 'short',
    shirtColor: '#31566b',
    pantsColor: '#1e293b',
    accentColor: '#38bdf8',
  },
  {
    skinTone: '#c98860',
    hairColor: '#1f1b18',
    hairStyle: 'wavy',
    shirtColor: '#97455b',
    pantsColor: '#334155',
    accentColor: '#f472b6',
  },
  {
    skinTone: '#f2c7a5',
    hairColor: '#5c3d2e',
    hairStyle: 'curly',
    shirtColor: '#2d6a5c',
    pantsColor: '#1f2937',
    accentColor: '#34d399',
  },
  {
    skinTone: '#9d6447',
    hairColor: '#18181b',
    hairStyle: 'bun',
    shirtColor: '#b45309',
    pantsColor: '#27272a',
    accentColor: '#fbbf24',
  },
];

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export interface ConversationBackdropProps {
  setting?: ConversationSetting;
}

/**
 * Full-bleed illustrated vector backdrop for character conversation scenes.
 */
export function ConversationBackdrop({ setting = 'office' }: ConversationBackdropProps) {
  const theme = useTheme();

  if (setting === 'minimal') {
    return (
      <AbsoluteFill
        data-fm-type="background"
        data-fm-element="minimal backdrop"
        style={{
          background: `linear-gradient(160deg, ${theme.colors.background} 0%, ${theme.colors.backgroundAlt} 100%)`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: '24%',
            background: 'rgba(255,255,255,0.04)',
            borderTop: `2px solid ${theme.colors.surfaceBorder}`,
          }}
        />
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill data-fm-type="background" data-fm-element={`${setting} backdrop`}>
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1280 720"
        preserveAspectRatio="xMidYMid slice"
        style={{ display: 'block' }}
      >
        {setting === 'office' && (
          <g>
            <defs>
              <linearGradient id="fm-office-wall" x1="0" y1="0" x2="1" y2="0.7">
                <stop offset="0%" stopColor="#e6e9da" />
                <stop offset="100%" stopColor="#f7efdc" />
              </linearGradient>
              <linearGradient id="fm-office-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#89b8ba" />
                <stop offset="100%" stopColor="#dfead6" />
              </linearGradient>
            </defs>
            <rect width="1280" height="720" fill="url(#fm-office-wall)" />
            {/* Window & Skyline */}
            <rect x="60" y="96" width="540" height="250" rx="6" fill="#9fb2a6" />
            <rect x="68" y="104" width="524" height="232" fill="url(#fm-office-sky)" />
            <circle cx="515" cy="162" r="28" fill="#fff0bd" />
            {[86, 62, 108, 76, 94, 118, 68, 84, 58, 92].map((h, i) => (
              <rect
                key={i}
                x={76 + i * 51}
                y={336 - h}
                width="44"
                height={h}
                fill={i % 2 === 0 ? '#a8c6bc' : '#b7d0c4'}
              />
            ))}
            <rect x="326" y="104" width="7" height="232" fill="#f5efe1" />
            <rect x="68" y="196" width="524" height="6" fill="#f5efe1" />
            <rect x="50" y="344" width="560" height="10" rx="4" fill="#899e92" />
            {/* Framed wall art */}
            <g transform="translate(1060 120)">
              <rect width="136" height="172" rx="4" fill="#b4926c" />
              <rect x="8" y="8" width="120" height="156" fill="#faf2dd" />
              <circle cx="68" cy="64" r="28" fill="#de9664" />
              <path d="M 18 134 Q 52 84 114 102 V 144 H 18 Z" fill="#4f7e77" />
            </g>
            {/* Floor */}
            <rect y="516" width="1280" height="204" fill="#d9c6a8" />
            <line x1="0" y1="516" x2="1280" y2="516" stroke="#b5ab92" strokeWidth="8" />
            {/* Potted office plant */}
            <g transform="translate(650 516)">
              <path d="M -26 -40 H 26 L 19 0 H -19 Z" fill="#c57b5b" />
              <path d="M 0 -38 Q 6 -92 -6 -124 M 2 -52 Q 26 -78 28 -102 M -2 -58 Q -24 -80 -28 -96" stroke="#4f7868" strokeWidth="4" fill="none" />
              <ellipse cx="-8" cy="-114" rx="10" ry="22" transform="rotate(-16 -8 -114)" fill="#6a9377" />
              <ellipse cx="20" cy="-90" rx="10" ry="20" transform="rotate(32 20 -90)" fill="#6a9377" />
              <ellipse cx="-22" cy="-84" rx="10" ry="20" transform="rotate(-42 -22 -84)" fill="#5c866a" />
            </g>
          </g>
        )}

        {setting === 'cafe' && (
          <g>
            <rect width="1280" height="720" fill="#2c221e" />
            <rect y="360" width="1280" height="170" fill="#433229" />
            {/* Hanging warm lamps */}
            {[320, 640, 960].map((lx) => (
              <g key={lx} transform={`translate(${lx} 0)`}>
                <line x1="0" y1="0" x2="0" y2="96" stroke="#18120f" strokeWidth="4" />
                <path d="M -32 96 H 32 L 46 132 H -46 Z" fill="#d97706" />
                <ellipse cx="0" cy="140" rx="90" ry="44" fill="#fbbf24" opacity="0.14" />
              </g>
            ))}
            {/* Menu chalk board */}
            <rect x="440" y="130" width="400" height="190" rx="8" fill="#1e2923" stroke="#8c6239" strokeWidth="10" />
            <line x1="485" y1="184" x2="720" y2="184" stroke="#a7b8a8" strokeWidth="6" strokeLinecap="round" />
            <line x1="485" y1="224" x2="670" y2="224" stroke="#a7b8a8" strokeWidth="5" strokeLinecap="round" opacity="0.7" />
            <line x1="485" y1="264" x2="755" y2="264" stroke="#f59e0b" strokeWidth="5" strokeLinecap="round" opacity="0.8" />
            {/* Floor */}
            <rect y="520" width="1280" height="200" fill="#5c4232" />
            <line x1="0" y1="520" x2="1280" y2="520" stroke="#7c5b46" strokeWidth="6" />
          </g>
        )}

        {setting === 'park' && (
          <g>
            <defs>
              <linearGradient id="fm-park-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#93c5fd" />
                <stop offset="100%" stopColor="#e0f2fe" />
              </linearGradient>
            </defs>
            <rect width="1280" height="720" fill="url(#fm-park-sky)" />
            <circle cx="1060" cy="130" r="56" fill="#fef08a" />
            {/* Clouds */}
            <g fill="#ffffff" opacity="0.82">
              <ellipse cx="260" cy="130" rx="74" ry="28" />
              <ellipse cx="305" cy="116" rx="46" ry="26" />
              <ellipse cx="740" cy="154" rx="68" ry="24" />
            </g>
            {/* Hills & Meadow */}
            <path d="M 0 470 Q 320 390 680 460 Q 1000 400 1280 450 V 720 H 0 Z" fill="#86efac" />
            <path d="M 0 518 Q 360 476 740 515 Q 1040 490 1280 518 V 720 H 0 Z" fill="#4ade80" />
            <path d="M 0 545 H 1280 V 720 H 0 Z" fill="#34a853" opacity="0.55" />
            {/* Trees */}
            {[160, 1110].map((tx, idx) => (
              <g key={tx} transform={`translate(${tx} 510)`}>
                <rect x="-14" y="-175" width="28" height="175" rx="6" fill="#7c5338" />
                <circle cx="0" cy="-215" r="76" fill={idx === 0 ? '#2f7a4d' : '#266941'} />
                <circle cx="-42" cy="-180" r="54" fill="#3b8d5b" />
                <circle cx="42" cy="-185" r="52" fill="#3b8d5b" />
              </g>
            ))}
          </g>
        )}

        {setting === 'studio' && (
          <g>
            <defs>
              <radialGradient id="fm-studio-glow" cx="50%" cy="35%" r="60%">
                <stop offset="0%" stopColor="#312e81" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#090b12" stopOpacity="1" />
              </radialGradient>
            </defs>
            <rect width="1280" height="720" fill="#090b12" />
            <rect width="1280" height="720" fill="url(#fm-studio-glow)" />
            {/* Acoustic panels */}
            {[120, 260, 400, 880, 1020, 1160].map((px) => (
              <rect
                key={px}
                x={px - 42}
                y="110"
                width="84"
                height="280"
                rx="10"
                fill="rgba(255,255,255,0.03)"
                stroke="rgba(99,102,241,0.18)"
              />
            ))}
            <rect y="520" width="1280" height="200" fill="#111524" />
            <line x1="0" y1="520" x2="1280" y2="520" stroke="rgba(56,189,248,0.35)" strokeWidth="3" />
          </g>
        )}
      </svg>
    </AbsoluteFill>
  );
}

export interface ConversationCharacterProps extends ConversationCharacterSpec {
  speaking?: boolean;
  listening?: boolean;
  expression?: ConversationExpression;
  scale?: number;
  x?: number;
  y?: number;
  style?: CSSProperties;
}

/**
 * Illustrated SVG human figure with deterministic talking mouth, gestures,
 * listening nods, breathing, and eye blinking driven by `useCurrentFrame()`.
 */
export function ConversationCharacter({
  id,
  name,
  facing = 'right',
  skinTone,
  hairColor,
  hairStyle,
  shirtColor,
  pantsColor,
  speaking = false,
  listening = false,
  expression = 'neutral',
  scale = 1,
  x = 0,
  y = 0,
  style,
}: ConversationCharacterProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const preset = CHARACTER_PRESETS[hashSeed(id || name) % CHARACTER_PRESETS.length]!;
  const skin = skinTone ?? preset.skinTone;
  const hair = hairColor ?? preset.hairColor;
  const resolvedHair = hairStyle ?? preset.hairStyle;
  const shirt = shirtColor ?? preset.shirtColor;
  const pants = pantsColor ?? preset.pantsColor;

  const t = frame / Math.max(1, fps);
  const seedPhase = (hashSeed(id || name) % 10) * 0.4;

  const breathY = Math.sin(t * 2.4 + seedPhase) * 2;
  const headNod = listening
    ? Math.sin(t * 3.8 + seedPhase) * 2.5
    : speaking
      ? Math.sin(t * 5.2) * 1.8
      : 0;
  const armGestureDeg = speaking ? -22 + Math.sin(t * 7.5) * 14 : -4 + Math.sin(t * 1.8 + seedPhase) * 2;
  const blink = Math.sin(t * 1.6 + seedPhase) > 0.965;
  const eyeRy = blink ? 0.8 : expression === 'surprised' ? 4.2 : 3.2;

  const mouthOpen = speaking ? 2.5 + Math.abs(Math.sin(t * 15)) * 5.5 : 0;
  const flipX = facing === 'left' ? -1 : 1;

  return (
    <svg
      width={170}
      height={270}
      viewBox="-85 -125 170 270"
      data-fm-type="character"
      data-fm-element={name}
      style={{
        overflow: 'visible',
        transform: `translate(${x}px, ${y}px) scale(${(scale * flipX).toFixed(4)}, ${scale.toFixed(4)})`,
        ...style,
      }}
    >
      {/* Floor shadow */}
      <ellipse cx="0" cy="138" rx="46" ry="8" fill="rgba(0,0,0,0.22)" />

      {/* Legs & Shoes */}
      <path d="M -22 38 L -25 124 H -6 L -3 44 Z" fill={pants} />
      <path d="M 3 44 L 6 124 H 25 L 22 38 Z" fill={pants} />
      <path d="M -27 122 H -4 L -1 134 Q -22 138 -33 132 Z" fill="#1e293b" />
      <path d="M 4 122 H 27 Q 36 132 30 135 Q 14 138 3 134 Z" fill="#1e293b" />

      <g transform={`translate(0 ${breathY.toFixed(2)})`}>
        {/* Back resting arm */}
        <path
          d="M -24 -42 Q -38 -6 -32 28"
          stroke={shirt}
          strokeWidth="17"
          strokeLinecap="round"
          fill="none"
          opacity="0.9"
        />
        <circle cx="-32" cy="32" r="7.5" fill={skin} />

        {/* Torso / Shirt */}
        <path
          d="M -26 -54 Q 0 -64 26 -54 Q 34 -16 28 42 Q 0 48 -28 42 Q -34 -16 -26 -54 Z"
          fill={shirt}
        />
        {/* Collar accent */}
        <path d="M -12 -56 L 0 -40 L 12 -56 Z" fill="#f8fafc" opacity="0.88" />

        {/* Front gesturing arm (animated while speaking) */}
        <g transform={`translate(24 -44) rotate(${armGestureDeg.toFixed(2)})`}>
          <path
            d="M 0 0 Q 16 22 12 46 Q 22 50 32 42"
            stroke={shirt}
            strokeWidth="17"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <circle cx="34" cy="40" r="8" fill={skin} />
        </g>

        {/* Neck */}
        <rect x="-9" y="-72" width="18" height="22" rx="6" fill={skin} />

        {/* Head Group */}
        <g transform={`translate(0 ${headNod.toFixed(2)}) rotate(${(headNod * 0.9).toFixed(2)} 0 -88)`}>
          {/* Back hair for longer styles */}
          {resolvedHair === 'wavy' && (
            <path d="M -28 -96 Q -36 -56 -22 -42 H 22 Q 34 -58 26 -96 Z" fill={hair} />
          )}
          {resolvedHair === 'bob' && (
            <path d="M -28 -94 Q -32 -66 -20 -60 H 20 Q 30 -66 26 -94 Z" fill={hair} />
          )}
          {resolvedHair === 'bun' && <circle cx="-24" cy="-106" r="14" fill={hair} />}

          {/* Ears */}
          <ellipse cx="-24" cy="-86" rx="5.5" ry="7.5" fill={skin} />
          <ellipse cx="23" cy="-86" rx="5.5" ry="7.5" fill={skin} />

          {/* Face */}
          <rect x="-24" y="-114" width="48" height="54" rx="22" fill={skin} />

          {/* Top / Front Hair */}
          {resolvedHair === 'curly' ? (
            <g fill={hair}>
              <circle cx="-16" cy="-112" r="12" />
              <circle cx="0" cy="-117" r="14" />
              <circle cx="16" cy="-111" r="11" />
              <circle cx="-23" cy="-101" r="9" />
            </g>
          ) : (
            <path
              d="M -25 -94 Q -28 -122 2 -121 Q 26 -120 25 -96 Q 14 -108 -6 -104 Q -18 -102 -25 -94 Z"
              fill={hair}
            />
          )}

          {/* Eyebrows */}
          <path
            d={
              expression === 'curious'
                ? 'M -8 -96 Q -2 -99 4 -96 M 9 -98 Q 14 -103 19 -98'
                : 'M -8 -96 Q -2 -98 4 -96 M 9 -96 Q 14 -98 19 -96'
            }
            stroke={hair}
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          />

          {/* Eyes (facing direction biased right before flipX) */}
          <ellipse cx="-1" cy="-88" rx="2.6" ry={eyeRy} fill="#1e293b" />
          <ellipse cx="14" cy="-88" rx="2.6" ry={eyeRy} fill="#1e293b" />

          {/* Nose */}
          <path d="M 8 -86 L 10 -78 L 6 -77" stroke="rgba(0,0,0,0.22)" strokeWidth="2.2" strokeLinecap="round" fill="none" />

          {/* Mouth (animated while speaking, expression otherwise) */}
          {mouthOpen > 0.8 ? (
            <ellipse cx="7" cy="-70" rx="6.5" ry={Math.min(7, mouthOpen)} fill="#5b2327" />
          ) : expression === 'happy' ? (
            <path d="M 0 -72 Q 7 -65 14 -72" stroke="#5b2327" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          ) : expression === 'surprised' ? (
            <circle cx="7" cy="-70" r="3.8" fill="#5b2327" />
          ) : expression === 'thoughtful' ? (
            <path d="M 2 -70 Q 7 -72 13 -69" stroke="#5b2327" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          ) : (
            <path d="M 1 -71 Q 7 -68 13 -71" stroke="#5b2327" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          )}
        </g>
      </g>
    </svg>
  );
}

export interface SpeechBubbleProps {
  speaker: string;
  text: string;
  tailAlign?: 'left' | 'center' | 'right';
  accentColor?: string;
  appearFrame: number;
  endFrame?: number;
  maxWidth?: number;
  style?: CSSProperties;
}

/**
 * Floating illustrated speech bubble with speaker tag and downward tail pointing to the speaker.
 */
export function SpeechBubble({
  speaker,
  text,
  tailAlign = 'center',
  accentColor,
  appearFrame,
  endFrame,
  maxWidth = 380,
  style,
}: SpeechBubbleProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useTheme();

  if (frame < appearFrame) {
    return null;
  }
  if (typeof endFrame === 'number' && frame >= endFrame) {
    return null;
  }

  const enter = spring({
    frame: frame - appearFrame,
    fps,
    config: theme.motion.springConfig,
  });
  const exit =
    typeof endFrame === 'number'
      ? interpolate(frame, [Math.max(appearFrame, endFrame - 6), endFrame], [1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 1;
  const opacity = Math.max(0, Math.min(1, enter * exit));
  const accent = accentColor ?? theme.colors.primary;
  const tailOffset = tailAlign === 'left' ? '22%' : tailAlign === 'right' ? '78%' : '50%';

  return (
    <div
      data-fm-type="speech-bubble"
      data-fm-element={`${speaker}: ${text.slice(0, 28)}`}
      style={{
        position: 'relative',
        maxWidth,
        backgroundColor: '#fffef9',
        color: '#1e293b',
        border: '2px solid rgba(15, 23, 42, 0.14)',
        borderRadius: 18,
        padding: '14px 20px',
        boxShadow: '0 14px 36px rgba(15, 23, 42, 0.24)',
        opacity,
        transform: `translateY(${((1 - enter) * 14).toFixed(2)}px) scale(${(0.9 + 0.1 * enter).toFixed(4)})`,
        ...style,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          marginBottom: 6,
          fontSize: 12,
          fontWeight: 800,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: accent,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            backgroundColor: accent,
          }}
        />
        {speaker}
      </div>

      <div
        style={{
          fontFamily: theme.typography.bodyFont,
          fontSize: 21,
          fontWeight: 600,
          lineHeight: 1.38,
          color: '#1e293b',
        }}
      >
        {text}
      </div>

      {/* Pointer tail */}
      <svg
        width="26"
        height="16"
        viewBox="0 0 26 16"
        style={{
          position: 'absolute',
          bottom: -15,
          left: tailOffset,
          transform: 'translateX(-50%)',
          overflow: 'visible',
        }}
      >
        <path d="M 2 0 L 13 15 L 24 0 Z" fill="#fffef9" />
        <path d="M 2 0 L 13 15 L 24 0" fill="none" stroke="rgba(15, 23, 42, 0.14)" strokeWidth="2" />
      </svg>
    </div>
  );
}

export interface ConversationSceneTemplateProps {
  title?: string;
  subtitle?: string;
  setting?: ConversationSetting;
  characters: ConversationCharacterSpec[];
  dialogue: ConversationLine[];
  lineDurationFrames?: number;
  showHeader?: boolean;
}

/**
 * Multi-character animated conversation template depicting 2 or more human figures
 * speaking in turn with floating speech bubbles, lip-sync, and customizable backdrops.
 */
export function ConversationSceneTemplate({
  title,
  subtitle,
  setting = 'office',
  characters,
  dialogue,
  lineDurationFrames = 54,
  showHeader = true,
}: ConversationSceneTemplateProps) {
  const frame = useCurrentFrame();
  const theme = useTheme();
  const layout = useResponsiveLayout();

  const safeChars: ConversationCharacterSpec[] =
    characters.length >= 2
      ? characters
      : [
          characters[0] ?? { id: 'speaker1', name: 'Alex' },
          { id: 'speaker2', name: 'Maya', hairStyle: 'wavy' },
        ];

  let cursor = 8;
  const scheduledLines = dialogue.map((line) => {
    const start = line.startFrame ?? cursor;
    const dur = Math.max(12, line.durationInFrames ?? lineDurationFrames);
    const end = start + dur;
    cursor = end;
    return { ...line, startFrame: start, endFrame: end };
  });

  const activeLine = scheduledLines.find((l) => frame >= l.startFrame && frame < l.endFrame) ?? null;

  const count = safeChars.length;
  const marginPct = layout.isPortrait ? 20 : count >= 4 ? 14 : count === 3 ? 19 : 27;
  const spanPct = 100 - marginPct * 2;
  const baseCharScale =
    (layout.isPortrait ? 0.92 : count >= 4 ? 0.88 : count === 3 ? 1 : 1.15) * layout.scale;

  const positions = safeChars.map((ch, idx) => {
    const xPct = count === 1 ? 50 : marginPct + (idx / (count - 1)) * spanPct;
    const defaultFacing: 'left' | 'right' = xPct > 55 ? 'left' : 'right';
    return {
      char: ch,
      idx,
      xPct,
      xPx: (xPct / 100) * layout.width,
      facing: ch.facing ?? defaultFacing,
    };
  });

  const activeSpeakerPos = activeLine
    ? positions.find((p) => p.char.id === activeLine.speakerId) ?? positions[0]
    : null;

  const bubbleMaxW = Math.round(layout.isPortrait ? layout.width * 0.72 : 370 * layout.scale);
  const halfBubbleW = bubbleMaxW / 2;
  const minCenterX = layout.safePadding + halfBubbleW;
  const maxCenterX = Math.max(minCenterX, layout.width - layout.safePadding - halfBubbleW);
  const clampedBubbleX = activeSpeakerPos
    ? Math.min(maxCenterX, Math.max(minCenterX, activeSpeakerPos.xPx))
    : layout.width / 2;

  const tailAlign: 'left' | 'center' | 'right' =
    activeSpeakerPos && activeSpeakerPos.xPx < clampedBubbleX - 35
      ? 'left'
      : activeSpeakerPos && activeSpeakerPos.xPx > clampedBubbleX + 35
        ? 'right'
        : 'center';

  const groundY = Math.round(layout.height * (layout.isPortrait ? 0.72 : 0.74));
  const charCenterY = groundY - Math.round(138 * baseCharScale);
  const bubbleBottomY = layout.height - (charCenterY - Math.round(132 * baseCharScale) - 18);

  const isLightScene = setting === 'office' || setting === 'park';
  const headerTextColor = isLightScene ? '#1e293b' : theme.colors.text;
  const headerSubColor = isLightScene ? '#475569' : theme.colors.textMuted;

  return (
    <AbsoluteFill style={{ overflow: 'hidden', fontFamily: theme.typography.bodyFont }}>
      <ConversationBackdrop setting={setting} />

      {showHeader && (title || subtitle) && (
        <div
          style={{
            position: 'absolute',
            top: Math.round(layout.safePadding * 0.65),
            left: layout.safePadding,
            right: layout.safePadding,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            {title && (
              <div
                data-fm-type="text"
                data-fm-element="Conversation Title"
                style={{
                  fontFamily: theme.typography.displayFont,
                  fontWeight: theme.typography.headingWeight,
                  fontSize: Math.round(24 * layout.fontScale),
                  color: headerTextColor,
                }}
              >
                {title}
              </div>
            )}
            {subtitle && (
              <div
                data-fm-type="text"
                data-fm-element="Conversation Subtitle"
                style={{
                  fontSize: Math.round(14 * layout.fontScale),
                  color: headerSubColor,
                  fontWeight: 600,
                }}
              >
                {subtitle}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Human Characters Stage */}
      {positions.map((pos) => {
        const isSpeaking = activeLine?.speakerId === pos.char.id;
        const isListening = Boolean(activeLine && !isSpeaking);
        const charPreset =
          CHARACTER_PRESETS[hashSeed(pos.char.id || pos.char.name) % CHARACTER_PRESETS.length]!;
        return (
          <div
            key={pos.char.id}
            style={{
              position: 'absolute',
              left: pos.xPx,
              top: charCenterY,
              transform: 'translate(-50%, -50%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <ConversationCharacter
              {...pos.char}
              facing={pos.facing}
              speaking={isSpeaking}
              listening={isListening}
              expression={isSpeaking ? activeLine?.expression ?? 'happy' : 'neutral'}
              scale={baseCharScale}
            />
            <div
              data-fm-type="text"
              data-fm-element={`Nameplate: ${pos.char.name}`}
              style={{
                marginTop: Math.round(6 * baseCharScale),
                padding: '3px 10px',
                borderRadius: 999,
                backgroundColor: isSpeaking
                  ? pos.char.accentColor ?? charPreset.accentColor
                  : 'rgba(15, 23, 42, 0.72)',
                color: '#ffffff',
                fontSize: Math.round(12 * layout.fontScale),
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}
            >
              {pos.char.name}
            </div>
          </div>
        );
      })}

      {/* Floating Speech Bubble Above Active Speaker */}
      {activeLine && activeSpeakerPos && (
        <div
          style={{
            position: 'absolute',
            left: clampedBubbleX,
            bottom: Math.max(180, bubbleBottomY),
            transform: 'translateX(-50%)',
            zIndex: 20,
          }}
        >
          <SpeechBubble
            key={activeLine.id ?? `${activeLine.speakerId}-${activeLine.startFrame}`}
            speaker={activeSpeakerPos.char.name}
            text={activeLine.text}
            tailAlign={tailAlign}
            accentColor={activeSpeakerPos.char.accentColor ?? theme.colors.primary}
            appearFrame={activeLine.startFrame}
            endFrame={activeLine.endFrame}
            maxWidth={bubbleMaxW}
          />
        </div>
      )}
    </AbsoluteFill>
  );
}
