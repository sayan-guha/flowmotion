import type { CSSProperties } from 'react';
import {
  AbsoluteFill,
  Img,
  Series,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from '../../core/index.js';
import { useResponsiveLayout } from '../layout.js';
import { useTheme } from '../theme.js';
import { Transition } from '../transitions.js';
import type { TransitionType } from '../transitions.js';

export type KineticTextEffect = 'word-pop' | 'slide-up' | 'typewriter' | 'fade-scale' | 'highlight';

export interface KineticTextProps {
  text: string;
  effect?: KineticTextEffect;
  startFrame?: number;
  staggerFrames?: number;
  fontSize?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  highlightColor?: string;
  elementName?: string;
  style?: CSSProperties;
}

/**
 * Deterministic frame-driven kinetic typography component supporting word pops,
 * slide-ups, typewriter reveals, and highlight sweeps.
 */
export function KineticText({
  text,
  effect = 'word-pop',
  startFrame = 0,
  staggerFrames = 4,
  fontSize,
  color,
  align = 'left',
  highlightColor,
  elementName,
  style,
}: KineticTextProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useTheme();
  const layout = useResponsiveLayout();

  const localFrame = Math.max(0, frame - startFrame);
  const resolvedColor = color ?? theme.colors.text;
  const resolvedFontSize = fontSize ?? Math.round(54 * layout.fontScale);

  if (effect === 'typewriter') {
    const charsVisible = Math.min(text.length, Math.floor(localFrame * 1.1));
    const shown = text.slice(0, Math.max(0, charsVisible));
    const cursorOn = charsVisible < text.length || Math.floor(frame / 10) % 2 === 0;
    return (
      <div
        data-fm-type="text"
        data-fm-element={elementName ?? text.slice(0, 32)}
        style={{
          fontFamily: theme.typography.displayFont,
          fontWeight: theme.typography.headingWeight,
          fontSize: resolvedFontSize,
          lineHeight: 1.15,
          color: resolvedColor,
          textAlign: align,
          ...style,
        }}
      >
        {shown}
        <span style={{ opacity: cursorOn ? 1 : 0, color: theme.colors.primary }}>|</span>
      </div>
    );
  }

  if (effect === 'highlight') {
    const sweep = interpolate(localFrame, [0, 22], [0, 100], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    const bg = highlightColor ?? theme.colors.primary;
    return (
      <div
        data-fm-type="text"
        data-fm-element={elementName ?? text.slice(0, 32)}
        style={{
          fontFamily: theme.typography.displayFont,
          fontWeight: theme.typography.headingWeight,
          fontSize: resolvedFontSize,
          lineHeight: 1.18,
          color: resolvedColor,
          textAlign: align,
          display: 'inline-block',
          padding: '4px 14px',
          borderRadius: 10,
          backgroundImage: `linear-gradient(90deg, ${bg} ${sweep.toFixed(1)}%, transparent ${sweep.toFixed(1)}%)`,
          ...style,
        }}
      >
        {text}
      </div>
    );
  }

  if (effect === 'fade-scale') {
    const prog = spring({ frame: localFrame, fps, config: theme.motion.springConfig });
    return (
      <div
        data-fm-type="text"
        data-fm-element={elementName ?? text.slice(0, 32)}
        style={{
          fontFamily: theme.typography.displayFont,
          fontWeight: theme.typography.headingWeight,
          fontSize: resolvedFontSize,
          lineHeight: 1.15,
          color: resolvedColor,
          textAlign: align,
          opacity: prog,
          transform: `scale(${(0.86 + 0.14 * prog).toFixed(4)})`,
          ...style,
        }}
      >
        {text}
      </div>
    );
  }

  const words = text.split(/\s+/).filter(Boolean);
  return (
    <div
      data-fm-type="text"
      data-fm-element={elementName ?? text.slice(0, 32)}
      style={{
        fontFamily: theme.typography.displayFont,
        fontWeight: theme.typography.headingWeight,
        fontSize: resolvedFontSize,
        lineHeight: 1.15,
        color: resolvedColor,
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start',
        columnGap: Math.round(resolvedFontSize * 0.28),
        rowGap: Math.round(resolvedFontSize * 0.1),
        ...style,
      }}
    >
      {words.map((word, idx) => {
        const wordFrame = Math.max(0, localFrame - idx * staggerFrames);
        const s = spring({ frame: wordFrame, fps, config: theme.motion.springConfig });
        const transform =
          effect === 'slide-up'
            ? `translateY(${((1 - s) * 28).toFixed(2)}px)`
            : `scale(${(0.7 + 0.3 * s).toFixed(4)}) translateY(${((1 - s) * 12).toFixed(2)}px)`;
        return (
          <span
            key={`${word}-${idx}`}
            style={{
              display: 'inline-block',
              opacity: s,
              transform,
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
}

export interface KenBurnsImageProps {
  src: string;
  alt?: string;
  zoomFrom?: number;
  zoomTo?: number;
  panX?: [number, number];
  panY?: [number, number];
  overlayGradient?: string;
  borderRadius?: number;
  elementName?: string;
  style?: CSSProperties;
}

/**
 * Smooth frame-interpolated Ken Burns zoom and pan image container built around `<Img>`.
 */
export function KenBurnsImage({
  src,
  alt = 'Slide media',
  zoomFrom = 1,
  zoomTo = 1.12,
  panX = [0, -18],
  panY = [0, -10],
  overlayGradient,
  borderRadius = 0,
  elementName,
  style,
}: KenBurnsImageProps) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const maxFrame = Math.max(1, durationInFrames - 1);
  const scale = interpolate(frame, [0, maxFrame], [zoomFrom, zoomTo], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const tx = interpolate(frame, [0, maxFrame], panX, {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const ty = interpolate(frame, [0, maxFrame], panY, {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      data-fm-type="image"
      data-fm-element={elementName ?? alt}
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius,
        width: '100%',
        height: '100%',
        ...style,
      }}
    >
      <Img
        src={src}
        alt={alt}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: `scale(${scale.toFixed(4)}) translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px)`,
        }}
      />
      {overlayGradient && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: overlayGradient,
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}

export interface LowerThirdProps {
  title: string;
  subtitle?: string;
  accentColor?: string;
  startFrame?: number;
}

/**
 * Broadcast-style animated lower-third overlay bar.
 */
export function LowerThird({ title, subtitle, accentColor, startFrame = 0 }: LowerThirdProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useTheme();
  const layout = useResponsiveLayout();
  const prog = spring({
    frame: Math.max(0, frame - startFrame),
    fps,
    config: theme.motion.springConfig,
  });
  const barColor = accentColor ?? theme.colors.primary;

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'stretch',
        gap: 14,
        backgroundColor: 'rgba(11, 13, 20, 0.84)',
        border: `1px solid ${theme.colors.surfaceBorder}`,
        borderRadius: 10,
        padding: '12px 18px',
        opacity: prog,
        transform: `translateX(${((1 - prog) * -40).toFixed(2)}px)`,
      }}
    >
      <div style={{ width: 5, borderRadius: 4, backgroundColor: barColor }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div
          data-fm-type="text"
          data-fm-element="Lower Third Title"
          style={{
            fontFamily: theme.typography.displayFont,
            fontWeight: 700,
            fontSize: Math.round(24 * layout.fontScale),
            color: '#f8fafc',
          }}
        >
          {title}
        </div>
        {subtitle && (
          <div
            data-fm-type="text"
            data-fm-element="Lower Third Subtitle"
            style={{
              fontSize: Math.round(15 * layout.fontScale),
              color: '#cbd5e1',
            }}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}

export interface TextImageSlide {
  headline: string;
  subheadline?: string;
  badge?: string;
  imageSrc?: string;
  layout?: 'full-bleed' | 'split' | 'card';
  textEffect?: KineticTextEffect;
  accentColor?: string;
  durationInFrames?: number;
}

export interface TextImageSlideshowTemplateProps {
  slides: TextImageSlide[];
  transition?: TransitionType;
}

/**
 * Multi-slide kinetic text and Ken Burns image slideshow template.
 */
export function TextImageSlideshowTemplate({
  slides,
  transition = 'fade',
}: TextImageSlideshowTemplateProps) {
  const theme = useTheme();
  const layout = useResponsiveLayout();
  const safeSlides =
    slides.length > 0
      ? slides
      : [{ headline: 'Flowmotion Slideshow', subheadline: 'Add slides to customize', durationInFrames: 90 }];

  return (
    <AbsoluteFill
      data-fm-type="background"
      data-fm-element="Slideshow Stage"
      style={{
        background: `linear-gradient(145deg, ${theme.colors.background} 0%, ${theme.colors.backgroundAlt} 100%)`,
        fontFamily: theme.typography.bodyFont,
      }}
    >
      <Series>
        {safeSlides.map((slide, idx) => {
          const mode = slide.layout ?? (slide.imageSrc ? 'split' : 'card');
          const accent = slide.accentColor ?? theme.colors.primary;
          const dur = slide.durationInFrames ?? 90;

          return (
            <Series.Sequence key={`${slide.headline}-${idx}`} durationInFrames={dur}>
              <Transition type={transition} durationInFrames={14}>
                <AbsoluteFill style={{ padding: mode === 'full-bleed' ? 0 : layout.safePadding }}>
                  {mode === 'full-bleed' && slide.imageSrc && (
                    <>
                      <KenBurnsImage
                        src={slide.imageSrc}
                        alt={slide.headline}
                        overlayGradient="linear-gradient(180deg, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.78) 100%)"
                      />
                      <div
                        style={{
                          position: 'absolute',
                          inset: layout.safePadding,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'flex-end',
                          gap: 14,
                        }}
                      >
                        {slide.badge && (
                          <span
                            data-fm-type="text"
                            style={{
                              alignSelf: 'flex-start',
                              backgroundColor: accent,
                              color: '#ffffff',
                              padding: '5px 12px',
                              borderRadius: 999,
                              fontSize: 13,
                              fontWeight: 700,
                              letterSpacing: '0.06em',
                              textTransform: 'uppercase',
                            }}
                          >
                            {slide.badge}
                          </span>
                        )}
                        <KineticText
                          text={slide.headline}
                          effect={slide.textEffect ?? 'word-pop'}
                          color="#ffffff"
                        />
                        {slide.subheadline && (
                          <LowerThird title={slide.subheadline} accentColor={accent} startFrame={10} />
                        )}
                      </div>
                    </>
                  )}

                  {mode !== 'full-bleed' && (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        flexDirection: layout.isPortrait ? 'column' : 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: Math.round(36 * layout.scale),
                      }}
                    >
                      <div
                        style={{
                          flex: 1,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: mode === 'card' && !slide.imageSrc ? 'center' : 'flex-start',
                          textAlign: mode === 'card' && !slide.imageSrc ? 'center' : 'left',
                          gap: 18,
                        }}
                      >
                        {slide.badge && (
                          <span
                            data-fm-type="text"
                            style={{
                              backgroundColor: `${accent}28`,
                              border: `1px solid ${accent}`,
                              color: accent,
                              padding: '5px 14px',
                              borderRadius: 999,
                              fontSize: 13,
                              fontWeight: 700,
                              letterSpacing: '0.06em',
                              textTransform: 'uppercase',
                            }}
                          >
                            {slide.badge}
                          </span>
                        )}
                        <KineticText
                          text={slide.headline}
                          effect={slide.textEffect ?? 'word-pop'}
                          align={mode === 'card' && !slide.imageSrc ? 'center' : 'left'}
                        />
                        {slide.subheadline && (
                          <div
                            data-fm-type="text"
                            data-fm-element="Slide Subheadline"
                            style={{
                              fontSize: Math.round(24 * layout.fontScale),
                              color: theme.colors.textMuted,
                              lineHeight: 1.45,
                              maxWidth: 740,
                            }}
                          >
                            {slide.subheadline}
                          </div>
                        )}
                      </div>

                      {slide.imageSrc && (
                        <div
                          style={{
                            flex: layout.isPortrait ? undefined : 0.95,
                            width: layout.isPortrait ? '100%' : undefined,
                            height: layout.isPortrait ? '44%' : '82%',
                          }}
                        >
                          <KenBurnsImage
                            src={slide.imageSrc}
                            alt={slide.headline}
                            borderRadius={theme.spacing.radius}
                            style={{ border: `1px solid ${theme.colors.surfaceBorder}` }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </AbsoluteFill>
              </Transition>
            </Series.Sequence>
          );
        })}
      </Series>
    </AbsoluteFill>
  );
}
