import { resolve } from 'node:path';
import { scanProjectContext, WorkspaceSnapshotStore } from './workspace.js';

export class DirectTextEditNotFoundError extends Error {
  readonly statusCode = 422;

  constructor(message: string) {
    super(message);
    this.name = 'DirectTextEditNotFoundError';
  }
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildFlexibleWhitespacePattern(text: string): string {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return escapeRegExp(text);
  }
  return parts.map((part) => escapeRegExp(part)).join('\\s+');
}

function isNonUiStringLiteralContext(source: string, matchIndex: number): boolean {
  const lineStart = source.lastIndexOf('\n', matchIndex - 1) + 1;
  const prefixStart = Math.max(lineStart, matchIndex - 160);
  const before = source.slice(prefixStart, matchIndex);

  if (/(?:\bfrom\s*$|import\s*\(?\s*$|\brequire\s*\(\s*$)/.test(before)) {
    return true;
  }

  return /\b(?:data-fm-type|className|class|id|fill|stroke|href|src|key|d|viewBox|transform|fontFamily|stopColor|patternUnits)\s*=\s*$/.test(
    before,
  );
}

function formatJsxTextReplacement(newText: string): string {
  if (/[{}<>]|\n/.test(newText)) {
    return `{${JSON.stringify(newText)}}`;
  }
  return newText;
}

function formatQuotedReplacement(newText: string, quote: string): string {
  if (quote === '`') {
    return newText.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
  }
  const escaped = newText
    .replace(/\\/g, '\\\\')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
  return quote === "'" ? escaped.replace(/'/g, "\\'") : escaped.replace(/"/g, '\\"');
}

function findTagOpenEnd(source: string, openIdx: number): number {
  let i = openIdx + 1;
  let braceDepth = 0;
  let quote: string | null = null;

  while (i < source.length) {
    const ch = source[i]!;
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
      return i;
    }

    i++;
  }

  return -1;
}

function findJsxSelfClosingEnd(source: string, openIdx: number): number {
  const endIdx = findTagOpenEnd(source, openIdx);
  if (endIdx === -1) return -1;
  return endIdx;
}

/**
 * Replaces static text or string literal occurrences inside a composition TSX file.
 * Returns `null` if `oldText` cannot be found statically in the source.
 */
export function replaceTextInTsxSource(
  source: string,
  oldText: string,
  newText: string,
  options: { tagName?: string; elementLabel?: string; caseInsensitive?: boolean } = {},
): string | null {
  if (!oldText) return null;

  const flags = options.caseInsensitive ? 'i' : '';
  const textPattern = buildFlexibleWhitespacePattern(oldText);
  const jsxReplacement = formatJsxTextReplacement(newText);

  // Pass 1: Tag-scoped JSX text (<tagName ...>oldText</tagName>)
  if (options.tagName) {
    const cleanTag = options.tagName.replace(/[^a-zA-Z0-9_-]/g, '');
    if (cleanTag) {
      const openRe = new RegExp(`<${cleanTag}(?=[\\s>/])`, 'g');
      const closeTag = `</${cleanTag}>`;
      const textMatchRe = new RegExp(`^(\\s*)${textPattern}(\\s*)$`, flags);

      const candidates: Array<{
        textStart: number;
        textEnd: number;
        lead: string;
        trail: string;
        hasLabelMatch: boolean;
      }> = [];

      let m: RegExpExecArray | null;
      while ((m = openRe.exec(source)) !== null) {
        const tagEnd = findTagOpenEnd(source, m.index);
        if (tagEnd === -1 || source[tagEnd - 1] === '/') continue;
        const closeIdx = source.indexOf(closeTag, tagEnd + 1);
        if (closeIdx === -1) continue;

        const openAttrs = source.slice(m.index, tagEnd + 1);
        const inner = source.slice(tagEnd + 1, closeIdx);
        const innerMatch = inner.match(textMatchRe);
        if (!innerMatch) continue;

        const hasLabelMatch = Boolean(
          options.elementLabel &&
            (openAttrs.includes(`data-fm-element="${options.elementLabel}"`) ||
              openAttrs.includes(`data-fm-element='${options.elementLabel}'`)),
        );

        candidates.push({
          textStart: tagEnd + 1,
          textEnd: closeIdx,
          lead: innerMatch[1] ?? '',
          trail: innerMatch[2] ?? '',
          hasLabelMatch,
        });
      }

      const chosen = candidates.find((c) => c.hasLabelMatch) ?? candidates[0];
      if (chosen) {
        return (
          source.slice(0, chosen.textStart) +
          chosen.lead +
          jsxReplacement +
          chosen.trail +
          source.slice(chosen.textEnd)
        );
      }
    }
  }

  // Pass 2: Any JSX text node (>oldText<)
  const anyJsxTextRe = new RegExp(`>(\\s*)${textPattern}(\\s*)<`, flags);
  if (anyJsxTextRe.test(source)) {
    return source.replace(anyJsxTextRe, (_m, lead: string, trail: string) => `>${lead}${jsxReplacement}${trail}<`);
  }

  // Pass 3: Static string literal ('oldText', "oldText", or `oldText`), skipping imports and non-text attributes
  for (const quote of ["'", '"', '`'] as const) {
    const quotedPattern = buildFlexibleWhitespacePattern(formatQuotedReplacement(oldText, quote));
    const literalRe = new RegExp(
      `${quote}(${quotedPattern})${quote}`,
      options.caseInsensitive ? 'gi' : 'g',
    );
    let litMatch: RegExpExecArray | null;
    while ((litMatch = literalRe.exec(source)) !== null) {
      if (isNonUiStringLiteralContext(source, litMatch.index)) {
        continue;
      }
      const escapedReplacement = formatQuotedReplacement(newText, quote);
      return (
        source.slice(0, litMatch.index) +
        `${quote}${escapedReplacement}${quote}` +
        source.slice(litMatch.index + litMatch[0].length)
      );
    }
  }

  return null;
}

/**
 * Replaces a matching `defaultProps` string property inside `<Composition id={compositionId} ... />`
 * in `src/Root.tsx`.
 */
export function replaceDefaultPropTextInRoot(
  rootSource: string,
  compositionId: string,
  oldText: string,
  newText: string,
  options: { caseInsensitive?: boolean } = {},
): { content: string; propKey?: string; matchedText?: string } | null {
  if (!oldText || !compositionId) return null;

  const flags = options.caseInsensitive ? 'i' : '';
  const compRe = /<Composition(?=\s)/g;
  let m: RegExpExecArray | null;
  while ((m = compRe.exec(rootSource)) !== null) {
    const endIdx = findJsxSelfClosingEnd(rootSource, m.index);
    if (endIdx === -1) continue;

    const block = rootSource.slice(m.index, endIdx + 1);
    const idRe = new RegExp(`\\bid\\s*=\\s*(?:['"]${escapeRegExp(compositionId)}['"]|\\{\\s*['"]${escapeRegExp(compositionId)}['"]\\s*\\})`);
    if (!idRe.test(block)) {
      continue;
    }

    for (const quote of ["'", '"', '`'] as const) {
      const quotedPattern = buildFlexibleWhitespacePattern(formatQuotedReplacement(oldText, quote));
      const propRe = new RegExp(
        `(\\b([A-Za-z_$][\\w$]*)\\s*:\\s*)${quote}(${quotedPattern})${quote}`,
        flags,
      );
      const propMatch = block.match(propRe);
      if (!propMatch) {
        continue;
      }

      const propKey = propMatch[2];
      const matchedText = propMatch[3];
      const escapedNew = formatQuotedReplacement(newText, quote);
      const updatedBlock = block.replace(
        propRe,
        (_match, prefix: string) => `${prefix}${quote}${escapedNew}${quote}`,
      );

      return {
        content: `${rootSource.slice(0, m.index)}${updatedBlock}${rootSource.slice(endIdx + 1)}`,
        propKey,
        matchedText,
      };
    }
  }

  return null;
}

/**
 * Applies a deterministic direct text edit (no AI call) to the active composition TSX file
 * or its `defaultProps` in `src/Root.tsx`, saving a snapshot for 1-click Undo.
 */
export async function applyDirectTextEdit({
  projectRoot,
  compositionId,
  oldText,
  newText,
  tagName,
  elementLabel,
  ownerUserId,
  snapshotStore,
}: {
  projectRoot: string;
  compositionId: string;
  oldText: string;
  newText: string;
  tagName?: string;
  elementLabel?: string;
  ownerUserId?: string;
  snapshotStore: WorkspaceSnapshotStore;
}): Promise<{
  updatedFile: string;
  absPath: string;
  oldText: string;
  newText: string;
  updatedPropKey?: string;
  snapshotId: string;
}> {
  const context = await scanProjectContext(projectRoot, compositionId);

  const tryEditTsx = async (caseInsensitive: boolean) => {
    if (!context.activeCompositionFile) return null;
    const replaced = replaceTextInTsxSource(
      context.activeCompositionFile.content,
      oldText,
      newText,
      { tagName, elementLabel, caseInsensitive },
    );
    if (replaced === null) return null;
    const { snapshotId } = await snapshotStore.applyFiles(
      projectRoot,
      [
        {
          path: context.activeCompositionFile.path,
          content: replaced,
        },
      ],
      ownerUserId,
    );
    return {
      updatedFile: context.activeCompositionFile.path,
      absPath: resolve(projectRoot, context.activeCompositionFile.path),
      oldText,
      newText,
      snapshotId,
    };
  };

  const tryEditRoot = async (caseInsensitive: boolean) => {
    if (!context.rootFile) return null;
    const propReplaced = replaceDefaultPropTextInRoot(
      context.rootFile.content,
      compositionId,
      oldText,
      newText,
      { caseInsensitive },
    );
    if (propReplaced === null) return null;
    const { snapshotId } = await snapshotStore.applyFiles(
      projectRoot,
      [
        {
          path: context.rootFile.path,
          content: propReplaced.content,
        },
      ],
      ownerUserId,
    );
    return {
      updatedFile: context.rootFile.path,
      absPath: resolve(projectRoot, context.rootFile.path),
      oldText: propReplaced.matchedText ?? oldText,
      newText,
      updatedPropKey: propReplaced.propKey,
      snapshotId,
    };
  };

  // Tier 1: Exact case (whitespace-flexible) in TSX first, then Root defaultProps
  const exactTsx = await tryEditTsx(false);
  if (exactTsx) return exactTsx;

  const exactRoot = await tryEditRoot(false);
  if (exactRoot) return exactRoot;

  // Tier 2: Case-insensitive fallback (for .toUpperCase() / .toLowerCase() / CSS text-transform)
  const ciRoot = await tryEditRoot(true);
  if (ciRoot) return ciRoot;

  const ciTsx = await tryEditTsx(true);
  if (ciTsx) return ciTsx;

  throw new DirectTextEditNotFoundError(
    `Could not locate static text "${oldText}" in "${compositionId}" or its defaultProps. It may be dynamically computed (try Inspector props or AI Chat).`,
  );
}
