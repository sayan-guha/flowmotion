import type { NewVideoThemeId } from './types.js';

export interface ThemePrimitiveSpec {
  name: string;
  signature: string;
  description: string;
}

export interface ThemeEnforcementSpec {
  id: NewVideoThemeId;
  label: string;
  importPath: string | null;
  summary: string;
  requiredAnyPrimitives: string[];
  primitives: ThemePrimitiveSpec[];
  mandatoryRules: string[];
  forbiddenPatterns: string[];
  exampleTsx: string;
}

export interface ThemeComplianceResult {
  theme: NewVideoThemeId;
  valid: boolean;
  missingImport: boolean;
  usedPrimitives: string[];
  violations: string[];
}

export const THEME_ENFORCEMENT_SPECS: Record<NewVideoThemeId, ThemeEnforcementSpec> = {
  blank: {
    id: 'blank',
    label: 'Blank Canvas',
    importPath: null,
    summary: 'Open React + Flowmotion canvas with no mandatory theme components.',
    requiredAnyPrimitives: [],
    primitives: [],
    mandatoryRules: [],
    forbiddenPatterns: [],
    exampleTsx: '',
  },
  stick: {
    id: 'stick',
    label: 'Stick Animation',
    importPath: 'flowmotion/themes/stick',
    summary:
      'Articulated SVG stick-figure storytelling using deterministic pose, expression, and prop primitives.',
    requiredAnyPrimitives: ['StickFigure', 'StickStage', 'StickProp', 'StickStoryTemplate'],
    primitives: [
      {
        name: 'StickStage',
        signature:
          '<StickStage background?: string groundColor?: string showGrid?: boolean>{children}</StickStage>',
        description:
          'Full-bleed animated stage canvas with subtle grid backdrop and ground horizon line.',
      },
      {
        name: 'StickFigure',
        signature:
          '<StickFigure pose?: "idle"|"wave"|"walk"|"run"|"jump"|"think"|"point"|"celebrate"|"shrug"|"talk" expression?: "neutral"|"happy"|"surprised"|"thinking"|"talking"|"excited" color?: string headColor?: string strokeWidth?: number scale?: number flipX?: boolean name?: string x?: number y?: number style?: CSSProperties />',
        description:
          'Articulated SVG stick figure with deterministic animated limbs, head, eye blinking, and facial expressions.',
      },
      {
        name: 'StickProp',
        signature:
          '<StickProp type: "laptop"|"lightbulb"|"coffee"|"whiteboard"|"megaphone"|"checkmark" x?: number y?: number scale?: number color?: string accentColor?: string />',
        description: 'Floating animated SVG prop designed to pair beside <StickFigure>.',
      },
      {
        name: 'StickStoryTemplate',
        signature:
          '<StickStoryTemplate title: string subtitle?: string scenes: Array<{ caption: string; subcaption?: string; pose?: StickPose; expression?: StickExpression; prop?: StickPropType; characterName?: string; durationInFrames?: number }> />',
        description:
          'High-level multi-scene stick-figure explainer template driven by <Series>.',
      },
    ],
    mandatoryRules: [
      "ALWAYS import stick primitives from 'flowmotion/themes/stick' (you may also import ThemeProvider / DARK_THEME / LIGHT_THEME / WARM_EDITORIAL_THEME / Transition from 'flowmotion/themes').",
      'ALWAYS render every human/character figure as <StickFigure> (either directly inside <StickStage> or via <StickStoryTemplate>).',
      'Animate motion by interpolating <StickFigure> x, y, scale, flipX, and switching pose/expression over frame ranges or <Sequence>/<Series> scenes.',
      'Pair key concepts with <StickProp> icons rather than plain text-only bullet lists.',
    ],
    forbiddenPatterns: [
      'Do NOT hand-code custom inline <svg> stick-figure heads/limbs when <StickFigure> exists.',
      'Do NOT switch to realistic illustrated humans, plain slideshow cards, or chart-only dashboards.',
    ],
    exampleTsx: `import { AbsoluteFill, interpolate, useCurrentFrame } from 'flowmotion';
import { StickFigure, StickProp, StickStage } from 'flowmotion/themes/stick';

export function MyStickStory() {
  const frame = useCurrentFrame();
  const walkX = interpolate(frame, [0, 60], [-220, 0], { extrapolateRight: 'clamp' });
  const pose = frame < 55 ? 'walk' : frame < 95 ? 'think' : 'celebrate';
  const expression = frame < 55 ? 'happy' : frame < 95 ? 'thinking' : 'excited';

  return (
    <StickStage>
      <div style={{ position: 'absolute', left: '50%', top: '54%', transform: 'translate(-50%, -50%)', display: 'flex', alignItems: 'center', gap: 28 }}>
        <StickFigure x={walkX} pose={pose} expression={expression} scale={1.4} name="Presenter" />
        {frame >= 55 && <StickProp type={frame < 95 ? 'lightbulb' : 'checkmark'} y={-36} scale={1.2} />}
      </div>
    </StickStage>
  );
}`,
  },
  conversation: {
    id: 'conversation',
    label: 'Conversation (Characters)',
    importPath: 'flowmotion/themes/conversation',
    summary:
      'Animated 2+ illustrated human figures talking with lip-sync, gestures, listening nods, and floating speech bubbles.',
    requiredAnyPrimitives: [
      'ConversationSceneTemplate',
      'ConversationCharacter',
      'SpeechBubble',
      'ConversationBackdrop',
    ],
    primitives: [
      {
        name: 'ConversationSceneTemplate',
        signature:
          '<ConversationSceneTemplate title?: string subtitle?: string setting?: "office"|"cafe"|"park"|"studio"|"minimal" characters: Array<{ id: string; name: string; role?: string; facing?: "left"|"right"; skinTone?: string; hairColor?: string; hairStyle?: "short"|"wavy"|"bun"|"curly"|"bob"; shirtColor?: string; pantsColor?: string; accentColor?: string }> dialogue: Array<{ id?: string; speakerId: string; text: string; expression?: "neutral"|"happy"|"curious"|"surprised"|"thoughtful"; startFrame?: number; durationInFrames?: number }> lineDurationFrames?: number showHeader?: boolean />',
        description:
          'Turn-based animated multi-character conversation scene with backdrop, nameplates, lip-sync, and synced floating bubbles.',
      },
      {
        name: 'ConversationCharacter',
        signature:
          '<ConversationCharacter id: string name: string facing?: "left"|"right" skinTone?: string hairColor?: string hairStyle?: "short"|"wavy"|"bun"|"curly"|"bob" shirtColor?: string pantsColor?: string accentColor?: string speaking?: boolean listening?: boolean expression?: "neutral"|"happy"|"curious"|"surprised"|"thoughtful" scale?: number x?: number y?: number style?: CSSProperties />',
        description:
          'Illustrated vector human figure with talking mouth animation, arm gestures, listening nods, breathing, and blinking.',
      },
      {
        name: 'SpeechBubble',
        signature:
          '<SpeechBubble speaker: string text: string tailAlign?: "left"|"center"|"right" accentColor?: string appearFrame: number endFrame?: number maxWidth?: number style?: CSSProperties />',
        description:
          'Floating illustrated speech bubble with speaker pill and directional tail.',
      },
      {
        name: 'ConversationBackdrop',
        signature:
          '<ConversationBackdrop setting?: "office"|"cafe"|"park"|"studio"|"minimal" />',
        description: 'Full-bleed illustrated scene backdrop matching common conversation environments.',
      },
    ],
    mandatoryRules: [
      "ALWAYS import conversation primitives from 'flowmotion/themes/conversation'.",
      'ALWAYS depict 2 or more human speakers visually on stage using <ConversationSceneTemplate> or composed <ConversationCharacter> + <SpeechBubble> (+ <ConversationBackdrop> or custom scenery layers).',
      'Set `speaking={isSpeaking}` and `listening={isListening}` on <ConversationCharacter> synced with each active <SpeechBubble> timeframe (`appearFrame` / `endFrame`).',
      'For multi-location journeys or custom stories, use <Series> or <Sequence> blocks with <ConversationCharacter>, <SpeechBubble>, and custom location elements.',
    ],
    forbiddenPatterns: [
      'NEVER build a phone SMS UI, messaging inbox, Slack thread, or stacked chat-window bubbles instead of illustrated human speakers.',
      'NEVER draw hand-coded custom SVG people in place of <ConversationCharacter>.',
    ],
    exampleTsx: `import { AbsoluteFill, useCurrentFrame } from 'flowmotion';
import { ConversationBackdrop, ConversationCharacter, SpeechBubble } from 'flowmotion/themes/conversation';

export function TwoPersonDialogue() {
  const frame = useCurrentFrame();
  const alexSpeaks = frame >= 6 && frame < 66;
  const mayaSpeaks = frame >= 66 && frame < 130;

  return (
    <AbsoluteFill>
      <ConversationBackdrop setting="cafe" />
      <div style={{ position: 'absolute', left: '28%', bottom: 90, transform: 'translateX(-50%)' }}>
        <ConversationCharacter id="alex" name="Alex" facing="right" speaking={alexSpeaks} listening={mayaSpeaks} expression="happy" scale={1.15} />
      </div>
      <div style={{ position: 'absolute', left: '72%', bottom: 90, transform: 'translateX(-50%)' }}>
        <ConversationCharacter id="maya" name="Maya" facing="left" hairStyle="wavy" speaking={mayaSpeaks} listening={alexSpeaks} expression="curious" scale={1.15} />
      </div>
      <div style={{ position: 'absolute', left: '28%', top: 120, transform: 'translateX(-50%)' }}>
        <SpeechBubble speaker="Alex" text="Ready to ship the new release?" appearFrame={6} endFrame={66} />
      </div>
      <div style={{ position: 'absolute', left: '72%', top: 120, transform: 'translateX(-50%)' }}>
        <SpeechBubble speaker="Maya" text="Absolutely — let's roll it out!" appearFrame={66} endFrame={130} />
      </div>
    </AbsoluteFill>
  );
}`,
  },
  'text-image': {
    id: 'text-image',
    label: 'Text & Image Slideshow',
    importPath: 'flowmotion/themes/text-image',
    summary:
      'Editorial & product storytelling using kinetic typography, Ken Burns camera motion on images, lower-thirds, and transitions.',
    requiredAnyPrimitives: [
      'TextImageSlideshowTemplate',
      'KineticText',
      'KenBurnsImage',
      'LowerThird',
    ],
    primitives: [
      {
        name: 'TextImageSlideshowTemplate',
        signature:
          '<TextImageSlideshowTemplate transition?: "fade"|"slide-left"|"slide-up"|"zoom"|"wipe"|"none" slides: Array<{ headline: string; subheadline?: string; badge?: string; imageSrc?: string; layout?: "full-bleed"|"split"|"card"; textEffect?: KineticTextEffect; accentColor?: string; durationInFrames?: number }> />',
        description: 'Multi-slide kinetic text and image slideshow template.',
      },
      {
        name: 'KineticText',
        signature:
          '<KineticText text: string effect?: "word-pop"|"slide-up"|"typewriter"|"fade-scale"|"highlight" startFrame?: number staggerFrames?: number fontSize?: number color?: string align?: "left"|"center"|"right" highlightColor?: string elementName?: string style?: CSSProperties />',
        description: 'Frame-driven animated headline typography.',
      },
      {
        name: 'KenBurnsImage',
        signature:
          '<KenBurnsImage src: string alt?: string zoomFrom?: number zoomTo?: number panX?: [number, number] panY?: [number, number] overlayGradient?: string borderRadius?: number elementName?: string style?: CSSProperties />',
        description: 'Smooth frame-interpolated zoom and pan photo container.',
      },
      {
        name: 'LowerThird',
        signature:
          '<LowerThird title: string subtitle?: string accentColor?: string startFrame?: number />',
        description: 'Broadcast-style animated caption/attribution bar.',
      },
    ],
    mandatoryRules: [
      "ALWAYS import typography/image primitives from 'flowmotion/themes/text-image'.",
      'ALWAYS use <KineticText> (or <TextImageSlideshowTemplate>) for primary headlines and <KenBurnsImage> for photography/visuals.',
      'Pair slide transitions with <Transition> / <SceneDeck> from "flowmotion/themes" when composing multi-slide sequences.',
    ],
    forbiddenPatterns: [
      'Do NOT use plain static <h1>/<img> tags when <KineticText> and <KenBurnsImage> handle the motion design.',
    ],
    exampleTsx: `import { AbsoluteFill, Series, staticFile } from 'flowmotion';
import { KineticText, KenBurnsImage, LowerThird } from 'flowmotion/themes/text-image';

export function EditorialReel() {
  return (
    <Series>
      <Series.Sequence durationInFrames={75}>
        <AbsoluteFill>
          <KenBurnsImage src={staticFile('logo.svg')} overlayGradient="linear-gradient(180deg, rgba(0,0,0,0.2), rgba(0,0,0,0.8))" />
          <div style={{ position: 'absolute', inset: 64, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 16 }}>
            <KineticText text="Designed to Move" effect="word-pop" color="#ffffff" />
            <LowerThird title="Flowmotion Engine" subtitle="Deterministic React Video" startFrame={12} />
          </div>
        </AbsoluteFill>
      </Series.Sequence>
    </Series>
  );
}`,
  },
  charts: {
    id: 'charts',
    label: 'Data & Charts',
    importPath: 'flowmotion/themes/charts',
    summary:
      'Animated KPI cards, bar charts, line charts, and donut charts driven cleanly by frame progression.',
    requiredAnyPrimitives: [
      'DataDashboardTemplate',
      'StatCounter',
      'AnimatedBarChart',
      'AnimatedLineChart',
      'AnimatedDonutChart',
    ],
    primitives: [
      {
        name: 'DataDashboardTemplate',
        signature:
          '<DataDashboardTemplate title: string subtitle?: string stats?: StatCounterProps[] bars?: Array<{ label: string; value: number; color?: string }> barTitle?: string line?: Array<{ label: string; value: number }> lineTitle?: string donut?: Array<{ label: string; value: number; color?: string }> donutTitle?: string />',
        description: 'Responsive KPI + multi-chart animated dashboard template.',
      },
      {
        name: 'StatCounter',
        signature:
          '<StatCounter value: number label: string prefix?: string suffix?: string decimals?: number sublabel?: string startFrame?: number durationInFrames?: number accentColor?: string />',
        description: 'Animated numeric count-up KPI card.',
      },
      {
        name: 'AnimatedBarChart',
        signature:
          '<AnimatedBarChart data: Array<{ label: string; value: number; color?: string }> title?: string subtitle?: string maxValue?: number unit?: string orientation?: "vertical"|"horizontal" startFrame?: number staggerFrames?: number />',
        description: 'Spring-animated vertical or horizontal bar chart.',
      },
      {
        name: 'AnimatedLineChart',
        signature:
          '<AnimatedLineChart data: Array<{ label: string; value: number }> title?: string subtitle?: string strokeColor?: string fillArea?: boolean showDots?: boolean unit?: string startFrame?: number durationInFrames?: number />',
        description: 'Stroke-dashoffset draw-on line chart.',
      },
      {
        name: 'AnimatedDonutChart',
        signature:
          '<AnimatedDonutChart data: Array<{ label: string; value: number; color?: string }> title?: string centerLabel?: string centerValue?: string startFrame?: number durationInFrames?: number />',
        description: 'Animated ring/donut breakdown chart.',
      },
    ],
    mandatoryRules: [
      "ALWAYS import chart primitives from 'flowmotion/themes/charts'.",
      'ALWAYS render metrics and charts using <DataDashboardTemplate> or <StatCounter>, <AnimatedBarChart>, <AnimatedLineChart>, and <AnimatedDonutChart>.',
    ],
    forbiddenPatterns: [
      'Do NOT hand-code static HTML tables or raw custom chart SVGs when the chart primitives already animate cleanly.',
    ],
    exampleTsx: `import { AbsoluteFill } from 'flowmotion';
import { AnimatedBarChart, StatCounter } from 'flowmotion/themes/charts';

export function MetricsOverview() {
  return (
    <AbsoluteFill style={{ background: '#0b0d14', padding: 56, gap: 24, display: 'flex', flexDirection: 'column' }}>
      <StatCounter value={24500} suffix="+" label="Monthly Active Users" startFrame={0} />
      <AnimatedBarChart title="Growth by Quarter" data={[{ label: 'Q1', value: 35 }, { label: 'Q2', value: 58 }, { label: 'Q3', value: 84 }]} startFrame={10} />
    </AbsoluteFill>
  );
}`,
  },
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Infers which built-in theme module a TSX composition source imports, if any.
 */
export function inferThemeFromSource(sourceCode?: string): NewVideoThemeId | undefined {
  if (!sourceCode) return undefined;
  const match = sourceCode.match(/from\s*['"]flowmotion\/themes\/(stick|conversation|text-image|charts)['"]/);
  return match?.[1] as NewVideoThemeId | undefined;
}

/**
 * Builds the theme primitive reference and enforcement section injected into the system prompt.
 */
export function buildThemeSystemSection(theme: NewVideoThemeId, strict = true): string {
  if (theme === 'blank') return '';
  const spec = THEME_ENFORCEMENT_SPECS[theme];
  if (!spec || !spec.importPath) return '';

  const lines: string[] = [
    '',
    strict
      ? `## STRICT THEME ENFORCEMENT: "${spec.label}" (${theme})`
      : `## ACTIVE THEME GUIDELINES: "${spec.label}" (${theme})`,
    strict
      ? `CRITICAL REQUIREMENT: The active video uses the "${spec.label}" theme. Your generated TSX MUST strictly use the primitives from '${spec.importPath}' listed below.`
      : `The active video uses the "${spec.label}" theme. Prefer using the primitives from '${spec.importPath}' listed below.`,
    `Theme Summary: ${spec.summary}`,
    '',
    `### Required Import Package`,
    `\`import { ... } from '${spec.importPath}';\``,
    `(Optional palette/responsive/transition helpers: \`import { ThemeProvider, DARK_THEME, LIGHT_THEME, WARM_EDITORIAL_THEME, NEON_THEME, Transition, SceneDeck } from 'flowmotion/themes';\`)`,
    '',
    `### Available "${spec.label}" Primitives (Exact Signatures)`,
    ...spec.primitives.map((p) => `- **${p.name}**: \`${p.signature}\`\n  ${p.description}`),
    '',
    `### Mandatory Rules`,
    ...spec.mandatoryRules.map((r, i) => `${i + 1}. ${r}`),
    '',
    `### Forbidden Patterns`,
    ...spec.forbiddenPatterns.map((r) => `- ${r}`),
    '',
    `### Reference Pattern`,
    '```tsx',
    spec.exampleTsx,
    '```',
  ];

  return lines.join('\n');
}

/**
 * Builds a concise reminder appended alongside the user prompt so the LLM sees the
 * active theme primitives & constraints directly in the conversation turn.
 */
export function buildThemeUserPromptReminder(theme: NewVideoThemeId, strict = true): string {
  if (theme === 'blank') return '';
  const spec = THEME_ENFORCEMENT_SPECS[theme];
  if (!spec || !spec.importPath) return '';

  const primitiveNames = spec.primitives.map((p) => `<${p.name}>`).join(', ');
  return [
    '',
    strict
      ? `[STRICT THEME CONTRACT: "${spec.label}"]`
      : `[THEME GUIDELINE: "${spec.label}"]`,
    `Use primitives from '${spec.importPath}': ${primitiveNames}.`,
    ...spec.mandatoryRules.slice(0, 2).map((r) => `- ${r}`),
    ...spec.forbiddenPatterns.slice(0, 1).map((r) => `- ${r}`),
  ].join('\n');
}

/**
 * Validates that generated composition TSX honors the selected theme's imports and primitives.
 */
export function validateThemeCompliance(
  sourceCode: string,
  theme: NewVideoThemeId,
): ThemeComplianceResult {
  if (theme === 'blank') {
    return {
      theme,
      valid: true,
      missingImport: false,
      usedPrimitives: [],
      violations: [],
    };
  }

  const spec = THEME_ENFORCEMENT_SPECS[theme];
  if (!spec || !spec.importPath) {
    return {
      theme,
      valid: true,
      missingImport: false,
      usedPrimitives: [],
      violations: [],
    };
  }

  const importRe = new RegExp(`from\\s*['"]${escapeRegExp(spec.importPath)}['"]`);
  const missingImport = !importRe.test(sourceCode);

  const usedPrimitives = spec.primitives
    .map((p) => p.name)
    .filter((name) => new RegExp(`<${escapeRegExp(name)}\\b`).test(sourceCode));

  const violations: string[] = [];
  if (missingImport) {
    violations.push(`Must import theme primitives from '${spec.importPath}'.`);
  }

  if (theme === 'stick') {
    if (!usedPrimitives.includes('StickFigure') && !usedPrimitives.includes('StickStoryTemplate')) {
      violations.push(
        `Must render characters using <StickFigure> or <StickStoryTemplate> from '${spec.importPath}'.`,
      );
    }
  } else if (theme === 'conversation') {
    if (
      !usedPrimitives.includes('ConversationCharacter') &&
      !usedPrimitives.includes('ConversationSceneTemplate')
    ) {
      violations.push(
        `Must render illustrated human speakers using <ConversationCharacter> or <ConversationSceneTemplate> from '${spec.importPath}' (never chat-window/SMS UIs).`,
      );
    }
  } else if (usedPrimitives.length === 0) {
    violations.push(
      `Must use at least one "${spec.label}" primitive (${spec.requiredAnyPrimitives.map((p) => `<${p}>`).join(', ')}) from '${spec.importPath}'.`,
    );
  }

  return {
    theme,
    valid: violations.length === 0,
    missingImport,
    usedPrimitives,
    violations,
  };
}

/**
 * Builds the follow-up correction prompt when a strict-theme LLM output fails compliance checks.
 */
export function buildThemeCorrectionPrompt(
  theme: NewVideoThemeId,
  violations: readonly string[],
): string {
  const spec = THEME_ENFORCEMENT_SPECS[theme];
  const primitiveNames = spec.primitives.map((p) => `<${p.name}>`).join(', ');
  return [
    `Your previous TSX output violated the strict "${spec.label}" theme contract:`,
    ...violations.map((v) => `- ${v}`),
    '',
    `Rewrite the composition TSX file so it strictly uses '${spec.importPath}' (${primitiveNames}) and preserves every detail of the user's request.`,
    ...spec.forbiddenPatterns.map((f) => `- ${f}`),
    '',
    `Respond ONLY with the valid JSON object containing "explanation", "compositionId", and "files".`,
  ].join('\n');
}
