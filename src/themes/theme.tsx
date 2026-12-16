import { createContext, useContext } from 'react';
import type { Context, ReactNode } from 'react';
import type { SpringConfig } from '../core/index.js';

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<U>
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

export interface FlowmotionThemeColors {
  background: string;
  backgroundAlt: string;
  surface: string;
  surfaceBorder: string;
  text: string;
  textMuted: string;
  primary: string;
  secondary: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
}

export interface FlowmotionThemeTypography {
  displayFont: string;
  bodyFont: string;
  monoFont: string;
  headingWeight: number;
  bodyWeight: number;
}

export interface FlowmotionThemeSpacing {
  unit: number;
  radius: number;
  cardPadding: number;
}

export interface FlowmotionThemeMotion {
  springConfig: SpringConfig;
  enterDurationFrames: number;
  exitDurationFrames: number;
}

export interface FlowmotionTheme {
  name: string;
  colors: FlowmotionThemeColors;
  typography: FlowmotionThemeTypography;
  spacing: FlowmotionThemeSpacing;
  motion: FlowmotionThemeMotion;
}

export const DARK_THEME: FlowmotionTheme = {
  name: 'dark',
  colors: {
    background: '#0b0d14',
    backgroundAlt: '#14192b',
    surface: '#161b2c',
    surfaceBorder: 'rgba(255, 255, 255, 0.12)',
    text: '#f8fafc',
    textMuted: '#94a3b8',
    primary: '#6366f1',
    secondary: '#38bdf8',
    accent: '#f59e0b',
    success: '#22c55e',
    warning: '#eab308',
    danger: '#ef4444',
  },
  typography: {
    displayFont: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    bodyFont: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    monoFont: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    headingWeight: 800,
    bodyWeight: 500,
  },
  spacing: {
    unit: 8,
    radius: 16,
    cardPadding: 28,
  },
  motion: {
    springConfig: { damping: 16, mass: 1, stiffness: 130 },
    enterDurationFrames: 18,
    exitDurationFrames: 12,
  },
};

export const LIGHT_THEME: FlowmotionTheme = {
  name: 'light',
  colors: {
    background: '#f8fafc',
    backgroundAlt: '#e2e8f0',
    surface: '#ffffff',
    surfaceBorder: 'rgba(15, 23, 42, 0.12)',
    text: '#0f172a',
    textMuted: '#475569',
    primary: '#4f46e5',
    secondary: '#0284c7',
    accent: '#ea580c',
    success: '#16a34a',
    warning: '#ca8a04',
    danger: '#dc2626',
  },
  typography: {
    displayFont: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    bodyFont: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    monoFont: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    headingWeight: 800,
    bodyWeight: 500,
  },
  spacing: {
    unit: 8,
    radius: 16,
    cardPadding: 28,
  },
  motion: {
    springConfig: { damping: 18, mass: 1, stiffness: 140 },
    enterDurationFrames: 16,
    exitDurationFrames: 12,
  },
};

export const WARM_EDITORIAL_THEME: FlowmotionTheme = {
  name: 'warm-editorial',
  colors: {
    background: '#f5f0e4',
    backgroundAlt: '#eae1cf',
    surface: '#fffdf7',
    surfaceBorder: 'rgba(42, 34, 24, 0.14)',
    text: '#23201a',
    textMuted: '#635b4d',
    primary: '#b45309',
    secondary: '#1d4ed8',
    accent: '#0f766e',
    success: '#15803d',
    warning: '#b45309',
    danger: '#b91c1c',
  },
  typography: {
    displayFont: 'Georgia, "Times New Roman", serif',
    bodyFont: 'Inter, system-ui, -apple-system, sans-serif',
    monoFont: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    headingWeight: 700,
    bodyWeight: 500,
  },
  spacing: {
    unit: 8,
    radius: 14,
    cardPadding: 30,
  },
  motion: {
    springConfig: { damping: 20, mass: 1, stiffness: 110 },
    enterDurationFrames: 20,
    exitDurationFrames: 14,
  },
};

export const NEON_THEME: FlowmotionTheme = {
  name: 'neon',
  colors: {
    background: '#06070d',
    backgroundAlt: '#110f29',
    surface: '#121329',
    surfaceBorder: 'rgba(168, 85, 247, 0.35)',
    text: '#f5f3ff',
    textMuted: '#a5b4fc',
    primary: '#22d3ee',
    secondary: '#e879f9',
    accent: '#facc15',
    success: '#4ade80',
    warning: '#fbbf24',
    danger: '#fb7185',
  },
  typography: {
    displayFont: 'Inter, system-ui, -apple-system, sans-serif',
    bodyFont: 'Inter, system-ui, -apple-system, sans-serif',
    monoFont: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    headingWeight: 900,
    bodyWeight: 500,
  },
  spacing: {
    unit: 8,
    radius: 18,
    cardPadding: 28,
  },
  motion: {
    springConfig: { damping: 13, mass: 0.9, stiffness: 170 },
    enterDurationFrames: 14,
    exitDurationFrames: 10,
  },
};

export const DEFAULT_THEME = DARK_THEME;

/**
 * Creates a customized Flowmotion theme by deep-merging overrides onto a base theme.
 */
export function defineTheme(
  overrides: DeepPartial<FlowmotionTheme>,
  base: FlowmotionTheme = DEFAULT_THEME,
): FlowmotionTheme {
  return {
    name: overrides.name ?? base.name,
    colors: { ...base.colors, ...(overrides.colors ?? {}) },
    typography: { ...base.typography, ...(overrides.typography ?? {}) },
    spacing: { ...base.spacing, ...(overrides.spacing ?? {}) },
    motion: {
      ...base.motion,
      ...(overrides.motion ?? {}),
      springConfig: {
        ...base.motion.springConfig,
        ...(overrides.motion?.springConfig ?? {}),
      },
    },
  };
}

const CONTEXT_STORE_KEY = '__FLOWMOTION_CONTEXTS__';

function getThemeContext(): Context<FlowmotionTheme> {
  const g = globalThis as Record<string, unknown>;
  if (!g[CONTEXT_STORE_KEY]) {
    g[CONTEXT_STORE_KEY] = new Map<string, Context<unknown>>();
  }
  const map = g[CONTEXT_STORE_KEY] as Map<string, Context<unknown>>;
  let ctx = map.get('FlowmotionThemeContext');
  if (!ctx) {
    ctx = createContext<FlowmotionTheme>(DEFAULT_THEME) as Context<unknown>;
    map.set('FlowmotionThemeContext', ctx);
  }
  return ctx as Context<FlowmotionTheme>;
}

const ThemeContext = getThemeContext();

export interface ThemeProviderProps {
  theme?: FlowmotionTheme | DeepPartial<FlowmotionTheme>;
  children: ReactNode;
}

function isFullTheme(value: FlowmotionTheme | DeepPartial<FlowmotionTheme>): value is FlowmotionTheme {
  const maybe = value as Partial<FlowmotionTheme>;
  return Boolean(
    maybe.colors &&
      maybe.typography &&
      maybe.spacing &&
      maybe.motion &&
      typeof maybe.colors.background === 'string' &&
      typeof maybe.typography.displayFont === 'string',
  );
}

/**
 * Provides a FlowmotionTheme to all descendant theme templates and components.
 */
export function ThemeProvider({ theme, children }: ThemeProviderProps) {
  const parent = useTheme();
  const resolved = !theme
    ? parent
    : isFullTheme(theme)
      ? theme
      : defineTheme(theme, parent);

  return <ThemeContext.Provider value={resolved}>{children}</ThemeContext.Provider>;
}

/**
 * Reads the active FlowmotionTheme from `<ThemeProvider>`, falling back to `DEFAULT_THEME`.
 */
export function useTheme(): FlowmotionTheme {
  return useContext(ThemeContext);
}
