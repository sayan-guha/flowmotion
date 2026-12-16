import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, useVideoConfig } from '../core/index.js';

export type AspectPreset = '16:9' | '9:16' | '1:1';

export const ASPECT_DIMENSIONS: Record<AspectPreset, { width: number; height: number }> = {
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
};

export interface ResponsiveLayout {
  width: number;
  height: number;
  aspectRatio: number;
  orientation: 'landscape' | 'portrait' | 'square';
  isPortrait: boolean;
  isSquare: boolean;
  isLandscape: boolean;
  scale: number;
  safePadding: number;
  fontScale: number;
}

/**
 * Computes deterministic aspect-ratio and scaling metrics from `useVideoConfig()`
 * so compositions adapt cleanly across 16:9 landscape, 9:16 portrait, and 1:1 square.
 */
export function useResponsiveLayout(): ResponsiveLayout {
  const { width, height } = useVideoConfig();
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const aspectRatio = safeW / safeH;

  const isSquare = Math.abs(aspectRatio - 1) < 0.12;
  const isPortrait = !isSquare && aspectRatio < 1;
  const isLandscape = !isSquare && aspectRatio > 1;
  const orientation: ResponsiveLayout['orientation'] = isSquare
    ? 'square'
    : isPortrait
      ? 'portrait'
      : 'landscape';

  const shortEdge = Math.min(safeW, safeH);
  const scale = shortEdge / 720;
  const safePadding = Math.round(shortEdge * 0.065);
  const fontScale = Math.min(1.45, Math.max(0.75, scale));

  return {
    width: safeW,
    height: safeH,
    aspectRatio,
    orientation,
    isPortrait,
    isSquare,
    isLandscape,
    scale,
    safePadding,
    fontScale,
  };
}

export interface SafeAreaProps {
  padding?: number;
  style?: CSSProperties;
  children: ReactNode;
}

/**
 * Wraps content inside `<AbsoluteFill>` with aspect-aware safe padding.
 */
export function SafeArea({ padding, style, children }: SafeAreaProps) {
  const layout = useResponsiveLayout();
  const pad = padding ?? layout.safePadding;
  return (
    <AbsoluteFill
      style={{
        padding: pad,
        boxSizing: 'border-box',
        ...style,
      }}
    >
      {children}
    </AbsoluteFill>
  );
}
