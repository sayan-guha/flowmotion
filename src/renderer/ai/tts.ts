import { existsSync } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { resolveFfmpegPath, runFfmpeg } from '../ffmpeg.js';
import { sanitizeUploadFilename } from './attachments.js';
import {
  DEFAULT_VIDEO_LANGUAGE,
  getLanguageSlug,
  getLocalizedVoiceSampleText,
  normalizeVideoLanguage,
} from './languages.js';
import type {
  AiTtsCallInput,
  AiTtsCallResult,
  NewVideoThemeId,
  OpenAiTtsModel,
  OpenAiTtsVoice,
} from './types.js';

export const OPENAI_TTS_VOICES: readonly OpenAiTtsVoice[] = [
  'coral',
  'alloy',
  'ash',
  'ballad',
  'echo',
  'fable',
  'nova',
  'onyx',
  'sage',
  'shimmer',
  'verse',
];

export const OPENAI_TTS_MODELS: readonly OpenAiTtsModel[] = [
  'gpt-4o-mini-tts',
  'tts-1',
  'tts-1-hd',
];

function resolveUniqueNarrationPath(narrationDir: string, baseStem: string): {
  filename: string;
  absPath: string;
} {
  const safeStem = sanitizeUploadFilename(`${baseStem}.mp3`).replace(/\.mp3$/i, '') || 'narration';
  let candidate = `${safeStem}.mp3`;
  let counter = 2;
  while (existsSync(join(narrationDir, candidate))) {
    candidate = `${safeStem}-${counter}.mp3`;
    counter++;
  }
  return {
    filename: candidate,
    absPath: join(narrationDir, candidate),
  };
}

function parseDurationFromFfmpeg(stderr: string): number | undefined {
  const match = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return undefined;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  const secs = Number(match[3]);
  const total = hours * 3600 + mins * 60 + secs;
  return Number.isFinite(total) && total > 0 ? Number(total.toFixed(2)) : undefined;
}

async function probeAudioDuration(absPath: string): Promise<number | undefined> {
  try {
    const ffmpegPath = resolveFfmpegPath();
    const res = await runFfmpeg(ffmpegPath, ['-hide_banner', '-i', absPath], {
      allowNonZero: true,
    });
    return parseDurationFromFfmpeg(res.stderr);
  } catch {
    return undefined;
  }
}

/**
 * Generates an MP3 narration clip via OpenAI's `/v1/audio/speech` endpoint
 * and saves it under `public/narration/`.
 */
export async function generateOpenAiSpeech({
  projectRoot,
  text,
  voice: explicitVoice,
  model: explicitModel,
  speed: explicitSpeed,
  instructions,
  language,
  targetLabel,
  startFrame = 0,
  apiKey: explicitApiKey,
  baseUrl: explicitBaseUrl,
  env = process.env,
}: AiTtsCallInput): Promise<AiTtsCallResult> {
  const trimmedText = text.trim();
  if (!trimmedText) {
    throw new Error('Narration text must be non-empty.');
  }

  const apiKey = explicitApiKey?.trim() || env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'Missing OpenAI API key for Text-to-Speech. Enter an OpenAI key in the Narration panel (or AI Settings) or set OPENAI_API_KEY.',
    );
  }

  const baseUrl =
    explicitBaseUrl?.trim() || env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1';
  const voice = explicitVoice?.trim() || 'coral';
  const model = explicitModel?.trim() || 'gpt-4o-mini-tts';
  const speed =
    typeof explicitSpeed === 'number' && Number.isFinite(explicitSpeed)
      ? Math.min(4, Math.max(0.25, explicitSpeed))
      : 1;

  const payload: Record<string, unknown> = {
    model,
    voice,
    input: trimmedText,
    speed,
    response_format: 'mp3',
  };

  const resolvedLanguage = language?.trim() ? normalizeVideoLanguage(language) : undefined;
  const languageDirective =
    resolvedLanguage && resolvedLanguage !== DEFAULT_VIDEO_LANGUAGE
      ? `Speak naturally in ${resolvedLanguage} with clear, authentic pronunciation.`
      : '';
  const combinedInstructions = [languageDirective, instructions?.trim() ?? '']
    .filter(Boolean)
    .join(' ');
  if (combinedInstructions && model === 'gpt-4o-mini-tts') {
    payload.instructions = combinedInstructions;
  }

  const endpoint = `${baseUrl.replace(/\/+$/, '')}/audio/speech`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    let errBody = `${res.status} ${res.statusText}`;
    try {
      errBody = (await res.text()).slice(0, 600);
    } catch {
      // Ignore read errors
    }
    throw new Error(`OpenAI TTS API error (${res.status}): ${errBody}`);
  }

  const audioBuffer = Buffer.from(await res.arrayBuffer());
  if (audioBuffer.byteLength === 0) {
    throw new Error('OpenAI TTS returned an empty audio stream.');
  }

  const narrationDir = join(projectRoot, 'public', 'narration');
  await mkdir(narrationDir, { recursive: true });
  const labelPart = targetLabel?.trim() || trimmedText.slice(0, 28);
  const stem = `${labelPart}-f${Math.max(0, Math.round(startFrame))}`;
  const target = resolveUniqueNarrationPath(narrationDir, stem);
  await writeFile(target.absPath, audioBuffer);

  const publicPath = `narration/${target.filename}`;
  const audioUrl = `/${publicPath}`;
  const durationSeconds = await probeAudioDuration(target.absPath);

  return {
    absPath: target.absPath,
    publicPath,
    audioUrl,
    voice,
    model,
    durationSeconds,
  };
}

/**
 * Returns the short sample sentence spoken when previewing a voice (localized by language).
 */
export function getVoiceSampleText(voice: string, language?: string): string {
  return getLocalizedVoiceSampleText(voice, language);
}

const CONVERSATION_SPEAKER_VOICES: readonly OpenAiTtsVoice[] = [
  'coral',
  'ash',
  'nova',
  'onyx',
  'sage',
  'echo',
];

/**
 * Automatically chooses an appropriate OpenAI TTS voice based on the video language,
 * theme/storyboard tone, and speaker index/label so dialogues sound distinct and natural
 * without requiring the user to hand-pick a primary voice upfront.
 */
export function pickAutoNarrationVoice(options: {
  language?: string;
  theme?: NewVideoThemeId;
  tone?: string;
  label?: string;
  text?: string;
  speakerIndex?: number;
}): OpenAiTtsVoice {
  const idx = Math.max(0, Math.round(options.speakerIndex ?? 0));
  const theme = options.theme ?? 'blank';
  const langSlug = getLanguageSlug(options.language);
  const hint = `${options.tone ?? ''} ${options.label ?? ''}`.toLowerCase();

  if (theme === 'conversation' || /\b(speaker|character|host|guest|alice|bob|person)\b/.test(hint)) {
    const langOffset = langSlug === 'en' ? 0 : (langSlug.charCodeAt(0) % CONVERSATION_SPEAKER_VOICES.length);
    return CONVERSATION_SPEAKER_VOICES[(idx + langOffset) % CONVERSATION_SPEAKER_VOICES.length]!;
  }

  if (idx > 0) {
    return CONVERSATION_SPEAKER_VOICES[idx % CONVERSATION_SPEAKER_VOICES.length]!;
  }

  if (/\b(warm|friendly|casual|playful|fun|story)\b/.test(hint) || theme === 'stick') {
    return langSlug === 'en' ? 'nova' : 'coral';
  }
  if (/\b(calm|analytical|report|formal|executive|technical|news)\b/.test(hint) || theme === 'charts') {
    return 'sage';
  }
  if (/\b(bold|dramatic|cinematic|deep|serious)\b/.test(hint)) {
    return 'onyx';
  }
  if (theme === 'text-image') {
    return 'coral';
  }

  // Language-aware clear multilingual default
  if (langSlug === 'es' || langSlug === 'fr' || langSlug === 'pt' || langSlug === 'it') {
    return 'coral';
  }
  if (langSlug === 'de' || langSlug === 'ja' || langSlug === 'ko' || langSlug === 'zh') {
    return 'sage';
  }
  if (langSlug === 'hi' || langSlug === 'ar') {
    return 'alloy';
  }
  return 'coral';
}

/**
 * Validates that a voice name is one of the allowed OpenAI TTS voices and
 * resolves its project-local cache path under `.flowmotion/voice-samples/`.
 */
export function resolveVoiceSamplePath(
  projectRoot: string,
  voice: string,
  language?: string,
): { voice: OpenAiTtsVoice; absPath: string; langSlug: string } {
  const normalized = voice.trim().toLowerCase();
  const matched = OPENAI_TTS_VOICES.find((v) => v === normalized);
  if (!matched) {
    throw new Error(
      `Unsupported TTS voice "${voice}". Expected one of: ${OPENAI_TTS_VOICES.join(', ')}.`,
    );
  }
  const langSlug = getLanguageSlug(language);
  const filename = langSlug === 'en' ? `${matched}.mp3` : `${matched}-${langSlug}.mp3`;
  return {
    voice: matched,
    absPath: join(projectRoot, '.flowmotion', 'voice-samples', filename),
    langSlug,
  };
}

/**
 * Generates (or returns cached) short MP3 sample clip for previewing an OpenAI TTS voice
 * without polluting `public/narration/`.
 */
export async function generateOpenAiVoiceSample(options: {
  projectRoot: string;
  voice: string;
  language?: string;
  apiKey?: string;
  baseUrl?: string;
  env?: Record<string, string | undefined>;
}): Promise<{
  voice: OpenAiTtsVoice;
  absPath: string;
  cached: boolean;
  sampleText: string;
  language: string;
}> {
  const resolvedLanguage = normalizeVideoLanguage(options.language);
  const { voice, absPath } = resolveVoiceSamplePath(
    options.projectRoot,
    options.voice,
    resolvedLanguage,
  );
  const sampleText = getVoiceSampleText(voice, resolvedLanguage);

  if (existsSync(absPath)) {
    try {
      const info = await stat(absPath);
      if (info.size > 0) {
        return { voice, absPath, cached: true, sampleText, language: resolvedLanguage };
      }
    } catch {
      // Regenerate if stat fails
    }
  }

  const env = options.env ?? process.env;
  const apiKey = options.apiKey?.trim() || env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'Missing OpenAI API key for Voice Sample preview. Enter an OpenAI key in AI Settings / Narration or set OPENAI_API_KEY.',
    );
  }

  const baseUrl =
    options.baseUrl?.trim() || env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1';
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/audio/speech`;
  const payload: Record<string, unknown> = {
    model: 'gpt-4o-mini-tts',
    voice,
    input: sampleText,
    response_format: 'mp3',
  };
  if (resolvedLanguage !== DEFAULT_VIDEO_LANGUAGE) {
    payload.instructions = `Speak naturally in ${resolvedLanguage} with clear, authentic pronunciation.`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    let errBody = `${res.status} ${res.statusText}`;
    try {
      errBody = (await res.text()).slice(0, 600);
    } catch {
      // Ignore read errors
    }
    throw new Error(`OpenAI TTS sample error (${res.status}): ${errBody}`);
  }

  const audioBuffer = Buffer.from(await res.arrayBuffer());
  if (audioBuffer.byteLength === 0) {
    throw new Error('OpenAI TTS returned an empty voice sample stream.');
  }

  await mkdir(dirname(absPath), { recursive: true });
  await writeFile(absPath, audioBuffer);

  return { voice, absPath, cached: false, sampleText, language: resolvedLanguage };
}

function ensureFlowmotionNamedImports(code: string, needed: readonly string[]): string {
  const importRegex = /import\s*\{([\s\S]*?)\}\s*from\s*(['"])flowmotion\2\s*;?/;
  const match = code.match(importRegex);

  if (!match) {
    return `import { ${needed.join(', ')} } from 'flowmotion';\n${code}`;
  }

  const existingRaw = match[1]!;
  const existingNames = existingRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const missing = needed.filter(
    (name) => !existingNames.some((item) => item === name || item.startsWith(`${name} `) || item.endsWith(` as ${name}`)),
  );

  if (missing.length === 0) {
    return code;
  }

  const multiline = existingRaw.includes('\n');
  const updatedBlock = multiline
    ? `${existingRaw.replace(/\s*$/, '')}\n  ${missing.join(',\n  ')},\n`
    : ` ${[...existingNames, ...missing].join(', ')} `;

  return code.replace(importRegex, `import {${updatedBlock}} from 'flowmotion';`);
}

function findJsxTagEnd(
  code: string,
  openBracketIndex: number,
): { endIndex: number; selfClosing: boolean } | null {
  let i = openBracketIndex + 1;
  let braceDepth = 0;
  let quote: string | null = null;

  while (i < code.length) {
    const ch = code[i]!;
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i++;
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      i++;
      continue;
    }

    if (ch === '{') {
      braceDepth++;
      i++;
      continue;
    }

    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      i++;
      continue;
    }

    if (braceDepth === 0 && ch === '>') {
      return {
        endIndex: i,
        selfClosing: code[i - 1] === '/',
      };
    }

    i++;
  }

  return null;
}

function findJsxOpeningTagEnd(code: string, openBracketIndex: number): number {
  const tag = findJsxTagEnd(code, openBracketIndex);
  if (!tag || tag.selfClosing) return -1;
  return tag.endIndex;
}

function sanitizeNarrationLabel(label: string): string {
  return (
    label
      .replace(/[\r\n"*<>]/g, ' ')
      .replace(/\*\//g, '')
      .replace(/\[id:[^\]]*\]/g, '')
      .trim()
      .slice(0, 48) || 'Narration'
  );
}

function formatNarrationComment(label: string, startFrame: number, narrationId?: string): string {
  const safeLabel = sanitizeNarrationLabel(label);
  const idSuffix = narrationId?.trim() ? ` [id:${narrationId.trim()}]` : '';
  return `{/* flowmotion-narration: ${safeLabel} @ f${startFrame}${idSuffix} */}`;
}

/**
 * Injects a `<Sequence from={startFrame} layout="none"><Audio src={staticFile(publicPath)} /></Sequence>`
 * voiceover block into a Flowmotion composition TSX file and ensures required imports exist.
 */
export function injectNarrationAudioIntoSource(
  sourceCode: string,
  {
    publicPath,
    startFrame,
    label = 'Narration',
    narrationId,
  }: {
    publicPath: string;
    startFrame: number;
    label?: string;
    narrationId?: string;
  },
): string {
  const safeFrame = Math.max(0, Math.round(startFrame));
  const safeLabel = sanitizeNarrationLabel(label);
  const commentLine = formatNarrationComment(safeLabel, safeFrame, narrationId);

  let withImports = ensureFlowmotionNamedImports(sourceCode, [
    'Audio',
    'Sequence',
    'staticFile',
  ]);

  // Prefer injecting inside the first non-self-closing <AbsoluteFill ...> container
  let insertAfter = -1;
  const absFillRe = /<AbsoluteFill(?:\s|>)/g;
  let m: RegExpExecArray | null;
  while ((m = absFillRe.exec(withImports)) !== null) {
    const endIdx = findJsxOpeningTagEnd(withImports, m.index);
    if (endIdx !== -1) {
      insertAfter = endIdx;
      break;
    }
  }

  if (insertAfter === -1) {
    // Fall back to the first JSX opening container after `return (` or `return <`
    const returnRe = /\breturn\s*(?:\(\s*)?(<[A-Za-z_][A-Za-z0-9_.]*)/g;
    let rm: RegExpExecArray | null;
    while ((rm = returnRe.exec(withImports)) !== null) {
      const tagStart = withImports.indexOf('<', rm.index);
      const tagEnd = findJsxTagEnd(withImports, tagStart);
      if (tagEnd && !tagEnd.selfClosing) {
        insertAfter = tagEnd.endIndex;
        break;
      }
      if (tagEnd && tagEnd.selfClosing) {
        // Wrap self-closing root JSX (e.g. <ConversationSceneTemplate ... />) in <AbsoluteFill>
        withImports = ensureFlowmotionNamedImports(withImports, [
          'AbsoluteFill',
          'Audio',
          'Sequence',
          'staticFile',
        ]);
        const updatedReturnRe = /\breturn\s*(?:\(\s*)?(<[A-Za-z_][A-Za-z0-9_.]*)/g;
        let updatedRm: RegExpExecArray | null;
        while ((updatedRm = updatedReturnRe.exec(withImports)) !== null) {
          const tStart = withImports.indexOf('<', updatedRm.index);
          const tEnd = findJsxTagEnd(withImports, tStart);
          if (tEnd && tEnd.selfClosing) {
            const lineStart = withImports.lastIndexOf('\n', updatedRm.index) + 1;
            const retIndent = (withImports.slice(lineStart, updatedRm.index).match(/^(\s*)/) ?? ['', '  '])[1];
            const innerIndent = `${retIndent}  `;
            const childIndent = `${innerIndent}  `;
            const elementCode = withImports.slice(tStart, tEnd.endIndex + 1);
            const indentedElement = elementCode
              .split('\n')
              .map((line) => (line.trim() ? `  ${line}` : line))
              .join('\n');
            const snippet =
              `\n${childIndent}${commentLine}\n` +
              `${childIndent}<Sequence from={${safeFrame}} layout="none" name=${JSON.stringify(`Narration: ${safeLabel}`)}>\n` +
              `${childIndent}  <Audio src={staticFile(${JSON.stringify(publicPath)})} />\n` +
              `${childIndent}</Sequence>`;

            // Check if the original return had parentheses `return (`
            const afterTag = withImports.slice(tEnd.endIndex + 1);
            const hasClosingParen =
              withImports.slice(updatedRm.index, tStart).includes('(') &&
              /^\s*\)/.test(afterTag);

            if (hasClosingParen) {
              const replacement =
                `<AbsoluteFill>\n${childIndent}${indentedElement.trimStart()}${snippet}\n${innerIndent}</AbsoluteFill>`;
              return `${withImports.slice(0, tStart)}${replacement}${withImports.slice(tEnd.endIndex + 1)}`;
            }
            const wrappedReturn =
              `return (\n${innerIndent}<AbsoluteFill>\n${childIndent}${indentedElement.trimStart()}${snippet}\n${innerIndent}</AbsoluteFill>\n${retIndent})`;
            return `${withImports.slice(0, updatedRm.index)}${wrappedReturn}${withImports.slice(tEnd.endIndex + 1)}`;
          }
        }
      }
    }
  }

  if (insertAfter === -1) {
    throw new Error(
      'Could not locate a JSX container (<AbsoluteFill> or return root element) to insert the narration <Audio> track.',
    );
  }

  const lineStart = withImports.lastIndexOf('\n', insertAfter) + 1;
  const baseIndentMatch = withImports.slice(lineStart, insertAfter).match(/^(\s*)/);
  const indent = `${baseIndentMatch ? baseIndentMatch[1] : ''}  `;

  const snippet =
    `\n${indent}${commentLine}\n` +
    `${indent}<Sequence from={${safeFrame}} layout="none" name=${JSON.stringify(`Narration: ${safeLabel}`)}>\n` +
    `${indent}  <Audio src={staticFile(${JSON.stringify(publicPath)})} />\n` +
    `${indent}</Sequence>`;

  return `${withImports.slice(0, insertAfter + 1)}${snippet}${withImports.slice(insertAfter + 1)}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findNarrationBlockRange(
  sourceCode: string,
  narrationId: string,
  publicPath: string,
): { start: number; end: number; indent: string } | null {
  if (narrationId.trim()) {
    const idRe = new RegExp(
      `([ \\t]*)\\{/\\*[^\\n]*\\[id:${escapeRegExp(narrationId.trim())}\\][^\\n]*\\*/\\}\\r?\\n[ \\t]*<Sequence\\b[^>]*>[\\s\\S]*?<\\/Sequence>`,
    );
    const idMatch = idRe.exec(sourceCode);
    if (idMatch && idMatch.index !== undefined) {
      return {
        start: idMatch.index,
        end: idMatch.index + idMatch[0].length,
        indent: idMatch[1] ?? '      ',
      };
    }
  }

  if (publicPath.trim()) {
    const escapedPath = escapeRegExp(publicPath.trim());
    const pathRe = new RegExp(
      `([ \\t]*)(?:\\{/\\*\\s*flowmotion-narration:[^\\n]*\\*/\\}\\r?\\n[ \\t]*)?<Sequence\\b[^>]*>\\s*<Audio\\s+[^>]*staticFile\\(\\s*['"]${escapedPath}['"]\\s*\\)[^>]*/>\\s*<\\/Sequence>`,
    );
    const pathMatch = pathRe.exec(sourceCode);
    if (pathMatch && pathMatch.index !== undefined) {
      return {
        start: pathMatch.index,
        end: pathMatch.index + pathMatch[0].length,
        indent: pathMatch[1] ?? '      ',
      };
    }
  }

  return null;
}

/**
 * Updates an existing injected narration `<Sequence><Audio /></Sequence>` block in-place
 * (start frame, label comment, and/or audio file path).
 */
export function updateNarrationInSource(
  sourceCode: string,
  options: {
    narrationId: string;
    oldPublicPath: string;
    newPublicPath: string;
    newStartFrame: number;
    newLabel: string;
  },
): string | null {
  const match = findNarrationBlockRange(sourceCode, options.narrationId, options.oldPublicPath);
  if (!match) {
    return null;
  }

  const safeFrame = Math.max(0, Math.round(options.newStartFrame));
  const safeLabel = sanitizeNarrationLabel(options.newLabel);
  const commentLine = formatNarrationComment(safeLabel, safeFrame, options.narrationId);
  const replacement =
    `${match.indent}${commentLine}\n` +
    `${match.indent}<Sequence from={${safeFrame}} layout="none" name=${JSON.stringify(`Narration: ${safeLabel}`)}>\n` +
    `${match.indent}  <Audio src={staticFile(${JSON.stringify(options.newPublicPath)})} />\n` +
    `${match.indent}</Sequence>`;

  return `${sourceCode.slice(0, match.start)}${replacement}${sourceCode.slice(match.end)}`;
}

/**
 * Removes an injected narration `<Sequence><Audio /></Sequence>` block cleanly from TSX source.
 */
export function removeNarrationFromSource(
  sourceCode: string,
  options: {
    narrationId: string;
    publicPath: string;
  },
): string | null {
  const match = findNarrationBlockRange(sourceCode, options.narrationId, options.publicPath);
  if (!match) {
    return null;
  }

  let before = sourceCode.slice(0, match.start);
  let after = sourceCode.slice(match.end);
  if (after.startsWith('\r\n')) {
    after = after.slice(2);
  } else if (after.startsWith('\n')) {
    after = after.slice(1);
  } else if (before.endsWith('\r\n')) {
    before = before.slice(0, -2);
  } else if (before.endsWith('\n')) {
    before = before.slice(0, -1);
  }

  return `${before}${after}`;
}

function extractBalancedDelimited(
  code: string,
  openIndex: number,
  openChar: '[' | '{',
  closeChar: ']' | '}',
): { inner: string; endIndex: number } | null {
  if (code[openIndex] !== openChar) return null;
  let depth = 0;
  let quote: string | null = null;

  for (let i = openIndex; i < code.length; i++) {
    const ch = code[i]!;
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === openChar) {
      depth++;
    } else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return { inner: code.slice(openIndex + 1, i), endIndex: i };
      }
    }
  }
  return null;
}

function splitTopLevelObjectLiterals(arrayInner: string): string[] {
  const results: string[] = [];
  let braceDepth = 0;
  let quote: string | null = null;
  let objStart = -1;

  for (let i = 0; i < arrayInner.length; i++) {
    const ch = arrayInner[i]!;
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '{') {
      if (braceDepth === 0) objStart = i;
      braceDepth++;
    } else if (ch === '}') {
      braceDepth--;
      if (braceDepth === 0 && objStart !== -1) {
        results.push(arrayInner.slice(objStart, i + 1));
        objStart = -1;
      }
    }
  }

  return results;
}

function readStringProp(objectText: string, propName: string): string | undefined {
  const re = new RegExp(
    `(?:^|[,{\\s])${propName}\\s*:\\s*(?:'((?:\\\\.|[^'\\\\])*)'|"((?:\\\\.|[^"\\\\])*)"|\`((?:\\\\.|[^\`\\\\])*)\`)`,
  );
  const m = re.exec(objectText);
  if (!m) return undefined;
  const raw = m[1] ?? m[2] ?? m[3] ?? '';
  return raw.replace(/\\n/g, ' ').replace(/\\(['"`\\])/g, '$1').trim();
}

function readNumberProp(objectText: string, propName: string): number | undefined {
  const re = new RegExp(`(?:^|[,{\\s])${propName}\\s*:\\s*(\\d+(?:\\.\\d+)?)`);
  const m = re.exec(objectText);
  if (!m) return undefined;
  const num = Number(m[1]);
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : undefined;
}

function readStringArrayProp(objectText: string, propName: string): string[] {
  const keyRe = new RegExp(`(?:^|[,{\\s])${propName}\\s*:\\s*\\[`);
  const keyMatch = keyRe.exec(objectText);
  if (!keyMatch) return [];
  const openIdx = objectText.indexOf('[', keyMatch.index);
  const balanced = extractBalancedDelimited(objectText, openIdx, '[', ']');
  if (!balanced) return [];
  const items: string[] = [];
  const itemRe = /'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"/g;
  let m: RegExpExecArray | null;
  while ((m = itemRe.exec(balanced.inner)) !== null) {
    const val = (m[1] ?? m[2] ?? '').replace(/\\(['"\\])/g, '$1').trim();
    if (val) items.push(val);
  }
  return items;
}

/**
 * Extracts spoken narrative and dialogue segments (with frame offsets) deterministically
 * from a Flowmotion TSX composition (used for themed starters and AI auto-narration fallback).
 */
export function extractNarrativeSegmentsFromTsx(
  sourceCode: string,
  fps = 30,
): Array<{ text: string; startFrame: number; label: string }> {
  const segments: Array<{ text: string; startFrame: number; label: string }> = [];
  const defaultSceneFrames = Math.max(30, Math.round(fps * 2));

  // 1. ConversationSceneTemplate `dialogue={[ ... ]}`
  const lineDurMatch = sourceCode.match(/lineDurationFrames\s*=\s*\{?\s*(\d+)\s*\}?/);
  const defaultLineDuration = lineDurMatch ? Math.max(15, Number(lineDurMatch[1])) : 54;
  const dialogueRe = /\bdialogue\s*(?:=\s*\{|\s*:)\s*\[/g;
  let dm: RegExpExecArray | null;
  while ((dm = dialogueRe.exec(sourceCode)) !== null) {
    const openIdx = sourceCode.indexOf('[', dm.index);
    const balanced = extractBalancedDelimited(sourceCode, openIdx, '[', ']');
    if (!balanced) continue;
    let cursor = 8;
    for (const obj of splitTopLevelObjectLiterals(balanced.inner)) {
      const text = readStringProp(obj, 'text');
      const speaker = readStringProp(obj, 'speakerId') || 'Dialogue';
      const explicitStart = readNumberProp(obj, 'startFrame');
      const dur = readNumberProp(obj, 'durationInFrames') ?? defaultLineDuration;
      const startFrame = explicitStart ?? cursor;
      if (text) {
        segments.push({ text, startFrame, label: speaker });
      }
      cursor = startFrame + dur;
    }
  }

  // 2. Speech-bubble `beats = [ { start, who, lines: [...] } ]`
  const beatsRe = /\bbeats\b[^=:\n]*(?:=|:)\s*\[/g;
  let bm: RegExpExecArray | null;
  while ((bm = beatsRe.exec(sourceCode)) !== null) {
    const openIdx = sourceCode.indexOf('[', bm.index);
    const balanced = extractBalancedDelimited(sourceCode, openIdx, '[', ']');
    if (!balanced) continue;
    for (const obj of splitTopLevelObjectLiterals(balanced.inner)) {
      const start = readNumberProp(obj, 'start');
      const lines = readStringArrayProp(obj, 'lines');
      const singleText = readStringProp(obj, 'text');
      const combined = lines.length > 0 ? lines.join(' ') : singleText;
      const who = readStringProp(obj, 'who') || readStringProp(obj, 'speaker') || 'Dialogue';
      if (combined && start !== undefined) {
        segments.push({ text: combined, startFrame: start, label: who });
      }
    }
  }

  // 3. StickStoryTemplate `scenes={[ ... ]}`
  const scenesRe = /\bscenes\s*(?:=\s*\{|\s*:)\s*\[/g;
  let sm: RegExpExecArray | null;
  while ((sm = scenesRe.exec(sourceCode)) !== null) {
    const openIdx = sourceCode.indexOf('[', sm.index);
    const balanced = extractBalancedDelimited(sourceCode, openIdx, '[', ']');
    if (!balanced) continue;
    let cursor = 0;
    for (const obj of splitTopLevelObjectLiterals(balanced.inner)) {
      const caption = readStringProp(obj, 'caption');
      const dur = readNumberProp(obj, 'durationInFrames') ?? defaultSceneFrames;
      if (caption) {
        segments.push({ text: caption, startFrame: cursor, label: caption.slice(0, 28) });
      }
      cursor += dur;
    }
  }

  // 4. TextImageSlideshowTemplate `slides={[ ... ]}`
  const slidesRe = /\bslides\s*(?:=\s*\{|\s*:)\s*\[/g;
  let slm: RegExpExecArray | null;
  while ((slm = slidesRe.exec(sourceCode)) !== null) {
    const openIdx = sourceCode.indexOf('[', slm.index);
    const balanced = extractBalancedDelimited(sourceCode, openIdx, '[', ']');
    if (!balanced) continue;
    let cursor = 0;
    for (const obj of splitTopLevelObjectLiterals(balanced.inner)) {
      const headline = readStringProp(obj, 'headline');
      const dur = readNumberProp(obj, 'durationInFrames') ?? defaultSceneFrames;
      if (headline) {
        segments.push({ text: headline, startFrame: cursor, label: headline.slice(0, 28) });
      }
      cursor += dur;
    }
  }

  // 5. Standalone <SpeechBubble ... text="..." /> JSX elements if none matched above
  if (segments.length === 0) {
    const bubbleRe = /<SpeechBubble\b[^>]*\btext\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>/g;
    let bbm: RegExpExecArray | null;
    let idx = 0;
    while ((bbm = bubbleRe.exec(sourceCode)) !== null) {
      const text = (bbm[1] ?? bbm[2] ?? '').trim();
      if (text) {
        segments.push({
          text,
          startFrame: idx * defaultSceneFrames,
          label: `Speech ${idx + 1}`,
        });
        idx++;
      }
    }
  }

  // Deduplicate and cap at 12 clips
  const seen = new Set<string>();
  const deduped: Array<{ text: string; startFrame: number; label: string }> = [];
  for (const item of segments) {
    const norm = `${item.startFrame}:${item.text.trim().toLowerCase()}`;
    if (!item.text.trim() || seen.has(norm)) continue;
    seen.add(norm);
    deduped.push({
      text: item.text.trim(),
      startFrame: Math.max(0, Math.round(item.startFrame)),
      label: item.label.trim() || 'Narration',
    });
    if (deduped.length >= 12) break;
  }

  return deduped;
}
