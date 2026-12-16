import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'flowmotion';

export interface ProductLaunchIntroProps extends Record<string, unknown> {
  productName: string;
  tagline: string;
}

export function ProductLaunchIntro({ productName, tagline }: ProductLaunchIntroProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const subOpacity = interpolate(frame, [12, 28], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      data-fm-type="background"
      data-fm-element="Launch Backdrop"
      style={{
        background: 'radial-gradient(circle at 50% 35%, #1e1b4b 0%, #090b12 75%)',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'Inter, system-ui, sans-serif',
        color: '#f8fafc',
      }}
    >
      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          data-fm-type="text"
          data-fm-element="Product Name"
          style={{
            transform: `scale(${pop})`,
            fontSize: 88,
            fontWeight: 900,
            letterSpacing: '0.08em',
          }}
        >
          {productName}
        </div>
        <div
          data-fm-type="text"
          data-fm-element="Tagline"
          style={{
            opacity: subOpacity,
            fontSize: 28,
            color: '#a5b4fc',
          }}
        >
          {tagline}
        </div>
      </div>
    </AbsoluteFill>
  );
}
