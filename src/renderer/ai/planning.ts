import { buildLanguageSystemSection } from './languages.js';
import { buildThemeSystemSection } from './theme-specs.js';
import type {
  AiClarifyingQuestion,
  NewVideoThemeId,
  ProjectContext,
  StoryboardScene,
  VideoStoryboard,
} from './types.js';

function tryParseJsonCandidate(candidate: string): unknown | null {
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

function extractJsonObjectFromText(rawText: string): Record<string, unknown> | null {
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
    return null;
  }
  return parsed as Record<string, unknown>;
}

/**
 * Builds the system prompt for Stage 1 (asking concise clarifying questions
 * before drafting the video storyboard and code).
 */
export function buildQuestionsSystemPrompt(
  context: ProjectContext,
  options?: {
    theme?: NewVideoThemeId;
    strictTheme?: boolean;
    language?: string;
    autoNarrate?: boolean;
  },
): string {
  const themeLabel = options?.theme && options.theme !== 'blank' ? options.theme : 'blank / custom';
  const sections: string[] = [
    `You are Flowmotion AI, a collaborative creative director inside Flowmotion Studio.`,
    `The user just described a video they want to create or improve. Before writing code or drafting a full script, ask **3 to 5 concise, high-impact clarifying questions** that will help you build a dramatically better video.`,
    '',
    `## Guidelines for Questions`,
    `- Focus on what the user did NOT already specify: target audience, key message/takeaway, pacing or total length, visual mood/palette, specific scenes or characters/speakers, and voiceover vs on-screen text emphasis.`,
    `- Never ask about details the user already stated in their prompt or attached guides.`,
    `- Include 2 to 4 short clickable suggestion chips per question when helpful.`,
    `- Keep each question crisp and quick to answer.`,
    '',
    `## Video Context`,
    `- Selected Theme: ${themeLabel}${options?.theme && options.theme !== 'blank' ? (options.strictTheme !== false ? ' (strict enforcement)' : ' (flexible)') : ''}`,
    `- Target Language: ${options?.language || 'English'} (write all questions, placeholders, and suggestions in this language if appropriate, or clearly aligned with the user prompt)`,
    `- Auto-Narration: ${options?.autoNarrate ? 'Enabled (ask about spoken dialogue / tone if helpful)' : 'Disabled'}`,
    `- Existing compositions: ${context.compositionFiles.length ? context.compositionFiles.join(', ') : '(none)'}`,
    `- Public assets: ${context.publicAssets.length ? context.publicAssets.join(', ') : '(none)'}`,
    '',
    `## Required JSON Output Format`,
    `Respond ONLY with a single valid JSON object matching this schema (no markdown commentary outside JSON):`,
    `{`,
    `  "message": "Short friendly intro introducing your clarifying questions.",`,
    `  "questions": [`,
    `    {`,
    `      "id": "q1",`,
    `      "question": "Short clarifying question?",`,
    `      "placeholder": "e.g., concise example answer",`,
    `      "suggestions": ["Option A", "Option B", "Option C"]`,
    `    }`,
    `  ]`,
    `}`,
  ];

  return sections.join('\n');
}

/**
 * Builds the system prompt for Stage 2 (generating or revising a structured
 * scene-by-scene storyboard & script).
 */
export function buildStoryboardSystemPrompt(
  context: ProjectContext,
  options?: {
    theme?: NewVideoThemeId;
    strictTheme?: boolean;
    language?: string;
    autoNarrate?: boolean;
    narrationVoice?: string;
    existingStoryboard?: VideoStoryboard;
  },
): string {
  const sections: string[] = [
    `You are Flowmotion AI, an expert video director and scriptwriter inside Flowmotion Studio.`,
    `Using the user's request, answers to clarifying questions, and any attached material, draft a concrete **3 to 6 scene Storyboard & Script** that can be reviewed or edited before generating React video code.`,
    '',
    `## Storyboard Design Rules`,
    `- Design crisp, deterministically animatable scenes suitable for Flowmotion React compositions (at 30 fps).`,
    `- Specify clear visual choreography, concise on-screen text, and spoken narration/dialogue (if applicable) for every scene.`,
    `- Keep scene durations realistic (typically 3 to 6 seconds each). Keep \`totalDurationSeconds\` for a single clip at or below 300 seconds.`,
    `- Existing compositions: ${context.compositionFiles.length ? context.compositionFiles.join(', ') : '(none)'}`,
    `- Public assets (available via staticFile): ${context.publicAssets.length ? context.publicAssets.join(', ') : '(none)'}`,
  ];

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
        `## Auto-Narration Active (Voice: "${voiceName}")`,
        `- Fill each scene's "narration" field with crisp, natural spoken voiceover or character dialogue ready for OpenAI TTS synthesis.`,
      );
    } else {
      sections.push(
        '',
        `## Auto-Narration Active (Automatic Voice Selection)`,
        `- Fill each scene's "narration" field with crisp, natural spoken voiceover or character dialogue ready for OpenAI TTS synthesis.`,
        `- Flowmotion will automatically pick appropriate OpenAI TTS voices based on the storyboard's tone, speakers/characters, and target language.`,
      );
    }
  }

  if (options?.existingStoryboard) {
    sections.push(
      '',
      `## Current Storyboard to Revise`,
      '```json',
      JSON.stringify(options.existingStoryboard, null, 2),
      '```',
      `Update or refine this storyboard according to the user's latest feedback while preserving anything they didn't ask to change.`,
    );
  }

  sections.push(
    '',
    `## Required JSON Output Format`,
    `Respond ONLY with a single valid JSON object matching this exact schema (no markdown commentary outside JSON):`,
    `{`,
    `  "message": "Short summary of the storyboard inviting the user to click Continue or Edit.",`,
    `  "storyboard": {`,
    `    "title": "Concise Video Title",`,
    `    "summary": "1-2 sentence concept overview",`,
    `    "tone": "e.g., Upbeat & Modern",`,
    `    "targetAudience": "e.g., Product teams",`,
    `    "totalDurationSeconds": 15,`,
    `    "scenes": [`,
    `      {`,
    `        "id": "scene-1",`,
    `        "sceneNumber": 1,`,
    `        "title": "Hook",`,
    `        "durationSeconds": 4,`,
    `        "visuals": "Concrete visual composition, animation motion, and theme primitives",`,
    `        "onScreenText": "Headline or speech bubble text in target language",`,
    `        "narration": "Spoken voiceover or dialogue line in target language",`,
    `        "notes": "Transition, pacing, or color accents"`,
    `      }`,
    `    ]`,
    `  }`,
    `}`,
  );

  return sections.join('\n');
}

/**
 * Normalizes a partial storyboard into a complete, strictly numbered `VideoStoryboard`.
 */
export function normalizeStoryboard(
  raw: Partial<VideoStoryboard>,
  defaults?: { theme?: NewVideoThemeId; language?: string },
): VideoStoryboard {
  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  const normalizedScenes: StoryboardScene[] =
    rawScenes.length > 0
      ? rawScenes.map((scene, idx) => {
          const s = (scene ?? {}) as Partial<StoryboardScene>;
          const rawDur = Number(s.durationSeconds);
          const durationSeconds =
            Number.isFinite(rawDur) && rawDur > 0
              ? Number(Math.min(120, Math.max(0.5, rawDur)).toFixed(1))
              : 4;
          return {
            id:
              typeof s.id === 'string' && s.id.trim().length > 0
                ? s.id.trim()
                : `scene-${idx + 1}`,
            sceneNumber: idx + 1,
            title:
              typeof s.title === 'string' && s.title.trim().length > 0
                ? s.title.trim()
                : `Scene ${idx + 1}`,
            durationSeconds,
            visuals: typeof s.visuals === 'string' ? s.visuals.trim() : '',
            onScreenText: typeof s.onScreenText === 'string' ? s.onScreenText.trim() : '',
            narration: typeof s.narration === 'string' ? s.narration.trim() : '',
            ...(typeof s.notes === 'string' && s.notes.trim().length > 0
              ? { notes: s.notes.trim() }
              : {}),
          };
        })
      : [
          {
            id: 'scene-1',
            sceneNumber: 1,
            title: 'Opening Scene',
            durationSeconds: 4,
            visuals: 'Clean animated intro scene.',
            onScreenText: 'Welcome',
            narration: '',
          },
        ];

  let sumDuration = normalizedScenes.reduce((acc, sc) => acc + sc.durationSeconds, 0);
  if (sumDuration > 300) {
    const scale = 300 / sumDuration;
    for (const sc of normalizedScenes) {
      sc.durationSeconds = Number(Math.max(0.5, sc.durationSeconds * scale).toFixed(1));
    }
    sumDuration = Math.min(
      300,
      normalizedScenes.reduce((acc, sc) => acc + sc.durationSeconds, 0),
    );
  }
  const totalDurationSeconds = Math.min(300, Math.max(1, Number(sumDuration.toFixed(1))));

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim().length > 0
        ? raw.id.trim()
        : `sb-${Date.now().toString(36)}`,
    title:
      typeof raw.title === 'string' && raw.title.trim().length > 0
        ? raw.title.trim()
        : 'Video Storyboard',
    summary:
      typeof raw.summary === 'string' && raw.summary.trim().length > 0
        ? raw.summary.trim()
        : 'Scene-by-scene visual plan and script.',
    tone:
      typeof raw.tone === 'string' && raw.tone.trim().length > 0
        ? raw.tone.trim()
        : 'Clear & Engaging',
    ...(typeof raw.targetAudience === 'string' && raw.targetAudience.trim().length > 0
      ? { targetAudience: raw.targetAudience.trim() }
      : {}),
    totalDurationSeconds,
    ...(raw.theme ?? defaults?.theme ? { theme: raw.theme ?? defaults?.theme } : {}),
    ...(raw.language ?? defaults?.language ? { language: raw.language ?? defaults?.language } : {}),
    scenes: normalizedScenes,
  };
}

/**
 * Parses Stage 1 clarifying questions JSON from the AI response.
 * Returns `null` if the AI returned `{ files: [...] }` directly so callers can
 * fall through seamlessly to code generation.
 */
export function parseQuestionsResponse(
  rawText: string,
): { message: string; questions: AiClarifyingQuestion[] } | null {
  const obj = extractJsonObjectFromText(rawText);
  if (!obj) {
    throw new Error('AI questions response could not be parsed as a valid JSON object.');
  }

  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
  if (rawQuestions.length === 0 && Array.isArray(obj.files)) {
    return null;
  }

  const questions: AiClarifyingQuestion[] = rawQuestions
    .map((item, idx): AiClarifyingQuestion | null => {
      if (typeof item === 'string' && item.trim().length > 0) {
        return {
          id: `q${idx + 1}`,
          question: item.trim(),
        };
      }
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const qText =
        typeof rec.question === 'string' && rec.question.trim().length > 0
          ? rec.question.trim()
          : '';
      if (!qText) return null;
      const suggestions = Array.isArray(rec.suggestions)
        ? rec.suggestions
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim())
        : undefined;
      return {
        id:
          typeof rec.id === 'string' && rec.id.trim().length > 0
            ? rec.id.trim()
            : `q${idx + 1}`,
        question: qText,
        ...(typeof rec.placeholder === 'string' && rec.placeholder.trim().length > 0
          ? { placeholder: rec.placeholder.trim() }
          : {}),
        ...(suggestions && suggestions.length > 0 ? { suggestions } : {}),
      };
    })
    .filter((q): q is AiClarifyingQuestion => q !== null);

  if (questions.length === 0) {
    throw new Error('AI questions response did not contain any valid clarifying questions.');
  }

  const message =
    typeof obj.message === 'string' && obj.message.trim().length > 0
      ? obj.message.trim()
      : typeof obj.explanation === 'string' && obj.explanation.trim().length > 0
        ? obj.explanation.trim()
        : 'Before I draft the storyboard and script, could you answer a few quick questions?';

  return { message, questions };
}

/**
 * Parses Stage 2 storyboard & script JSON from the AI response.
 * Returns `null` if the AI returned `{ files: [...] }` directly so callers can
 * fall through seamlessly to code generation.
 */
export function parseStoryboardResponse(
  rawText: string,
  defaults?: { theme?: NewVideoThemeId; language?: string },
): { message: string; storyboard: VideoStoryboard } | null {
  const obj = extractJsonObjectFromText(rawText);
  if (!obj) {
    throw new Error('AI storyboard response could not be parsed as a valid JSON object.');
  }

  const rawSb =
    obj.storyboard && typeof obj.storyboard === 'object' && !Array.isArray(obj.storyboard)
      ? (obj.storyboard as Partial<VideoStoryboard>)
      : Array.isArray(obj.scenes)
        ? (obj as Partial<VideoStoryboard>)
        : null;

  const hasValidScenes = Boolean(rawSb && Array.isArray(rawSb.scenes) && rawSb.scenes.length > 0);
  if (!hasValidScenes && Array.isArray(obj.files)) {
    return null;
  }
  if (!rawSb || !hasValidScenes) {
    throw new Error('AI storyboard response is missing a "storyboard.scenes" array.');
  }

  const storyboard = normalizeStoryboard(rawSb, defaults);
  const message =
    typeof obj.message === 'string' && obj.message.trim().length > 0
      ? obj.message.trim()
      : typeof obj.explanation === 'string' && obj.explanation.trim().length > 0
        ? obj.explanation.trim()
        : `Drafted storyboard "${storyboard.title}" (${storyboard.scenes.length} scenes, ~${storyboard.totalDurationSeconds}s). Review it below, click Edit to make changes, or click Continue to generate the video.`;

  return { message, storyboard };
}

/**
 * Formats an approved/edited storyboard into an explicit frame-timed section for code generation.
 */
export function formatStoryboardForCodegenPrompt(
  storyboard: VideoStoryboard,
  fps = 30,
): string {
  const safeFps = Math.max(1, fps);
  const totalFrames = Math.max(30, Math.round(storyboard.totalDurationSeconds * safeFps));

  const lines: string[] = [
    '',
    '## APPROVED STORYBOARD & SCRIPT (FOLLOW FAITHFULLY)',
    `- Title: ${storyboard.title}`,
    `- Concept: ${storyboard.summary}`,
    `- Tone/Style: ${storyboard.tone}`,
    storyboard.targetAudience ? `- Target Audience: ${storyboard.targetAudience}` : null,
    `- Total Target Duration: ${storyboard.totalDurationSeconds}s (${totalFrames} frames at ${safeFps} fps — set <Composition durationInFrames={${totalFrames}} /> accordingly)`,
    '',
    '### Scene Breakdown:',
  ].filter((line): line is string => line !== null);

  let cursorFrame = 0;
  for (const scene of storyboard.scenes) {
    const durFrames = Math.max(15, Math.round(scene.durationSeconds * safeFps));
    const startFrame = cursorFrame;
    const endFrame = startFrame + durFrames;
    cursorFrame = endFrame;

    lines.push(
      `${scene.sceneNumber}. **${scene.title}** — ${scene.durationSeconds}s (frames ${startFrame}–${endFrame}, durationInFrames: ${durFrames})`,
    );
    if (scene.visuals) {
      lines.push(`   - Visuals & Motion: ${scene.visuals}`);
    }
    if (scene.onScreenText) {
      lines.push(`   - On-Screen Text / Dialogue Bubble: ${scene.onScreenText}`);
    }
    if (scene.narration) {
      lines.push(`   - Spoken Script / Narration: ${scene.narration}`);
    }
    if (scene.notes) {
      lines.push(`   - Direction Notes: ${scene.notes}`);
    }
  }

  lines.push(
    '',
    'Implement EVERY scene in order with matching timing, on-screen copy, and spoken dialogue/narration. If Auto-Narration is active, align each item in "narrations" with the scene startFrame above.',
  );

  return lines.join('\n');
}
