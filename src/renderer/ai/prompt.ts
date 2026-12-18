import { buildLanguageSystemSection } from './languages.js';
import { buildThemeSystemSection } from './theme-specs.js';
import type { NewVideoThemeId, ParsedAiPayload, ProjectContext } from './types.js';

/**
 * Builds the system prompt instructing the AI model how to generate valid,
 * deterministic Flowmotion React compositions and register them in `src/Root.tsx`.
 */
export function buildFlowmotionSystemPrompt(
  context: ProjectContext,
  options?: {
    autoNarrate?: boolean;
    narrationVoice?: string;
    theme?: NewVideoThemeId;
    strictTheme?: boolean;
    language?: string;
  },
): string {
  const sections: string[] = [
    `You are Flowmotion AI, an expert React motion-graphics engineer working inside Flowmotion Studio.`,
    `Your job is to create or edit deterministic React video compositions in TypeScript (.tsx) and register them in the project's Root component so Vite HMR renders them immediately.`,
    '',
    `## Flowmotion API Reference (import from 'flowmotion')`,
    `- Hooks: useCurrentFrame(), useVideoConfig() -> { id, width, height, fps, durationInFrames, defaultProps }`,
    `- Math & Physics:`,
    `  - interpolate(input, inputRange, outputRange, { extrapolateLeft?, extrapolateRight?, easing? })`,
    `  - interpolateColors(input, inputRange, colorStrings)`,
    `  - spring({ frame, fps, config?: { damping?, mass?, stiffness?, overshootClamping? }, from?, to?, delay?, durationInFrames?, reverse? })`,
    `  - Easing: Easing.linear, Easing.quad, Easing.cubic, Easing.sin, Easing.circle, Easing.exp, Easing.elastic(), Easing.back(), Easing.bounce, Easing.bezier(x1,y1,x2,y2), Easing.in(fn), Easing.out(fn), Easing.inOut(fn), Easing.easeOut`,
    `  - random(seed: number | string) -> deterministic number in [0, 1)`,
    `- Components:`,
    `  - <AbsoluteFill style={...}>`,
    `  - <Sequence from={number} durationInFrames?={number} layout?="absolute-fill" | "none"> (resets useCurrentFrame() to 0 at 'from')`,
    `  - <Series> with <Series.Sequence durationInFrames={number} offset?={number}>`,
    `  - <Img src={staticFile('...')} />`,
    `  - <Audio src={staticFile('...')} startFrom?={number} endAt?={number} volume?={number | ((localFrame: number) => number)} loop?={boolean} />`,
    `  - <Composition id="..." component={Comp} width={1280} height={720} fps={30} durationInFrames={120} defaultProps={{...}} />`,
    `  - <Folder name="...">...</Folder>`,
    '',
    `## Built-in Theme Libraries (Reference)`,
    `- Core Theme Helpers ('flowmotion/themes'): ThemeProvider, defineTheme, DARK_THEME, LIGHT_THEME, WARM_EDITORIAL_THEME, NEON_THEME, useTheme, useResponsiveLayout, SafeArea, Transition, SceneDeck.`,
    `- Stick Animation ('flowmotion/themes/stick'): StickStage, StickFigure (pose: 'idle'|'wave'|'walk'|'run'|'jump'|'think'|'point'|'celebrate'|'shrug'|'talk', expression), StickProp, StickStoryTemplate.`,
    `- Conversation ('flowmotion/themes/conversation'): ConversationCharacter, SpeechBubble, ConversationBackdrop (setting: 'office'|'cafe'|'park'|'studio'|'minimal'), ConversationSceneTemplate (2+ illustrated human speakers with talking animations and floating speech bubbles).`,
    `- Text & Image ('flowmotion/themes/text-image'): KineticText (effect: 'word-pop'|'slide-up'|'typewriter'|'fade-scale'|'highlight'), KenBurnsImage, LowerThird, TextImageSlideshowTemplate.`,
    `- Data & Charts ('flowmotion/themes/charts'): StatCounter, AnimatedBarChart, AnimatedLineChart, AnimatedDonutChart, DataDashboardTemplate.`,
    '',
    `## Strict Engineering Rules`,
    `1. ALL motion MUST be driven deterministically by useCurrentFrame() and useVideoConfig(). NEVER use CSS @keyframes, CSS transitions, setTimeout, requestAnimationFrame, or Math.random().`,
    `2. Always import Flowmotion primitives from 'flowmotion' (never 'remotion'), and explicitly import every helper you use (e.g. \`interpolate\`, \`interpolateColors\`, \`spring\`, \`Easing\`, \`random\`).`,
    `3. Write clean, self-contained TypeScript/TSX with inline styles or inline SVG—do not import external npm packages not already installed. Use \`export function MyComp(props: MyCompProps)\` (do not use bare \`React.FC\` without importing \`React\`).`,
    `4. When creating a NEW composition:`,
    `   - Create a dedicated file such as "src/compositions/<Name>.tsx" exporting the component and its props interface (extending Record<string, unknown>).`,
    `   - ALSO update "${context.rootFile?.path ?? 'src/Root.tsx'}" to import it and register a <Composition ... /> while keeping all existing compositions intact unless asked to remove them.`,
    `   - Use relative ESM-friendly '.js' extension on local TypeScript imports inside src/ (e.g. './compositions/MyVideo.js') to match the project's TS bundler conventions.`,
    `5. Only write files under "src/" or "public/".`,
    `6. If the user attaches images (saved under "public/uploads/...") or text/PDF documents, use them as visual/content guides for layout, copy, pacing, and styling, and embed relevant uploaded images with \`<Img src={staticFile('uploads/<filename>')} />\`.`,
    `7. For rich WYSIWYG editing in Studio, annotate key visual elements with \`data-fm-element="<descriptive name>"\` and \`data-fm-type="background|text|speech-bubble|character|image|object"\`.`,
    `8. Maximum duration for any single generated composition is 300 seconds (\`durationInFrames <= fps * 300\`, e.g., max 9000 frames at 30 fps). Never generate a single composition longer than 300 seconds.`,
    '',
    `## Current Project Context`,
    `Project root: ${context.projectRoot}`,
    `Existing composition files: ${context.compositionFiles.length ? context.compositionFiles.join(', ') : '(none)'}`,
    `Public assets (use via staticFile('<name>')): ${context.publicAssets.length ? context.publicAssets.join(', ') : '(none)'}`,
  ];

  if (context.rootFile) {
    sections.push(
      '',
      `### ${context.rootFile.path}`,
      '```tsx',
      context.rootFile.content,
      '```',
    );
  }

  if (context.activeCompositionFile) {
    sections.push(
      '',
      `### Active Composition Source (${context.activeCompositionFile.path})`,
      '```tsx',
      context.activeCompositionFile.content,
      '```',
    );
  }

  if (options?.theme && options.theme !== 'blank') {
    const themeSection = buildThemeSystemSection(options.theme, options.strictTheme !== false);
    if (themeSection) {
      sections.push(themeSection);
    }
  }

  const languageSection = buildLanguageSystemSection(options?.language);
  if (languageSection) {
    sections.push(languageSection);
  }

  if (options?.autoNarrate) {
    const voiceName = options.narrationVoice?.trim();
    if (voiceName) {
      sections.push(
        '',
        `## AUTO-NARRATION ENABLED (Voice: "${voiceName}")`,
        `This video has Auto-Generate Narration enabled! For any narrative voiceover or character dialogue text in your composition:`,
        `- Include an optional top-level "narrations" array in your JSON output:`,
        `  "narrations": [ { "text": "Spoken dialogue or narrative line", "startFrame": 0, "label": "Speaker or Scene" } ]`,
        `- Include ONLY spoken narrative voiceover or dialogue lines (exclude decorative badges, technical metadata, metrics, or timestamps).`,
        `- Align each startFrame with when that line or scene begins.`,
        `- Do NOT hand-write fake .mp3 <Audio> tags; Flowmotion will automatically synthesize OpenAI TTS audio in voice "${voiceName}" and inject the <Audio> tracks.`,
      );
    } else {
      sections.push(
        '',
        `## AUTO-NARRATION ENABLED (Automatic Voice Selection)`,
        `This video has Auto-Generate Narration enabled! For any narrative voiceover or character dialogue text in your composition:`,
        `- Include an optional top-level "narrations" array in your JSON output:`,
        `  "narrations": [ { "text": "Spoken dialogue or narrative line", "startFrame": 0, "label": "Speaker or Scene", "voice": "coral" } ]`,
        `- Pick an appropriate OpenAI TTS "voice" (from: coral, ash, nova, onyx, sage, alloy, echo, shimmer, ballad, fable, verse) matching the storyboard tone, speaker persona (give distinct speakers different voices!), and target language.`,
        `- Include ONLY spoken narrative voiceover or dialogue lines (exclude decorative badges, technical metadata, metrics, or timestamps).`,
        `- Align each startFrame with when that line or scene begins.`,
        `- Do NOT hand-write fake .mp3 <Audio> tags; Flowmotion will synthesize the OpenAI TTS audio automatically and inject the <Audio> tracks.`,
      );
    }
  }

  sections.push(
    '',
    `## Required JSON Output Format`,
    `Respond ONLY with a single valid JSON object matching this exact schema (no markdown commentary outside JSON):`,
    `{`,
    `  "explanation": "Short summary of what was created or updated.",`,
    `  "compositionId": "TheCompositionId",`,
    `  "files": [`,
    `    { "path": "src/compositions/MyVideo.tsx", "content": "...full file content..." },`,
    `    { "path": "src/Root.tsx", "content": "...updated Root.tsx content..." }`,
    `  ]`,
  );
  if (options?.autoNarrate) {
    sections.push(
      options.narrationVoice?.trim()
        ? `  ,"narrations": [{ "text": "Optional spoken line", "startFrame": 0, "label": "Speaker" }]`
        : `  ,"narrations": [{ "text": "Optional spoken line", "startFrame": 0, "label": "Speaker", "voice": "coral" }]`,
    );
  }
  sections.push(`}`);

  return sections.join('\n');
}

function tryParseJsonCandidate(candidate: string): unknown | null {
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

/**
 * Extracts and validates `{ explanation, compositionId?, files }` from an AI model response.
 */
export function parseAiResponse(rawText: string): ParsedAiPayload {
  const trimmed = rawText.trim();
  let parsed: unknown = tryParseJsonCandidate(trimmed);

  if (!parsed) {
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fencedMatch?.[1]) {
      parsed = tryParseJsonCandidate(fencedMatch[1].trim());
    }
  }

  if (!parsed) {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      parsed = tryParseJsonCandidate(trimmed.slice(firstBrace, lastBrace + 1));
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('AI response could not be parsed as a valid JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  const explanation =
    typeof obj.explanation === 'string' && obj.explanation.trim().length > 0
      ? obj.explanation.trim()
      : 'Applied generated Flowmotion changes.';

  const compositionId =
    typeof obj.compositionId === 'string' && obj.compositionId.trim().length > 0
      ? obj.compositionId.trim()
      : undefined;

  if (!Array.isArray(obj.files)) {
    throw new Error('AI response JSON is missing a "files" array.');
  }

  const files = obj.files.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`AI response files[${idx}] is not an object.`);
    }
    const f = item as Record<string, unknown>;
    if (typeof f.path !== 'string' || !f.path.trim()) {
      throw new Error(`AI response files[${idx}].path must be a non-empty string.`);
    }
    if (typeof f.content !== 'string') {
      throw new Error(`AI response files[${idx}].content must be a string.`);
    }
    return {
      path: f.path.trim(),
      content: f.content,
    };
  });

  const narrations = Array.isArray(obj.narrations)
    ? obj.narrations
        .map((item) => {
          if (!item || typeof item !== 'object') return null;
          const rec = item as Record<string, unknown>;
          if (typeof rec.text !== 'string' || !rec.text.trim()) return null;
          const startFrame =
            typeof rec.startFrame === 'number' && Number.isFinite(rec.startFrame)
              ? Math.max(0, Math.round(rec.startFrame))
              : 0;
          const label =
            typeof rec.label === 'string' && rec.label.trim().length > 0
              ? rec.label.trim()
              : undefined;
          const voice =
            typeof rec.voice === 'string' && rec.voice.trim().length > 0
              ? rec.voice.trim().toLowerCase()
              : undefined;
          return { text: rec.text.trim(), startFrame, label, ...(voice ? { voice } : {}) };
        })
        .filter(
          (x): x is { text: string; startFrame: number; label: string | undefined; voice?: string } =>
            x !== null,
        )
    : undefined;

  return {
    explanation,
    compositionId,
    files,
    ...(narrations && narrations.length > 0 ? { narrations } : {}),
  };
}
