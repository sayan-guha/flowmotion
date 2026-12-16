export const DEFAULT_NARRATION_GAP_SECONDS = 0.2;

export interface NarrationClipInput {
  id?: string;
  text: string;
  label?: string;
  requestedStartFrame: number;
  durationSeconds?: number;
}

export interface ScheduledNarrationTiming {
  id?: string;
  index: number;
  text: string;
  label: string;
  requestedStartFrame: number;
  startFrame: number;
  durationFrames: number;
  slotDurationFrames: number;
  endFrame: number;
  shifted: boolean;
}

/**
 * Estimates voiceover clip length in frames from measured audio duration (seconds),
 * falling back to an approximate speaking rate (~13 chars/sec) when duration metadata is absent.
 */
export function estimateNarrationDurationFrames({
  durationSeconds,
  text,
  fps = 30,
}: {
  durationSeconds?: number;
  text: string;
  fps?: number;
}): number {
  const safeFps = Math.max(1, fps);
  if (
    typeof durationSeconds === 'number' &&
    Number.isFinite(durationSeconds) &&
    durationSeconds > 0
  ) {
    return Math.max(12, Math.ceil(durationSeconds * safeFps));
  }
  const len = text.trim().length;
  return Math.max(30, Math.ceil((len / 13) * safeFps));
}

/**
 * Resolves a chronological, strictly non-overlapping narration timeline so each clip
 * starts after the previous clip finishes plus a brief pause (`gapFrames`).
 */
export function scheduleNonOverlappingNarrations(
  clips: ReadonlyArray<NarrationClipInput>,
  options?: { fps?: number; gapFrames?: number },
): {
  items: ScheduledNarrationTiming[];
  requiredTotalFrames: number;
  adjusted: boolean;
} {
  const fps = Math.max(1, options?.fps ?? 30);
  const gapFrames =
    options?.gapFrames ?? Math.max(4, Math.round(fps * DEFAULT_NARRATION_GAP_SECONDS));

  const indexed = clips.map((clip, index) => ({
    ...clip,
    index,
    requestedStartFrame: Math.max(0, Math.round(clip.requestedStartFrame)),
  }));
  indexed.sort((a, b) =>
    a.requestedStartFrame !== b.requestedStartFrame
      ? a.requestedStartFrame - b.requestedStartFrame
      : a.index - b.index,
  );

  const items: ScheduledNarrationTiming[] = [];
  let minNextStart = 0;
  let adjusted = false;

  for (let i = 0; i < indexed.length; i++) {
    const clip = indexed[i]!;
    const durationFrames = estimateNarrationDurationFrames({
      durationSeconds: clip.durationSeconds,
      text: clip.text,
      fps,
    });
    const startFrame =
      i === 0 ? clip.requestedStartFrame : Math.max(clip.requestedStartFrame, minNextStart);
    const endFrame = startFrame + durationFrames;
    const shifted = startFrame !== clip.requestedStartFrame;
    if (shifted) {
      adjusted = true;
    }

    items.push({
      ...(clip.id ? { id: clip.id } : {}),
      index: clip.index,
      text: clip.text.trim(),
      label: clip.label?.trim() || clip.text.trim().slice(0, 32),
      requestedStartFrame: clip.requestedStartFrame,
      startFrame,
      durationFrames,
      slotDurationFrames: durationFrames + gapFrames,
      endFrame,
      shifted,
    });

    minNextStart = endFrame + gapFrames;
  }

  for (let i = 0; i < items.length; i++) {
    const cur = items[i]!;
    const next = items[i + 1];
    const minSlot = cur.durationFrames + gapFrames;
    cur.slotDurationFrames = next
      ? Math.max(minSlot, next.startFrame - cur.startFrame)
      : minSlot;
  }

  const tailPadFrames = Math.round(fps * 0.5);
  const requiredTotalFrames =
    items.length > 0 ? items[items.length - 1]!.endFrame + tailPadFrames : 0;

  return { items, requiredTotalFrames, adjusted };
}

function normalizeTextKey(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

function extractBalancedDelimitedRange(
  code: string,
  openIndex: number,
  openChar: '[' | '{',
  closeChar: ']' | '}',
): { start: number; end: number; inner: string } | null {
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
      if (ch === quote) quote = null;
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
        return { start: openIndex + 1, end: i, inner: code.slice(openIndex + 1, i) };
      }
    }
  }
  return null;
}

interface ObjectLiteralSlice {
  relStart: number;
  relEnd: number;
  text: string;
}

function splitTopLevelObjectSlices(arrayInner: string): ObjectLiteralSlice[] {
  const results: ObjectLiteralSlice[] = [];
  let depth = 0;
  let quote: string | null = null;
  let objStart = -1;

  for (let i = 0; i < arrayInner.length; i++) {
    const ch = arrayInner[i]!;
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '{') {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && objStart !== -1) {
        results.push({
          relStart: objStart,
          relEnd: i + 1,
          text: arrayInner.slice(objStart, i + 1),
        });
        objStart = -1;
      }
    }
  }

  return results;
}

function readObjectStringField(objectText: string, propName: string): string | undefined {
  const re = new RegExp(
    `(?:^|[,{\\s])${propName}\\s*:\\s*(?:'((?:\\\\.|[^'\\\\])*)'|"((?:\\\\.|[^"\\\\])*)"|\`((?:\\\\.|[^\`\\\\])*)\`)`,
  );
  const m = re.exec(objectText);
  if (!m) return undefined;
  const raw = m[1] ?? m[2] ?? m[3] ?? '';
  return raw.replace(/\\n/g, ' ').replace(/\\(['"`\\])/g, '$1').trim();
}

function readObjectNumberField(objectText: string, propName: string): number | undefined {
  const re = new RegExp(`(?:^|[,{\\s])${propName}\\s*:\\s*(\\d+(?:\\.\\d+)?)`);
  const m = re.exec(objectText);
  if (!m) return undefined;
  const n = Number(m[1]);
  return Number.isFinite(n) ? Math.round(n) : undefined;
}

function readObjectStringArrayField(objectText: string, propName: string): string[] {
  const keyRe = new RegExp(`(?:^|[,{\\s])${propName}\\s*:\\s*\\[`);
  const keyMatch = keyRe.exec(objectText);
  if (!keyMatch) return [];
  const openIdx = objectText.indexOf('[', keyMatch.index);
  const balanced = extractBalancedDelimitedRange(objectText, openIdx, '[', ']');
  if (!balanced) return [];
  const items: string[] = [];
  const strRe = /'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"/g;
  let m: RegExpExecArray | null;
  while ((m = strRe.exec(balanced.inner)) !== null) {
    const val = (m[1] ?? m[2] ?? '').replace(/\\(['"\\])/g, '$1').trim();
    if (val) items.push(val);
  }
  return items;
}

function upsertNumberPropInObjectLiteral(
  objectText: string,
  propName: string,
  value: number,
): string {
  const safeVal = Math.max(0, Math.round(value));
  const existingRe = new RegExp(`(^|[,{\\s])(${propName}\\s*:\\s*)(\\d+)`);
  if (existingRe.test(objectText)) {
    return objectText.replace(existingRe, `$1$2${safeVal}`);
  }

  const lastBrace = objectText.lastIndexOf('}');
  if (lastBrace === -1) return objectText;

  const isMultiline = objectText.includes('\n');
  if (!isMultiline) {
    const beforeBrace = objectText.slice(0, lastBrace).replace(/\s+$/, '');
    const needsComma = !beforeBrace.endsWith('{') && !beforeBrace.endsWith(',');
    const sep = beforeBrace.endsWith('{') ? ' ' : needsComma ? ', ' : ' ';
    return `${beforeBrace}${sep}${propName}: ${safeVal} }`;
  }

  const lineStart = objectText.lastIndexOf('\n', lastBrace) + 1;
  const closingIndent = objectText.slice(lineStart, lastBrace).match(/^(\s*)/)?.[1] ?? '';
  const propIndentMatch = objectText.match(/\n([ \t]+)[a-zA-Z_$][\w$]*\s*:/);
  const propIndent = propIndentMatch?.[1] ?? `${closingIndent}  `;

  const bodyBeforeClose = objectText.slice(0, lastBrace).replace(/[ \t]+$/, '');
  const trimmedEnd = bodyBeforeClose.replace(/\s+$/, '');
  const needsComma =
    trimmedEnd.length > 0 && !trimmedEnd.endsWith('{') && !trimmedEnd.endsWith(',');

  if (needsComma) {
    return `${trimmedEnd},\n${propIndent}${propName}: ${safeVal},\n${closingIndent}}`;
  }
  return `${trimmedEnd}\n${propIndent}${propName}: ${safeVal},\n${closingIndent}}`;
}

function matchScheduledItem(
  candidateText: string | undefined,
  fallbackIndex: number,
  objectCount: number,
  scheduled: readonly ScheduledNarrationTiming[],
  usedIndices: Set<number>,
): ScheduledNarrationTiming | null {
  if (candidateText) {
    const norm = normalizeTextKey(candidateText);
    const byText = scheduled.findIndex(
      (item, idx) => !usedIndices.has(idx) && normalizeTextKey(item.text) === norm,
    );
    if (byText !== -1) {
      usedIndices.add(byText);
      return scheduled[byText]!;
    }
  }
  if (
    objectCount === scheduled.length &&
    fallbackIndex < scheduled.length &&
    !usedIndices.has(fallbackIndex)
  ) {
    usedIndices.add(fallbackIndex);
    return scheduled[fallbackIndex]!;
  }
  return null;
}

function rewriteArrayObjects(
  code: string,
  arrayMatchRe: RegExp,
  extractCandidateText: (objText: string) => string | undefined,
  updateObject: (objText: string, item: ScheduledNarrationTiming, idx: number, allCount: number) => string,
  scheduled: readonly ScheduledNarrationTiming[],
): { code: string; changed: boolean } {
  let out = code;
  let changed = false;
  const re = new RegExp(arrayMatchRe.source, arrayMatchRe.flags.replace('g', '') + 'g');
  let searchFrom = 0;

  while (true) {
    re.lastIndex = searchFrom;
    const match = re.exec(out);
    if (!match || match.index === undefined) break;

    const openIdx = out.indexOf('[', match.index);
    if (openIdx === -1) break;
    const balanced = extractBalancedDelimitedRange(out, openIdx, '[', ']');
    if (!balanced) break;

    const slices = splitTopLevelObjectSlices(balanced.inner);
    if (slices.length > 0) {
      const usedIndices = new Set<number>();
      let rebuilt = '';
      let cursor = 0;
      let localChanged = false;

      for (let i = 0; i < slices.length; i++) {
        const slice = slices[i]!;
        rebuilt += balanced.inner.slice(cursor, slice.relStart);
        const candText = extractCandidateText(slice.text);
        const matched = matchScheduledItem(candText, i, slices.length, scheduled, usedIndices);
        const nextObjText = matched
          ? updateObject(slice.text, matched, i, slices.length)
          : slice.text;
        if (nextObjText !== slice.text) {
          localChanged = true;
        }
        rebuilt += nextObjText;
        cursor = slice.relEnd;
      }
      rebuilt += balanced.inner.slice(cursor);

      if (localChanged) {
        out = `${out.slice(0, balanced.start)}${rebuilt}${out.slice(balanced.end)}`;
        changed = true;
        searchFrom = balanced.start + rebuilt.length + 1;
        continue;
      }
    }

    searchFrom = balanced.end + 1;
  }

  return { code: out, changed };
}

function findTagClose(code: string, openIdx: number): number {
  let i = openIdx + 1;
  let braceDepth = 0;
  let quote: string | null = null;
  while (i < code.length) {
    const ch = code[i]!;
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      i++;
      continue;
    }
    if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (braceDepth === 0 && ch === '>') return i;
    i++;
  }
  return -1;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function upsertJsxNumericAttr(tagText: string, attrName: string, value: number): string {
  const safeVal = Math.max(0, Math.round(value));
  const attrRe = new RegExp(`(\\b${attrName}\\s*=\\s*)(\\{\\s*\\d+\\s*\\}|\\d+)`);
  if (attrRe.test(tagText)) {
    return tagText.replace(attrRe, `$1{${safeVal}}`);
  }
  if (tagText.endsWith('/>')) {
    return `${tagText.slice(0, -2).replace(/\s+$/, '')} ${attrName}={${safeVal}} />`;
  }
  if (tagText.endsWith('>')) {
    return `${tagText.slice(0, -1).replace(/\s+$/, '')} ${attrName}={${safeVal}}>`;
  }
  return tagText;
}

/**
 * Synchronizes TSX visual dialogue bubbles, scenes, slides, beats, `<SpeechBubble>` tags,
 * and matching visual `<Sequence>` timings so animations stay aligned after voiceovers finish.
 */
export function syncAnimationTimingsToNarrations(
  sourceCode: string,
  scheduled: ReadonlyArray<ScheduledNarrationTiming>,
): { sourceCode: string; adjustedAnimation: boolean } {
  if (scheduled.length === 0) {
    return { sourceCode, adjustedAnimation: false };
  }

  let current = sourceCode;
  let adjustedAnimation = false;

  // 1. ConversationSceneTemplate `dialogue={[ ... ]}`
  const dialogueRes = rewriteArrayObjects(
    current,
    /\bdialogue\s*(?:=\s*\{|\s*:)\s*\[/,
    (obj) => readObjectStringField(obj, 'text'),
    (obj, item) => {
      let next = upsertNumberPropInObjectLiteral(obj, 'startFrame', item.startFrame);
      next = upsertNumberPropInObjectLiteral(next, 'durationInFrames', item.slotDurationFrames);
      return next;
    },
    scheduled,
  );
  current = dialogueRes.code;
  if (dialogueRes.changed) adjustedAnimation = true;

  // 2. StickStoryTemplate `scenes={[ ... ]}`
  const scenesRes = rewriteArrayObjects(
    current,
    /\bscenes\s*(?:=\s*\{|\s*:)\s*\[/,
    (obj) => readObjectStringField(obj, 'caption'),
    (obj, item) => {
      const existingDur = readObjectNumberField(obj, 'durationInFrames') ?? 0;
      const targetDur = Math.max(existingDur, item.slotDurationFrames);
      return upsertNumberPropInObjectLiteral(obj, 'durationInFrames', targetDur);
    },
    scheduled,
  );
  current = scenesRes.code;
  if (scenesRes.changed) adjustedAnimation = true;

  // 3. TextImageSlideshowTemplate `slides={[ ... ]}`
  const slidesRes = rewriteArrayObjects(
    current,
    /\bslides\s*(?:=\s*\{|\s*:)\s*\[/,
    (obj) => readObjectStringField(obj, 'headline'),
    (obj, item) => {
      const existingDur = readObjectNumberField(obj, 'durationInFrames') ?? 0;
      const targetDur = Math.max(existingDur, item.slotDurationFrames);
      return upsertNumberPropInObjectLiteral(obj, 'durationInFrames', targetDur);
    },
    scheduled,
  );
  current = slidesRes.code;
  if (slidesRes.changed) adjustedAnimation = true;

  // 4. Custom speech-bubble `beats = [ ... ]`
  const beatsRes = rewriteArrayObjects(
    current,
    /\bbeats\b[^=:\n]*(?:=|:)\s*\[/,
    (obj) => {
      const lines = readObjectStringArrayField(obj, 'lines');
      return lines.length > 0 ? lines.join(' ') : readObjectStringField(obj, 'text');
    },
    (obj, item) => {
      let next = upsertNumberPropInObjectLiteral(obj, 'start', item.startFrame);
      if (readObjectNumberField(next, 'end') !== undefined) {
        next = upsertNumberPropInObjectLiteral(
          next,
          'end',
          item.startFrame + item.slotDurationFrames,
        );
      }
      if (readObjectNumberField(next, 'durationInFrames') !== undefined) {
        next = upsertNumberPropInObjectLiteral(
          next,
          'durationInFrames',
          item.slotDurationFrames,
        );
      }
      return next;
    },
    scheduled,
  );
  current = beatsRes.code;
  if (beatsRes.changed) adjustedAnimation = true;

  // 5. Standalone <SpeechBubble ... text="..." appearFrame={...} endFrame={...} />
  const bubbleTags: Array<{ start: number; end: number; text: string }> = [];
  const bubbleRe = /<SpeechBubble\b/g;
  let bm: RegExpExecArray | null;
  while ((bm = bubbleRe.exec(current)) !== null) {
    const closeIdx = findTagClose(current, bm.index);
    if (closeIdx !== -1) {
      bubbleTags.push({
        start: bm.index,
        end: closeIdx + 1,
        text: current.slice(bm.index, closeIdx + 1),
      });
    }
  }
  if (bubbleTags.length > 0) {
    const usedBubbleIdx = new Set<number>();
    const shiftedRanges: Array<{
      oldStart: number;
      oldEnd?: number;
      newStart: number;
      newEnd: number;
    }> = [];
    let rebuilt = '';
    let cursor = 0;
    for (let i = 0; i < bubbleTags.length; i++) {
      const tag = bubbleTags[i]!;
      rebuilt += current.slice(cursor, tag.start);
      const textMatch = tag.text.match(/\btext\s*=\s*(?:"([^"]*)"|'([^']*)')/);
      const candText = (textMatch?.[1] ?? textMatch?.[2])?.trim();
      const matched = matchScheduledItem(
        candText,
        i,
        bubbleTags.length,
        scheduled,
        usedBubbleIdx,
      );
      let nextTag = tag.text;
      if (matched) {
        const oldAppearMatch = tag.text.match(/\bappearFrame\s*=\s*\{?\s*(\d+)\s*\}?/);
        const oldEndMatch = tag.text.match(/\bendFrame\s*=\s*\{?\s*(\d+)\s*\}?/);
        const newEnd = matched.startFrame + matched.slotDurationFrames;
        if (oldAppearMatch) {
          shiftedRanges.push({
            oldStart: Number(oldAppearMatch[1]),
            oldEnd: oldEndMatch ? Number(oldEndMatch[1]) : undefined,
            newStart: matched.startFrame,
            newEnd,
          });
        }
        nextTag = upsertJsxNumericAttr(nextTag, 'appearFrame', matched.startFrame);
        nextTag = upsertJsxNumericAttr(nextTag, 'endFrame', newEnd);
        if (nextTag !== tag.text) adjustedAnimation = true;
      }
      rebuilt += nextTag;
      cursor = tag.end;
    }
    rebuilt += current.slice(cursor);
    current = rebuilt;

    for (const r of shiftedRanges) {
      if (typeof r.oldEnd === 'number') {
        const windowRe = new RegExp(
          `(\\bframe\\s*>=\\s*)${r.oldStart}(\\s*&&\\s*frame\\s*<\\s*)${r.oldEnd}\\b`,
          'g',
        );
        const replaced = current.replace(windowRe, `$1${r.newStart}$2${r.newEnd}`);
        if (replaced !== current) {
          current = replaced;
          adjustedAnimation = true;
        }
      }
    }
  }

  // 6. Visual <Sequence from={oldStart} ...> blocks that started right on a shifted narration frame
  const shiftedMap = new Map<number, ScheduledNarrationTiming>();
  for (const item of scheduled) {
    if (item.shifted && !shiftedMap.has(item.requestedStartFrame)) {
      shiftedMap.set(item.requestedStartFrame, item);
    }
  }
  if (shiftedMap.size > 0) {
    const seqTags: Array<{ start: number; end: number; text: string }> = [];
    const seqRe = /<Sequence\b/g;
    let sm: RegExpExecArray | null;
    while ((sm = seqRe.exec(current)) !== null) {
      const closeIdx = findTagClose(current, sm.index);
      if (closeIdx !== -1) {
        seqTags.push({
          start: sm.index,
          end: closeIdx + 1,
          text: current.slice(sm.index, closeIdx + 1),
        });
      }
    }
    if (seqTags.length > 0) {
      let rebuilt = '';
      let cursor = 0;
      for (const tag of seqTags) {
        rebuilt += current.slice(cursor, tag.start);
        const isNarrationTag =
          /\blayout\s*=\s*["']none["']/.test(tag.text) ||
          /\bname\s*=\s*["']Narration:/.test(tag.text);
        let nextTag = tag.text;
        if (!isNarrationTag) {
          const fromMatch = tag.text.match(/\bfrom\s*=\s*\{?\s*(\d+)\s*\}?/);
          if (fromMatch) {
            const oldFrom = Number(fromMatch[1]);
            const target = shiftedMap.get(oldFrom);
            if (target) {
              nextTag = upsertJsxNumericAttr(nextTag, 'from', target.startFrame);
              const durMatch = nextTag.match(/\bdurationInFrames\s*=\s*\{?\s*(\d+)\s*\}?/);
              if (durMatch && Number(durMatch[1]) < target.slotDurationFrames) {
                nextTag = upsertJsxNumericAttr(
                  nextTag,
                  'durationInFrames',
                  target.slotDurationFrames,
                );
              }
              if (nextTag !== tag.text) adjustedAnimation = true;
            }
          }
        }
        rebuilt += nextTag;
        cursor = tag.end;
      }
      rebuilt += current.slice(cursor);
      current = rebuilt;
    }
  }

  return { sourceCode: current, adjustedAnimation };
}

/**
 * Ensures `<Composition id="..." durationInFrames={N} />` inside `src/Root.tsx` is at least
 * `minDurationInFrames` long so lengthened audio/animations never get cut off.
 */
export function updateCompositionDurationInRootSource(
  rootSource: string,
  compositionId: string,
  minDurationInFrames: number,
): { content: string; updated: boolean; durationInFrames: number } {
  const targetMin = Math.max(1, Math.round(minDurationInFrames));
  const compRe = /<Composition\b/g;
  let m: RegExpExecArray | null;
  const escapedId = escapeRegExp(compositionId);
  const idCheckRe = new RegExp(
    `\\bid\\s*=\\s*(?:["']${escapedId}["']|\\{\\s*["']${escapedId}["']\\s*\\})`,
  );

  while ((m = compRe.exec(rootSource)) !== null) {
    const closeIdx = findTagClose(rootSource, m.index);
    if (closeIdx === -1) continue;
    const tagText = rootSource.slice(m.index, closeIdx + 1);
    if (!idCheckRe.test(tagText)) continue;

    const durMatch = tagText.match(/(\bdurationInFrames\s*=\s*)(\{\s*(\d+)\s*\}|(\d+))/);
    if (!durMatch) {
      return { content: rootSource, updated: false, durationInFrames: targetMin };
    }
    const existingDur = Number(durMatch[3] ?? durMatch[4]);
    if (!Number.isFinite(existingDur) || existingDur >= targetMin) {
      return {
        content: rootSource,
        updated: false,
        durationInFrames: Number.isFinite(existingDur) ? existingDur : targetMin,
      };
    }

    const updatedTag = `${tagText.slice(0, durMatch.index!)}${durMatch[1]}{${targetMin}}${tagText.slice(durMatch.index! + durMatch[0].length)}`;
    const updatedSource = `${rootSource.slice(0, m.index)}${updatedTag}${rootSource.slice(closeIdx + 1)}`;
    return {
      content: updatedSource,
      updated: true,
      durationInFrames: targetMin,
    };
  }

  return { content: rootSource, updated: false, durationInFrames: targetMin };
}
