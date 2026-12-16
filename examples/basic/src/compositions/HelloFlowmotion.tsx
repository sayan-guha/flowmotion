import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  interpolateColors,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'flowmotion';
import type { CalculateMetadataFunction } from 'flowmotion';

export interface HelloFlowmotionProps extends Record<string, unknown> {
  title: string;
  subtitle: string;
  accentColor: string;
  durationSeconds: number;
}

export const calculateHelloMetadata: CalculateMetadataFunction<HelloFlowmotionProps> = async ({
  props,
}) => {
  const fps = 30;
  return {
    durationInFrames: Math.max(15, Math.round((props.durationSeconds || 4) * fps)),
    fps,
    width: 1280,
    height: 720,
  };
};

export function HelloFlowmotion({ title, subtitle, accentColor }: HelloFlowmotionProps) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const logoScale = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 120 },
  });

  const titleOpacity = interpolate(frame, [8, 24], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const titleY = interpolate(frame, [8, 28], [24, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

  const bgColor = interpolateColors(
    frame,
    [0, Math.max(1, durationInFrames - 1)],
    ['#0b0d14', '#161b33'],
  );

  return (
    <AbsoluteFill
      data-fm-type="background"
      data-fm-element="Backdrop"
      style={{
        backgroundColor: bgColor,
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        color: '#f8fafc',
      }}
    >
      <Sequence from={0} layout="none">
        <Audio src={staticFile('chime.wav')} volume={0.4} />
      </Sequence>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 18,
        }}
      >
        <Sequence from={4} layout="none">
          <div style={{ transform: `scale(${logoScale})` }}>
            <Img
              src={staticFile('logo.svg')}
              alt="Flowmotion Logo"
              data-fm-type="image"
              data-fm-element="logo.svg"
              style={{ width: 96, height: 96 }}
            />
          </div>
        </Sequence>

        <h1
          data-fm-type="text"
          style={{
            margin: 0,
            fontSize: 72,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            opacity: titleOpacity,
            transform: `translateY(${titleY}px)`,
            color: accentColor,
          }}
        >
          {title}
        </h1>

        <p
          data-fm-type="text"
          style={{
            margin: 0,
            fontSize: 28,
            color: '#cbd5e1',
            opacity: titleOpacity,
          }}
        >
          {subtitle}
        </p>

        <div
          data-fm-type="text"
          data-fm-element="Engine Badge"
          style={{
            marginTop: 8,
            padding: '6px 14px',
            borderRadius: 999,
            backgroundColor: 'rgba(99, 102, 241, 0.16)',
            border: '1px solid rgba(99, 102, 241, 0.4)',
            fontSize: 15,
            fontWeight: 600,
            color: '#a5b4fc',
            opacity: titleOpacity,
          }}
        >
          Built with React + Flowmotion
        </div>
      </div>
    </AbsoluteFill>
  );
}
