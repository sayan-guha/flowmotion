import { Children, isValidElement, useEffect, useRef } from 'react';
import type { CSSProperties, HTMLAttributes, ImgHTMLAttributes, ReactElement, ReactNode } from 'react';
import {
  SequenceScopeProvider,
  useIsRendering,
  useSequenceContext,
  useTimelineState,
} from './context.js';
import { cancelRender, continueRender, delayRender } from './delay-render.js';

export interface AbsoluteFillProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
  style?: CSSProperties;
  className?: string;
}

/**
 * Full-bleed absolutely positioned flex column container covering its parent stage.
 */
export function AbsoluteFill({ children, style, className, ...rest }: AbsoluteFillProps) {
  return (
    <div
      {...rest}
      className={className}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export interface SequenceProps {
  from: number;
  durationInFrames?: number;
  layout?: 'absolute-fill' | 'none';
  name?: string;
  premountFor?: number;
  style?: CSSProperties;
  className?: string;
  children?: ReactNode;
}

/**
 * Offsets `useCurrentFrame()` by `from` frames and mounts children only during its active window.
 */
export function Sequence({
  from,
  durationInFrames = Number.POSITIVE_INFINITY,
  layout = 'absolute-fill',
  premountFor = 0,
  style,
  className,
  children,
}: SequenceProps) {
  const timeline = useTimelineState();
  const parentSeq = useSequenceContext();

  const relativeFrom = Math.round(from);
  const absoluteFrom = parentSeq.absoluteFrom + relativeFrom;
  const hasOverride = typeof parentSeq.frameOverride === 'number';
  const localParentFrame = hasOverride
    ? parentSeq.frameOverride!
    : timeline.frame - parentSeq.absoluteFrom;

  const endFrame = relativeFrom + durationInFrames;
  const isActive = localParentFrame >= relativeFrom && localParentFrame < endFrame;
  const isPremounted =
    !isActive &&
    premountFor > 0 &&
    localParentFrame >= relativeFrom - premountFor &&
    localParentFrame < relativeFrom;

  if (!isActive && !isPremounted) {
    return null;
  }

  const premountHideStyle: CSSProperties | undefined = isPremounted
    ? { opacity: 0, pointerEvents: 'none' }
    : undefined;

  const content =
    layout === 'absolute-fill' ? (
      <AbsoluteFill
        className={className}
        style={{
          ...style,
          ...premountHideStyle,
        }}
      >
        {children}
      </AbsoluteFill>
    ) : premountHideStyle ? (
      <div style={premountHideStyle} className={className}>
        {children}
      </div>
    ) : (
      <>{children}</>
    );

  return (
    <SequenceScopeProvider
      value={{
        absoluteFrom,
        relativeFrom,
        durationInFrames,
        ...(hasOverride ? { frameOverride: localParentFrame - relativeFrom } : {}),
        ...(parentSeq.speedMultiplier !== undefined
          ? { speedMultiplier: parentSeq.speedMultiplier }
          : {}),
        ...(parentSeq.clipMuted !== undefined ? { clipMuted: parentSeq.clipMuted } : {}),
        ...(parentSeq.clipVolume !== undefined ? { clipVolume: parentSeq.clipVolume } : {}),
      }}
    >
      {content}
    </SequenceScopeProvider>
  );
}

export interface SeriesSequenceProps {
  durationInFrames: number;
  offset?: number;
  layout?: 'absolute-fill' | 'none';
  name?: string;
  premountFor?: number;
  style?: CSSProperties;
  className?: string;
  children?: ReactNode;
}

function SeriesSequence(_props: SeriesSequenceProps) {
  return null;
}

export interface SeriesProps {
  children?: ReactNode;
}

/**
 * Automatically schedules `<Series.Sequence>` children back-to-back (supporting optional negative/positive `offset`).
 */
export function Series({ children }: SeriesProps) {
  let cursor = 0;
  const items: ReactElement[] = [];

  Children.forEach(children, (child, index) => {
    if (!isValidElement<SeriesSequenceProps>(child)) {
      return;
    }
    const {
      durationInFrames,
      offset = 0,
      layout,
      name,
      premountFor,
      style,
      className,
      children: seqChildren,
    } = child.props;

    const startFrom = cursor + offset;
    cursor = startFrom + durationInFrames;

    items.push(
      <Sequence
        key={child.key ?? index}
        from={startFrom}
        durationInFrames={durationInFrames}
        layout={layout}
        name={name}
        premountFor={premountFor}
        style={style}
        className={className}
      >
        {seqChildren}
      </Sequence>,
    );
  });

  return <>{items}</>;
}

Series.Sequence = SeriesSequence;

export interface ImgProps extends ImgHTMLAttributes<HTMLImageElement> {
  pauseWhenLoading?: boolean;
}

/**
 * Render-safe `<img>` wrapper that uses `delayRender` to ensure images are fully decoded before frame capture.
 */
export function Img({ src, onLoad, onError, pauseWhenLoading = true, ...rest }: ImgProps) {
  const isRendering = useIsRendering();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const handleRef = useRef<number | null>(null);

  const releaseDelay = () => {
    if (handleRef.current !== null) {
      continueRender(handleRef.current);
      handleRef.current = null;
    }
  };

  useEffect(() => {
    if (!pauseWhenLoading || !src) {
      return;
    }
    const handle = delayRender(`Img(${src})`);
    handleRef.current = handle;

    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      if (typeof el.decode === 'function') {
        el.decode()
          .then(() => releaseDelay())
          .catch(() => releaseDelay());
      } else {
        releaseDelay();
      }
    }

    return () => {
      releaseDelay();
    };
  }, [src, pauseWhenLoading]);

  return (
    <img
      {...rest}
      ref={imgRef}
      src={src}
      onLoad={(e) => {
        const img = e.currentTarget;
        if (typeof img.decode === 'function') {
          img.decode()
            .then(() => releaseDelay())
            .catch(() => releaseDelay());
        } else {
          releaseDelay();
        }
        onLoad?.(e);
      }}
      onError={(e) => {
        if (handleRef.current !== null) {
          if (isRendering) {
            cancelRender(new Error(`Failed to load image: ${src ?? '<unknown>'}`));
            handleRef.current = null;
          } else {
            releaseDelay();
          }
        }
        onError?.(e);
      }}
    />
  );
}
