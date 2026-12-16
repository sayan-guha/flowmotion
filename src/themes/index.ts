export {
  DARK_THEME,
  DEFAULT_THEME,
  LIGHT_THEME,
  NEON_THEME,
  ThemeProvider,
  WARM_EDITORIAL_THEME,
  defineTheme,
  useTheme,
} from './theme.js';
export type {
  DeepPartial,
  FlowmotionTheme,
  FlowmotionThemeColors,
  FlowmotionThemeMotion,
  FlowmotionThemeSpacing,
  FlowmotionThemeTypography,
  ThemeProviderProps,
} from './theme.js';

export { ASPECT_DIMENSIONS, SafeArea, useResponsiveLayout } from './layout.js';
export type { AspectPreset, ResponsiveLayout, SafeAreaProps } from './layout.js';

export { SceneDeck, Transition } from './transitions.js';
export type {
  SceneDeckItem,
  SceneDeckProps,
  TransitionProps,
  TransitionType,
} from './transitions.js';

export interface ThemeCatalogEntry {
  id: 'blank' | 'stick' | 'conversation' | 'text-image' | 'charts';
  label: string;
  description: string;
  importPath: string | null;
}

export const THEME_CATALOG: ThemeCatalogEntry[] = [
  {
    id: 'blank',
    label: 'Blank Canvas',
    description: 'Clean minimal canvas ready for custom React code or AI prompting.',
    importPath: null,
  },
  {
    id: 'stick',
    label: 'Stick Animation',
    description: 'Articulated SVG stick figures, poses, expressions, props, and story scenes.',
    importPath: 'flowmotion/themes/stick',
  },
  {
    id: 'conversation',
    label: 'Conversation',
    description: 'Animated scenes with 2 or more illustrated human characters talking with floating speech bubbles and customizable backdrops.',
    importPath: 'flowmotion/themes/conversation',
  },
  {
    id: 'text-image',
    label: 'Text & Image Slideshow',
    description: 'Kinetic word pops, typewriter text, Ken Burns imagery, and lower-thirds.',
    importPath: 'flowmotion/themes/text-image',
  },
  {
    id: 'charts',
    label: 'Data & Charts',
    description: 'Animated stat counters, bar charts, line charts, donut charts, and KPI dashboards.',
    importPath: 'flowmotion/themes/charts',
  },
];
