import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  computeTimelineSchedule,
  normalizeClipBounds,
} from '../../core/timeline.js';
import type { TimelineClip, TimelineConfig } from '../../core/timeline.js';
import type { SaveTimelineResponse } from './types.js';
import {
  WorkspaceSnapshotStore,
  insertCompositionIntoRootSource,
  resolveUniqueCompositionId,
  sanitizeCompositionId,
} from './workspace.js';

export interface ResolvedSourceCompositionExport {
  compositionId: string;
  importPath: string;
  importName: string;
  isDefaultImport: boolean;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
      if (ch === quote) quote = null;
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
    if (ch === '>' && braceDepth === 0) {
      return i;
    }
    i++;
  }
  return -1;
}

/**
 * Resolves each referenced `compositionId` to its import path relative to `src/compositions/`
 * and exported React symbol name by inspecting `src/Root.tsx` (or `src/compositions/`).
 */
export async function resolveSourceCompositionExports(
  projectRoot: string,
  compositionIds: readonly string[],
): Promise<ResolvedSourceCompositionExport[]> {
  const rootAbs = resolve(projectRoot);
  const rootCandidate = ['src/Root.tsx', 'src/Root.ts'].find((rel) =>
    existsSync(join(rootAbs, rel)),
  );
  const rootSource = rootCandidate
    ? await readFile(join(rootAbs, rootCandidate), 'utf8')
    : '';

  const uniqueIds = Array.from(new Set(compositionIds));
  const resolved: ResolvedSourceCompositionExport[] = [];

  for (const compId of uniqueIds) {
    const escapedId = escapeRegExp(compId);
    let componentSymbol = compId;
    if (rootSource) {
      const compMatch =
        rootSource.match(
          new RegExp(
            `<Composition\\b[^>]*id\\s*=\\s*(?:['"]${escapedId}['"]|\\{\\s*['"]${escapedId}['"]\\s*\\})[^>]*component\\s*=\\s*\\{([A-Za-z0-9_]+)\\}`,
          ),
        ) ??
        rootSource.match(
          new RegExp(
            `<Composition\\b[^>]*component\\s*=\\s*\\{([A-Za-z0-9_]+)\\}[^>]*id\\s*=\\s*(?:['"]${escapedId}['"]|\\{\\s*['"]${escapedId}['"]\\s*\\})`,
          ),
        );
      if (compMatch?.[1]) {
        componentSymbol = compMatch[1];
      }
    }

    const escapedSym = escapeRegExp(componentSymbol);
    let importSpecifier: string | null = null;
    let importName = componentSymbol;
    let isDefaultImport = false;

    if (rootSource) {
      const namedImportRe = new RegExp(
        `import\\s+\\{([^}]*)\\}\\s+from\\s+['"]([^'"]+)['"]`,
        'g',
      );
      let m: RegExpExecArray | null;
      while ((m = namedImportRe.exec(rootSource)) !== null) {
        const specs = m[1]!.split(',').map((s) => s.trim());
        for (const spec of specs) {
          const aliasMatch = spec.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
          if (aliasMatch && aliasMatch[2] === componentSymbol) {
            importName = aliasMatch[1]!;
            importSpecifier = m[2]!;
            break;
          }
          if (spec === componentSymbol) {
            importName = componentSymbol;
            importSpecifier = m[2]!;
            break;
          }
        }
        if (importSpecifier) break;
      }

      if (!importSpecifier) {
        const defMatch = rootSource.match(
          new RegExp(`import\\s+(${escapedSym})\\s+from\\s+['"]([^'"]+)['"]`),
        );
        if (defMatch?.[2]) {
          importSpecifier = defMatch[2];
          importName = componentSymbol;
          isDefaultImport = true;
        }
      }
    }

    if (importSpecifier) {
      // Root.tsx lives at src/Root.tsx while timeline TSX lives at src/compositions/<Id>.tsx
      const normalized = importSpecifier.replace(/\\/g, '/');
      let relFromCompositions = normalized;
      if (normalized.startsWith('./compositions/')) {
        relFromCompositions = `./${normalized.slice('./compositions/'.length)}`;
      } else if (normalized.startsWith('./')) {
        relFromCompositions = `../${normalized.slice('./'.length)}`;
      }
      resolved.push({
        compositionId: compId,
        importPath: relFromCompositions,
        importName,
        isDefaultImport,
      });
      continue;
    }

    const directCandidates = [
      `src/compositions/${compId}.tsx`,
      `src/compositions/${compId}.ts`,
      `src/compositions/${compId}.jsx`,
      `src/compositions/${compId}.js`,
    ];
    const foundFile = directCandidates.find((rel) => existsSync(join(rootAbs, rel)));
    if (!foundFile) {
      throw new Error(`Could not locate source composition "${compId}" in ${rootCandidate ?? 'src/compositions/'}.`);
    }
    resolved.push({
      compositionId: compId,
      importPath: `./${compId}.js`,
      importName: compId,
      isDefaultImport: false,
    });
  }

  return resolved;
}

/**
 * Generates clean TSX source for a stitched / frame-edited composition backed by
 * `<StitchedTimeline />` and exported `TIMELINE_CONFIG`.
 */
export function buildStitchedCompositionTsx(
  targetCompositionId: string,
  config: TimelineConfig,
  sourceImports: readonly ResolvedSourceCompositionExport[],
): string {
  const importLines: string[] = [
    `import type { ComponentType } from 'react';`,
    `import { StitchedTimeline } from 'flowmotion';`,
    `import type { TimelineConfig } from 'flowmotion';`,
  ];

  const componentEntries: string[] = [];
  const usedLocalAliases = new Set<string>([targetCompositionId, 'StitchedTimeline', 'TimelineConfig']);

  for (const src of sourceImports) {
    let localAlias = `Source_${src.compositionId.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    let counter = 2;
    while (usedLocalAliases.has(localAlias)) {
      localAlias = `Source_${src.compositionId.replace(/[^a-zA-Z0-9_]/g, '_')}_${counter}`;
      counter++;
    }
    usedLocalAliases.add(localAlias);

    if (src.isDefaultImport) {
      importLines.push(`import ${localAlias} from ${JSON.stringify(src.importPath)};`);
    } else if (src.importName === localAlias) {
      importLines.push(`import { ${localAlias} } from ${JSON.stringify(src.importPath)};`);
    } else {
      importLines.push(
        `import { ${src.importName} as ${localAlias} } from ${JSON.stringify(src.importPath)};`,
      );
    }
    componentEntries.push(`  ${JSON.stringify(src.compositionId)}: ${localAlias},`);
  }

  const serializedConfig = JSON.stringify(config, null, 2);

  return `${importLines.join('\n')}

export const TIMELINE_CONFIG: TimelineConfig = ${serializedConfig};

const TIMELINE_COMPONENTS: Record<string, ComponentType<any>> = {
${componentEntries.join('\n')}
};

export function ${targetCompositionId}() {
  return <StitchedTimeline config={TIMELINE_CONFIG} components={TIMELINE_COMPONENTS} />;
}
`;
}

/**
 * Extracts embedded `TIMELINE_CONFIG` JSON from a stitched composition TSX source file.
 */
export function extractTimelineConfigFromTsx(source: string): TimelineConfig | null {
  const marker = /export\s+const\s+TIMELINE_CONFIG\s*(?::\s*TimelineConfig\s*)?=\s*\{/;
  const m = marker.exec(source);
  if (!m) return null;
  const openBraceIdx = source.indexOf('{', m.index);
  if (openBraceIdx === -1) return null;

  let depth = 0;
  let quote: string | null = null;
  let endBraceIdx = -1;
  for (let i = openBraceIdx; i < source.length; i++) {
    const ch = source[i]!;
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
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        endBraceIdx = i;
        break;
      }
    }
  }
  if (endBraceIdx === -1) return null;

  try {
    const parsed = JSON.parse(source.slice(openBraceIdx, endBraceIdx + 1)) as Partial<TimelineConfig>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.clips)) {
      return null;
    }
    return {
      version: 1,
      masterWidth: Math.max(160, Math.round(Number(parsed.masterWidth) || 1280)),
      masterHeight: Math.max(160, Math.round(Number(parsed.masterHeight) || 720)),
      masterFps: Math.max(1, Math.round(Number(parsed.masterFps) || 30)),
      clips: parsed.clips.map((c) => normalizeClipBounds(c)),
    };
  } catch {
    return null;
  }
}

function replaceNumericJsxAttr(openTag: string, attrName: string, value: number): string {
  const attrRe = new RegExp(`(\\b${escapeRegExp(attrName)}\\s*=\\s*)(?:\\{[^}]*\\}|['"][^'"]*['"])`);
  if (attrRe.test(openTag)) {
    return openTag.replace(attrRe, `$1{${value}}`);
  }
  const selfClosing = openTag.endsWith('/>');
  const head = selfClosing ? openTag.slice(0, -2).trimEnd() : openTag.slice(0, -1).trimEnd();
  return `${head} ${attrName}={${value}}${selfClosing ? ' />' : '>'}`;
}

/**
 * Updates `width`, `height`, `fps`, and `durationInFrames` of `<Composition id={compositionId} ... />`
 * in `src/Root.tsx`, or inserts a new entry if it does not yet exist.
 */
export function updateOrInsertCompositionInRootSource(
  rootSource: string,
  options: {
    compositionId: string;
    width: number;
    height: number;
    fps: number;
    durationInFrames: number;
  },
): string {
  const compRe = /<Composition(?=\s)/g;
  const escapedId = escapeRegExp(options.compositionId);
  const idRe = new RegExp(
    `\\bid\\s*=\\s*(?:['"]${escapedId}['"]|\\{\\s*['"]${escapedId}['"]\\s*\\})`,
  );

  let m: RegExpExecArray | null;
  while ((m = compRe.exec(rootSource)) !== null) {
    const openEnd = findTagOpenEnd(rootSource, m.index);
    if (openEnd === -1) continue;
    const openTag = rootSource.slice(m.index, openEnd + 1);
    if (!idRe.test(openTag)) continue;

    let updatedTag = openTag;
    updatedTag = replaceNumericJsxAttr(updatedTag, 'width', options.width);
    updatedTag = replaceNumericJsxAttr(updatedTag, 'height', options.height);
    updatedTag = replaceNumericJsxAttr(updatedTag, 'fps', options.fps);
    updatedTag = replaceNumericJsxAttr(updatedTag, 'durationInFrames', options.durationInFrames);

    return `${rootSource.slice(0, m.index)}${updatedTag}${rootSource.slice(openEnd + 1)}`;
  }

  return insertCompositionIntoRootSource(rootSource, options);
}

/**
 * Normalizes a `TimelineConfig` and writes the stitched TSX composition + `src/Root.tsx`
 * registration atomically through `WorkspaceSnapshotStore` (supporting 1-click Undo).
 */
export async function saveTimelineToWorkspace(options: {
  projectRoot: string;
  targetCompositionId?: string;
  overwrite?: boolean;
  config: TimelineConfig;
  ownerUserId?: string;
  snapshotStore: WorkspaceSnapshotStore;
}): Promise<SaveTimelineResponse & { changedAbsPaths: string[] }> {
  const rootAbs = resolve(options.projectRoot);
  if (!options.config || !Array.isArray(options.config.clips) || options.config.clips.length === 0) {
    throw new Error('Timeline must contain at least one clip.');
  }

  const normalizedConfig: TimelineConfig = {
    version: 1,
    masterWidth: Math.min(4096, Math.max(160, Math.round(options.config.masterWidth || 1280))),
    masterHeight: Math.min(4096, Math.max(160, Math.round(options.config.masterHeight || 720))),
    masterFps: Math.min(120, Math.max(1, Math.round(options.config.masterFps || 30))),
    clips: options.config.clips.map((c: TimelineClip) => normalizeClipBounds(c)),
  };

  const requestedId = sanitizeCompositionId(options.targetCompositionId || 'StitchedVideo');
  const rootRel = ['src/Root.tsx', 'src/Root.ts'].find((rel) => existsSync(join(rootAbs, rel))) ?? 'src/Root.tsx';
  const rootAbsPath = join(rootAbs, rootRel);
  const existingRoot = existsSync(rootAbsPath) ? await readFile(rootAbsPath, 'utf8') : '';

  let finalCompId = requestedId;
  if (!options.overwrite) {
    const existingIds: string[] = [];
    if (existingRoot) {
      const compRe = /<Composition\b[^>]*\bid\s*=\s*(?:['"]([^'"]+)['"]|\{\s*['"]([^'"]+)['"]\s*\})/g;
      let match: RegExpExecArray | null;
      while ((match = compRe.exec(existingRoot)) !== null) {
        const id = match[1] ?? match[2];
        if (id) existingIds.push(id);
      }
    }
    if (existsSync(join(rootAbs, 'src', 'compositions'))) {
      for (const id of normalizedConfig.clips.map((c) => c.compositionId)) {
        existingIds.push(id);
      }
    }
    finalCompId = resolveUniqueCompositionId(existingIds, requestedId);
    while (existsSync(join(rootAbs, 'src', 'compositions', `${finalCompId}.tsx`))) {
      finalCompId = resolveUniqueCompositionId([...existingIds, finalCompId], requestedId);
      existingIds.push(finalCompId);
    }
  }

  // Prevent infinite self-recursion if overwrite === true and targetCompositionId appears inside its own clips
  const uniqueSources = Array.from(new Set(normalizedConfig.clips.map((c) => c.compositionId)));
  if (uniqueSources.some((srcId) => srcId === finalCompId)) {
    throw new Error(
      `Cannot overwrite "${finalCompId}" while clips inside the timeline reference "${finalCompId}" itself. Choose a new composition name instead.`,
    );
  }

  const resolvedImports = await resolveSourceCompositionExports(rootAbs, uniqueSources);
  const { totalDurationInFrames } = computeTimelineSchedule(
    normalizedConfig.clips,
    normalizedConfig.masterFps,
  );

  const compRelPath = `src/compositions/${finalCompId}.tsx`;
  const compTsx = buildStitchedCompositionTsx(finalCompId, normalizedConfig, resolvedImports);

  const nextRootSource = existingRoot
    ? updateOrInsertCompositionInRootSource(existingRoot, {
        compositionId: finalCompId,
        width: normalizedConfig.masterWidth,
        height: normalizedConfig.masterHeight,
        fps: normalizedConfig.masterFps,
        durationInFrames: totalDurationInFrames,
      })
    : `import { Composition } from 'flowmotion';\nimport { ${finalCompId} } from './compositions/${finalCompId}.js';\n\nexport function Root() {\n  return (\n    <Composition\n      id="${finalCompId}"\n      component={${finalCompId}}\n      width={${normalizedConfig.masterWidth}}\n      height={${normalizedConfig.masterHeight}}\n      fps={${normalizedConfig.masterFps}}\n      durationInFrames={${totalDurationInFrames}}\n    />\n  );\n}\n`;

  const applied = await options.snapshotStore.applyWorkspaceChanges(
    rootAbs,
    {
      writes: [
        { path: compRelPath, content: compTsx },
        { path: rootRel, content: nextRootSource },
      ],
    },
    options.ownerUserId,
  );

  return {
    compositionId: finalCompId,
    updatedFiles: applied.applied.map((a) => a.path),
    durationInFrames: totalDurationInFrames,
    width: normalizedConfig.masterWidth,
    height: normalizedConfig.masterHeight,
    fps: normalizedConfig.masterFps,
    snapshotId: applied.snapshotId,
    config: normalizedConfig,
    changedAbsPaths: applied.changedAbsPaths,
  };
}
