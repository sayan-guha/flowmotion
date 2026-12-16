import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'flowmotion';

export interface SpinningBadgeProps extends Record<string, unknown> {
  label: string;
  primaryColor: string;
  secondaryColor: string;
}

export function SpinningBadge({ label, primaryColor, secondaryColor }: SpinningBadgeProps) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const scale = spring({ frame, fps, config: { damping: 12, stiffness: 140 } });
  const rotation = interpolate(frame, [0, durationInFrames], [0, 360]);

  return (
    <AbsoluteFill
      data-fm-type="background"
      data-fm-element="Badge Backdrop"
      style={{
        backgroundColor: '#0f172a',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      <div
        data-fm-type="object"
        data-fm-element="Spinning Ring"
        style={{
          width: 176,
          height: 176,
          borderRadius: 36,
          background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
          transform: `scale(${scale}) rotate(${rotation}deg)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
        }}
      >
        <span
          data-fm-type="text"
          data-fm-element="Badge Label"
          style={{
            fontSize: 54,
            fontWeight: 900,
            color: '#ffffff',
            letterSpacing: '-0.02em',
          }}
        >
          {label}
        </span>
      </div>
    </AbsoluteFill>
  );
}
