import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, normalize, relative, resolve } from 'node:path';
import { getLocalizedStarterCopy } from './languages.js';
import type {
  AppliedFileChange,
  DeleteCompositionResponse,
  GeneratedFileEdit,
  NewVideoResponse,
  NewVideoThemeId,
  ProjectContext,
} from './types.js';

const ALLOWED_TOP_DIRS = new Set(['src', 'public']);
const BLOCKED_SEGMENTS = new Set(['node_modules', '.git', 'dist', 'package.json', 'package-lock.json']);

/** Maximum allowed duration (in seconds) for a single generated composition. */
export const MAX_SINGLE_CLIP_DURATION_SECONDS = 300;

/**
 * Validates that a generated file path is safely scoped inside `src/` or `public/`
 * of `projectRoot` with no path traversal.
 */
export function validateProjectRelativePath(projectRoot: string, rawPath: string): {
  relPosix: string;
  absPath: string;
} {
  const cleaned = rawPath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (!cleaned || isAbsolute(rawPath) || /^[a-zA-Z]:/.test(cleaned)) {
    throw new Error(`Invalid file path "${rawPath}": must be relative to the project root.`);
  }

  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2 || parts.some((p) => p === '..' || p === '.')) {
    throw new Error(`Invalid file path "${rawPath}": path traversal is not allowed.`);
  }

  if (!ALLOWED_TOP_DIRS.has(parts[0]!)) {
    throw new Error(`Refusing write to "${rawPath}": AI edits are restricted to src/ and public/.`);
  }

  if (parts.some((p) => BLOCKED_SEGMENTS.has(p))) {
    throw new Error(`Refusing write to protected path "${rawPath}".`);
  }

  const rootResolved = resolve(projectRoot);
  const absPath = normalize(resolve(rootResolved, cleaned));
  const rel = relative(rootResolved, absPath);

  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`Path "${rawPath}" escapes project root.`);
  }

  return {
    relPosix: rel.replace(/\\/g, '/'),
    absPath,
  };
}

async function listFilesRecursive(dirPath: string, rootPath: string): Promise<string[]> {
  if (!existsSync(dirPath)) {
    return [];
  }
  const entries = await readdir(dirPath, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await listFilesRecursive(full, rootPath)));
    } else if (entry.isFile()) {
      results.push(relative(rootPath, full).replace(/\\/g, '/'));
    }
  }
  return results.sort();
}

/**
 * Collects project structure, `src/Root.tsx`, composition files, `public/` assets,
 * and the active composition's source code for AI prompt grounding.
 */
export async function scanProjectContext(
  projectRoot: string,
  activeCompositionId?: string,
  allowedCompositionIds?: ReadonlySet<string>,
): Promise<ProjectContext> {
  const rootAbs = resolve(projectRoot);
  const rootCandidates = ['src/Root.tsx', 'src/Root.ts', 'src/index.tsx', 'src/index.ts'];

  let rootFile: ProjectContext['rootFile'];
  for (const rel of rootCandidates) {
    const abs = join(rootAbs, rel);
    if (existsSync(abs)) {
      rootFile = {
        path: rel,
        content: await readFile(abs, 'utf8'),
      };
      break;
    }
  }

  const allCompositionFiles = await listFilesRecursive(join(rootAbs, 'src', 'compositions'), rootAbs);
  const allowedLower = allowedCompositionIds
    ? new Set(Array.from(allowedCompositionIds, (id) => id.toLowerCase()))
    : null;
  const compositionFiles = allowedLower
    ? allCompositionFiles.filter((f) => {
        const stem = f.split('/').pop()?.replace(/\.(tsx?|jsx?)$/i, '').toLowerCase() ?? '';
        return allowedLower.has(stem);
      })
    : allCompositionFiles;
  const publicAssets = await listFilesRecursive(join(rootAbs, 'public'), join(rootAbs, 'public'));

  let activeCompositionFile: ProjectContext['activeCompositionFile'];
  const activeAllowed =
    !activeCompositionId || !allowedLower || allowedLower.has(activeCompositionId.toLowerCase());
  if (activeCompositionId && activeAllowed) {
    const lowerId = activeCompositionId.toLowerCase();
    // 1. Prefer exact filename basename match (e.g. "SampleVideo" -> "src/compositions/SampleVideo.tsx")
    const exactMatch = compositionFiles.find(
      (f) => f.split('/').pop()?.replace(/\.(tsx?|jsx?)$/i, '').toLowerCase() === lowerId,
    );
    if (exactMatch) {
      activeCompositionFile = {
        path: exactMatch,
        content: await readFile(join(rootAbs, exactMatch), 'utf8'),
      };
    } else if (rootFile) {
      // 2. Match `<Composition id="..." component={CompName}>` import path inside Root.tsx
      const escapedId = activeCompositionId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const compTagMatch = rootFile.content.match(
        new RegExp(
          `<Composition\\b[^>]*id\\s*=\\s*["']${escapedId}["'][^>]*component\\s*=\\s*\\{([A-Za-z0-9_]+)\\}`,
        ),
      ) ??
        rootFile.content.match(
          new RegExp(
            `<Composition\\b[^>]*component\\s*=\\s*\\{([A-Za-z0-9_]+)\\}[^>]*id\\s*=\\s*["']${escapedId}["']`,
          ),
        );
      if (compTagMatch?.[1]) {
        const compSymbol = compTagMatch[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const importMatch = rootFile.content.match(
          new RegExp(
            `import\\s+(?:\\{[^}]*\\b${compSymbol}\\b[^}]*\\}|${compSymbol})\\s+from\\s+["']([^"']+)["']`,
          ),
        );
        if (importMatch?.[1]) {
          const baseSpec = importMatch[1]
            .replace(/^\.\//, '')
            .replace(/\.(?:jsx?|tsx?)$/i, '');
          const matchedPath = compositionFiles.find(
            (f) => f.replace(/^src\//i, '').replace(/\.(?:tsx?|jsx?)$/i, '') === baseSpec,
          );
          if (matchedPath) {
            activeCompositionFile = {
              path: matchedPath,
              content: await readFile(join(rootAbs, matchedPath), 'utf8'),
            };
          }
        }
      }
    }

    // 3. Fallback substring / Root symbol match
    if (!activeCompositionFile) {
      const byName = compositionFiles.find((f) => f.toLowerCase().includes(lowerId));
      if (byName) {
        activeCompositionFile = {
          path: byName,
          content: await readFile(join(rootAbs, byName), 'utf8'),
        };
      } else if (rootFile) {
        for (const compPath of compositionFiles) {
          const baseName = compPath.split('/').pop()?.replace(/\.(tsx?|jsx?)$/, '');
          if (baseName && rootFile.content.includes(baseName)) {
            const content = await readFile(join(rootAbs, compPath), 'utf8');
            if (content.includes(activeCompositionId) || rootFile.content.includes(`id="${activeCompositionId}"`)) {
              activeCompositionFile = { path: compPath, content };
              break;
            }
          }
        }
      }
    }
  }

  return {
    projectRoot: rootAbs,
    rootFile,
    compositionFiles,
    publicAssets,
    activeCompositionFile,
  };
}

interface SnapshotEntry {
  absPath: string;
  relPath: string;
  existed: boolean;
  previousContent?: string;
}

interface StoredSnapshot {
  entries: SnapshotEntry[];
  ownerUserId?: string;
}

export class SnapshotAccessError extends Error {
  readonly statusCode = 403;

  constructor(message = 'You do not have permission to revert this snapshot.') {
    super(message);
    this.name = 'SnapshotAccessError';
  }
}

/**
 * Applies AI-generated file edits while retaining pre-write snapshots for one-click Undo.
 */
export class WorkspaceSnapshotStore {
  private readonly snapshots = new Map<string, StoredSnapshot>();

  async applyFiles(
    projectRoot: string,
    edits: GeneratedFileEdit[],
    ownerUserId?: string,
  ): Promise<{ snapshotId: string; applied: AppliedFileChange[] }> {
    const { snapshotId, applied } = await this.applyWorkspaceChanges(
      projectRoot,
      { writes: edits },
      ownerUserId,
    );
    return { snapshotId, applied };
  }

  /**
   * Applies file writes and deletions atomically with respect to snapshot capture so
   * `revertSnapshot(snapshotId)` restores overwritten/deleted files and removes created ones.
   */
  async applyWorkspaceChanges(
    projectRoot: string,
    changes: { writes?: GeneratedFileEdit[]; deletes?: string[] },
    ownerUserId?: string,
  ): Promise<{
    snapshotId: string;
    applied: AppliedFileChange[];
    removed: string[];
    changedAbsPaths: string[];
  }> {
    const validatedWrites = (changes.writes ?? []).map((edit) => ({
      ...edit,
      ...validateProjectRelativePath(projectRoot, edit.path),
    }));
    const writePaths = new Set(validatedWrites.map((item) => item.relPosix));

    const validatedDeletes: Array<{ relPosix: string; absPath: string }> = [];
    const seenDeletes = new Set<string>();
    for (const rawDelete of changes.deletes ?? []) {
      const checked = validateProjectRelativePath(projectRoot, rawDelete);
      if (writePaths.has(checked.relPosix) || seenDeletes.has(checked.relPosix)) {
        continue;
      }
      seenDeletes.add(checked.relPosix);
      validatedDeletes.push(checked);
    }

    const entries: SnapshotEntry[] = [];
    const applied: AppliedFileChange[] = [];
    const removed: string[] = [];
    const changedAbsPaths: string[] = [];

    for (const del of validatedDeletes) {
      if (!existsSync(del.absPath)) {
        continue;
      }
      const previousContent = await readFile(del.absPath, 'utf8');
      entries.push({
        absPath: del.absPath,
        relPath: del.relPosix,
        existed: true,
        previousContent,
      });
    }

    for (const item of validatedWrites) {
      const existed = existsSync(item.absPath);
      const previousContent = existed ? await readFile(item.absPath, 'utf8') : undefined;
      entries.push({
        absPath: item.absPath,
        relPath: item.relPosix,
        existed,
        previousContent,
      });
    }

    for (const del of validatedDeletes) {
      if (!existsSync(del.absPath)) {
        continue;
      }
      await rm(del.absPath, { force: true });
      removed.push(del.relPosix);
      changedAbsPaths.push(del.absPath);
    }

    const writeStartIdx = entries.length - validatedWrites.length;
    for (let i = 0; i < validatedWrites.length; i++) {
      const item = validatedWrites[i]!;
      const snap = entries[writeStartIdx + i]!;
      await mkdir(dirname(item.absPath), { recursive: true });
      await writeFile(item.absPath, item.content, 'utf8');
      applied.push({
        path: item.relPosix,
        content: item.content,
        action: snap.existed ? 'updated' : 'created',
      });
      changedAbsPaths.push(item.absPath);
    }

    const snapshotId = randomUUID();
    this.snapshots.set(snapshotId, { entries, ownerUserId });

    return { snapshotId, applied, removed, changedAbsPaths };
  }

  async revertSnapshot(
    snapshotId: string,
    requesterUserId?: string,
  ): Promise<{ restored: string[]; deleted: string[] }> {
    const snapshot = this.snapshots.get(snapshotId);
    if (!snapshot) {
      throw new Error(`Snapshot "${snapshotId}" not found or already reverted.`);
    }
    if (snapshot.ownerUserId && requesterUserId && snapshot.ownerUserId !== requesterUserId) {
      throw new SnapshotAccessError();
    }
    const entries = snapshot.entries;

    const restored: string[] = [];
    const deleted: string[] = [];

    for (const entry of entries) {
      if (entry.existed) {
        await mkdir(dirname(entry.absPath), { recursive: true });
        await writeFile(entry.absPath, entry.previousContent ?? '', 'utf8');
        restored.push(entry.relPath);
      } else {
        await rm(entry.absPath, { force: true });
        deleted.push(entry.relPath);
      }
    }

    this.snapshots.delete(snapshotId);
    return { restored, deleted };
  }
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Normalizes a free-form video name into a valid PascalCase React component and composition ID.
 */
export function sanitizeCompositionId(raw?: string): string {
  const words = (raw ?? '')
    .trim()
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);

  if (words.length === 0) {
    return 'NewVideo';
  }

  const pascal = words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');

  if (!pascal) {
    return 'NewVideo';
  }
  return /^\d/.test(pascal) ? `Video${pascal}` : pascal;
}

function formatReadableTitle(compositionId: string): string {
  if (compositionId === 'NewVideo') {
    return 'New Video';
  }
  return compositionId.replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim() || compositionId;
}

function buildStarterCompositionSource(
  compositionId: string,
  theme: NewVideoThemeId = 'blank',
  language?: string,
): string {
  const titleText = formatReadableTitle(compositionId);
  const copy = getLocalizedStarterCopy(language);
  if (theme === 'stick') {
    return `import { StickStoryTemplate } from 'flowmotion/themes/stick';

export function ${compositionId}() {
  return (
    <StickStoryTemplate
      title=${JSON.stringify(titleText)}
      subtitle=${JSON.stringify(copy.stick.subtitle)}
      scenes={[
        {
          caption: ${JSON.stringify(copy.stick.scene1Caption)},
          subcaption: ${JSON.stringify(copy.stick.scene1Subcaption)},
          pose: 'wave',
          expression: 'happy',
          prop: 'lightbulb',
          durationInFrames: 60,
        },
        {
          caption: ${JSON.stringify(copy.stick.scene2Caption)},
          subcaption: ${JSON.stringify(copy.stick.scene2Subcaption)},
          pose: 'celebrate',
          expression: 'excited',
          prop: 'checkmark',
          durationInFrames: 60,
        },
      ]}
    />
  );
}
`;
  }

  if (theme === 'conversation') {
    return `import { ConversationSceneTemplate } from 'flowmotion/themes/conversation';

export function ${compositionId}() {
  return (
    <ConversationSceneTemplate
      title=${JSON.stringify(titleText)}
      subtitle=${JSON.stringify(copy.conversation.subtitle)}
      setting="office"
      lineDurationFrames={54}
      characters={[
        {
          id: 'alex',
          name: 'Alex',
          hairStyle: 'short',
          shirtColor: '#31566b',
          accentColor: '#38bdf8',
        },
        {
          id: 'maya',
          name: 'Maya',
          hairStyle: 'wavy',
          shirtColor: '#97455b',
          accentColor: '#f472b6',
        },
      ]}
      dialogue={[
        {
          speakerId: 'alex',
          text: ${JSON.stringify(copy.conversation.line1)},
          expression: 'happy',
        },
        {
          speakerId: 'maya',
          text: ${JSON.stringify(copy.conversation.line2)},
          expression: 'happy',
        },
      ]}
    />
  );
}
`;
  }

  if (theme === 'text-image') {
    return `import { staticFile } from 'flowmotion';
import { TextImageSlideshowTemplate } from 'flowmotion/themes/text-image';

export function ${compositionId}() {
  return (
    <TextImageSlideshowTemplate
      transition="slide-up"
      slides={[
        {
          badge: ${JSON.stringify(titleText)},
          headline: ${JSON.stringify(copy.textImage.slide1Headline)},
          subheadline: ${JSON.stringify(copy.textImage.slide1Subheadline)},
          imageSrc: staticFile('logo.svg'),
          layout: 'split',
          textEffect: 'word-pop',
          durationInFrames: 60,
        },
        {
          badge: ${JSON.stringify(copy.textImage.slide2Badge)},
          headline: ${JSON.stringify(copy.textImage.slide2Headline)},
          subheadline: ${JSON.stringify(copy.textImage.slide2Subheadline)},
          layout: 'card',
          textEffect: 'highlight',
          durationInFrames: 60,
        },
      ]}
    />
  );
}
`;
  }

  if (theme === 'charts') {
    return `import { DataDashboardTemplate } from 'flowmotion/themes/charts';

export function ${compositionId}() {
  return (
    <DataDashboardTemplate
      title=${JSON.stringify(titleText)}
      subtitle=${JSON.stringify(copy.charts.subtitle)}
      stats={[
        { label: ${JSON.stringify(copy.charts.stat1Label)}, value: 12400, suffix: '+', sublabel: '+24% MoM' },
        { label: ${JSON.stringify(copy.charts.stat2Label)}, value: 8.4, decimals: 1, suffix: '%', sublabel: '+1.6 pts' },
        { label: ${JSON.stringify(copy.charts.stat3Label)}, value: 480, prefix: '$', suffix: 'K', sublabel: ${JSON.stringify(copy.charts.stat3Sublabel)} },
      ]}
      bars={[
        { label: 'Q1', value: 42 },
        { label: 'Q2', value: 64 },
        { label: 'Q3', value: 78 },
        { label: 'Q4', value: 96 },
      ]}
      line={[
        { label: 'Jan', value: 28 },
        { label: 'Feb', value: 44 },
        { label: 'Mar', value: 61 },
        { label: 'Apr', value: 89 },
      ]}
    />
  );
}
`;
  }

  return `import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'flowmotion';

export function ${compositionId}() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const titleScale = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 120 },
  });
  const subtitleOpacity = interpolate(frame, [10, 26], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      data-fm-type="background"
      data-fm-element="Backdrop"
      style={{
        background: 'linear-gradient(135deg, #0b0f19 0%, #171e36 55%, #0f172a 100%)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 64,
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 18,
          maxWidth: 920,
        }}
      >
        <div
          data-fm-type="text"
          data-fm-element="Title"
          style={{
            transform: \`scale(\${titleScale})\`,
            fontSize: 72,
            fontWeight: 800,
            letterSpacing: '-0.03em',
            color: '#f8fafc',
            lineHeight: 1.08,
          }}
        >
          ${titleText}
        </div>
        <div
          data-fm-type="text"
          data-fm-element="Subtitle"
          style={{
            opacity: subtitleOpacity,
            fontSize: 28,
            fontWeight: 500,
            color: '#94a3b8',
            lineHeight: 1.4,
          }}
        >
          ${copy.blankSubtitle}
        </div>
      </div>
    </AbsoluteFill>
  );
}
`;
}

function buildStarterRootSource(options: {
  compositionId: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
}): string {
  const { compositionId, width, height, fps, durationInFrames } = options;
  return `import { Composition } from 'flowmotion';
import { ${compositionId} } from './compositions/${compositionId}.js';

export function Root() {
  return (
    <Composition
      id="${compositionId}"
      component={${compositionId}}
      width={${width}}
      height={${height}}
      fps={${fps}}
      durationInFrames={${durationInFrames}}
    />
  );
}
`;
}

/**
 * Resolves a unique PascalCase composition ID that does not collide with existing files or IDs.
 */
export function resolveUniqueCompositionId(
  existingNames: readonly string[],
  requestedId: string,
): string {
  const taken = new Set(existingNames.map((n) => n.toLowerCase()));
  if (!taken.has(requestedId.toLowerCase())) {
    return requestedId;
  }
  let suffix = 2;
  while (taken.has(`${requestedId}${suffix}`.toLowerCase())) {
    suffix++;
  }
  return `${requestedId}${suffix}`;
}

function collectRootCompositionIds(rootSource: string): string[] {
  const ids: string[] = [];
  const compRe = /<Composition\b[^>]*\bid\s*=\s*(?:['"]([^'"]+)['"]|\{\s*['"]([^'"]+)['"]\s*\})/g;
  let m: RegExpExecArray | null;
  while ((m = compRe.exec(rootSource)) !== null) {
    const id = m[1] ?? m[2];
    if (id) ids.push(id);
  }
  return ids;
}

/**
 * Inserts a new `<Composition ... />` registration and import into an existing `src/Root.tsx`
 * while keeping all existing compositions intact.
 */
export function insertCompositionIntoRootSource(
  rootSource: string,
  options: {
    compositionId: string;
    width: number;
    height: number;
    fps: number;
    durationInFrames: number;
  },
): string {
  const { compositionId, width, height, fps, durationInFrames } = options;
  const importStmt = `import { ${compositionId} } from './compositions/${compositionId}.js';`;
  const jsxTag = `<Composition\n        id="${compositionId}"\n        component={${compositionId}}\n        width={${width}}\n        height={${height}}\n        fps={${fps}}\n        durationInFrames={${durationInFrames}}\n      />`;

  let next = rootSource;

  // Ensure `Composition` is imported from `'flowmotion'`
  const flowmotionImportRe = /^import\s*\{([^}]*)\}\s*from\s*(['"])flowmotion\2\s*;?/m;
  const fmMatch = next.match(flowmotionImportRe);
  if (fmMatch) {
    const specs = fmMatch[1]!.split(',').map((s) => s.trim()).filter(Boolean);
    if (!specs.some((s) => s === 'Composition' || s.startsWith('Composition '))) {
      specs.unshift('Composition');
      next = next.replace(
        flowmotionImportRe,
        `import { ${specs.join(', ')} } from ${fmMatch[2]}flowmotion${fmMatch[2]};`,
      );
    }
  } else if (!/\bimport\b[^;]*\bComposition\b[^;]*['"]flowmotion['"]/.test(next)) {
    next = `import { Composition } from 'flowmotion';\n${next}`;
  }

  // Add component import after the last top-level import line if not already present
  const compImportCheckRe = new RegExp(`\\bimport\\b[^;]*\\b${escapeRegExp(compositionId)}\\b`);
  if (!compImportCheckRe.test(next)) {
    const lines = next.split(/\r?\n/);
    let lastImportIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*import\s+/.test(lines[i]!)) {
        lastImportIdx = i;
      }
    }
    if (lastImportIdx >= 0) {
      lines.splice(lastImportIdx + 1, 0, importStmt);
      next = lines.join('\n');
    } else {
      next = `${importStmt}\n${next}`;
    }
  }

  // Replace `return null;` (e.g. empty Root after deleting all compositions)
  if (/return\s+null\s*;/.test(next)) {
    return next.replace(/return\s+null\s*;/, `return (\n    <>\n      ${jsxTag}\n    </>\n  );`);
  }

  // Insert inside existing fragment `<> ... </>`
  const fragmentMatch = next.match(/return\s*\(\s*<>/);
  if (fragmentMatch && fragmentMatch.index !== undefined) {
    const insertAt = fragmentMatch.index + fragmentMatch[0].length;
    return `${next.slice(0, insertAt)}\n      ${jsxTag}${next.slice(insertAt)}`;
  }

  // Wrap existing single root JSX element (`<Composition ... />` or `<Folder ...>`) inside `<>...</>`
  const returnParenMatch = next.match(/return\s*\(/);
  if (returnParenMatch && returnParenMatch.index !== undefined) {
    const parenOpen = next.indexOf('(', returnParenMatch.index);
    let depth = 0;
    let quote: string | null = null;
    let parenClose = -1;
    for (let i = parenOpen; i < next.length; i++) {
      const ch = next[i]!;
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
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) {
          parenClose = i;
          break;
        }
      }
    }
    if (parenClose > parenOpen) {
      const inner = next.slice(parenOpen + 1, parenClose).trim();
      return `${next.slice(0, parenOpen + 1)}\n    <>\n      ${jsxTag}\n      ${inner}\n    </>\n  ${next.slice(parenClose)}`;
    }
  }

  return next;
}

/**
 * Clamps a single `<Composition id="..." durationInFrames={N} />` inside `src/Root.tsx`
 * so its duration does not exceed `maxDurationSeconds * fps` (default 300s).
 */
export function clampSingleClipDurationInRootSource(
  rootSource: string,
  compositionId: string,
  maxDurationSeconds = MAX_SINGLE_CLIP_DURATION_SECONDS,
): { content: string; clamped: boolean; durationInFrames?: number } {
  const escapedId = escapeRegExp(compositionId);
  const idCheckRe = new RegExp(
    `\\bid\\s*=\\s*(?:["']${escapedId}["']|\\{\\s*["']${escapedId}["']\\s*\\})`,
  );
  const compRe = /<Composition\b/g;
  let m: RegExpExecArray | null;

  while ((m = compRe.exec(rootSource)) !== null) {
    let i = m.index + m[0].length;
    let braceDepth = 0;
    let quote: string | null = null;
    let closeIdx = -1;
    while (i < rootSource.length) {
      const ch = rootSource[i]!;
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
      else if (braceDepth === 0 && ch === '>') {
        closeIdx = i;
        break;
      }
      i++;
    }
    if (closeIdx === -1) continue;

    const tagText = rootSource.slice(m.index, closeIdx + 1);
    if (!idCheckRe.test(tagText)) continue;

    const fpsMatch = tagText.match(/\bfps\s*=\s*(?:\{\s*(\d+)\s*\}|(\d+))/);
    const fps = Math.max(1, Number(fpsMatch?.[1] ?? fpsMatch?.[2] ?? 30));
    const maxFrames = Math.max(1, Math.round(fps * maxDurationSeconds));

    const durMatch = tagText.match(/(\bdurationInFrames\s*=\s*)(\{\s*(\d+)\s*\}|(\d+))/);
    if (!durMatch) {
      return { content: rootSource, clamped: false };
    }
    const existingDur = Number(durMatch[3] ?? durMatch[4]);
    if (!Number.isFinite(existingDur) || existingDur <= maxFrames) {
      return { content: rootSource, clamped: false, durationInFrames: existingDur };
    }

    const updatedTag = `${tagText.slice(0, durMatch.index!)}${durMatch[1]}{${maxFrames}}${tagText.slice(durMatch.index! + durMatch[0].length)}`;
    return {
      content: `${rootSource.slice(0, m.index)}${updatedTag}${rootSource.slice(closeIdx + 1)}`,
      clamped: true,
      durationInFrames: maxFrames,
    };
  }

  return { content: rootSource, clamped: false };
}

/**
 * Creates a new starter composition in `src/compositions/` and registers it in `src/Root.tsx`
 * (keeping previous videos intact unless `clearExisting: true` is passed), with snapshot Undo.
 */
export async function resetWorkspaceForNewVideo(options: {
  projectRoot: string;
  compositionId?: string;
  width?: number;
  height?: number;
  fps?: number;
  durationInFrames?: number;
  theme?: NewVideoThemeId;
  language?: string;
  clearExisting?: boolean;
  allowedCompositionIds?: ReadonlySet<string>;
  ownerUserId?: string;
  snapshotStore: WorkspaceSnapshotStore;
}): Promise<NewVideoResponse & { changedAbsPaths: string[]; clearedCompositionIds: string[] }> {
  const rootAbs = resolve(options.projectRoot);
  const requestedId = sanitizeCompositionId(options.compositionId);
  const width = clampInt(options.width, 1280, 160, 4096);
  const height = clampInt(options.height, 720, 160, 4096);
  const fps = clampInt(options.fps, 30, 1, 120);
  const maxDurationFrames = Math.max(1, Math.round(fps * MAX_SINGLE_CLIP_DURATION_SECONDS));
  const durationInFrames = clampInt(options.durationInFrames, 120, 1, maxDurationFrames);

  const existingCompFiles = await listFilesRecursive(join(rootAbs, 'src', 'compositions'), rootAbs);
  const hasRootTs = existsSync(join(rootAbs, 'src', 'Root.ts'));
  const hasRootTsx = existsSync(join(rootAbs, 'src', 'Root.tsx'));
  const rootPath = hasRootTs && !hasRootTsx ? 'src/Root.ts' : 'src/Root.tsx';
  const rootAbsPath = join(rootAbs, rootPath);
  const existingRootContent = existsSync(rootAbsPath) ? await readFile(rootAbsPath, 'utf8') : null;

  const clearExisting = options.clearExisting === true;
  const scopedOwned = options.allowedCompositionIds;

  // Determine which existing compositions remain so IDs never collide with another user's videos
  const existingStems = existingCompFiles.map(
    (p) => p.split('/').pop()?.replace(/\.(tsx?|jsx?)$/i, '') ?? p,
  );
  const existingRootIds = existingRootContent ? collectRootCompositionIds(existingRootContent) : [];

  const clearedCompositionIds: string[] = [];
  let deletes: string[] = [];
  let preservedStems: string[] = [];
  let preservedRootIds: string[] = [];
  let rootBaseAfterClear = existingRootContent;

  if (clearExisting) {
    if (scopedOwned) {
      const ownedLower = new Set(Array.from(scopedOwned, (id) => id.toLowerCase()));
      deletes = existingCompFiles.filter((fileRel) => {
        const stem = fileRel.split('/').pop()?.replace(/\.(tsx?|jsx?)$/i, '').toLowerCase() ?? '';
        return ownedLower.has(stem);
      });
      preservedStems = existingStems.filter((s) => !ownedLower.has(s.toLowerCase()));
      preservedRootIds = existingRootIds.filter((id) => !ownedLower.has(id.toLowerCase()));
      for (const ownedId of scopedOwned) {
        clearedCompositionIds.push(ownedId);
        if (rootBaseAfterClear) {
          const removed = removeCompositionFromRootSource(rootBaseAfterClear, ownedId);
          if (removed) {
            rootBaseAfterClear = removed.content;
          }
        }
      }
    } else {
      deletes = existingCompFiles;
      clearedCompositionIds.push(...new Set([...existingStems, ...existingRootIds]));
    }
  } else {
    preservedStems = existingStems;
    preservedRootIds = existingRootIds;
  }

  const compositionId =
    clearExisting && !scopedOwned
      ? requestedId
      : resolveUniqueCompositionId([...preservedStems, ...preservedRootIds], requestedId);

  const targetCompPath = `src/compositions/${compositionId}.tsx`;
  const nextRootContent =
    (!clearExisting || Boolean(scopedOwned)) && rootBaseAfterClear
      ? insertCompositionIntoRootSource(rootBaseAfterClear, {
          compositionId,
          width,
          height,
          fps,
          durationInFrames,
        })
      : buildStarterRootSource({
          compositionId,
          width,
          height,
          fps,
          durationInFrames,
        });

  const result = await options.snapshotStore.applyWorkspaceChanges(
    rootAbs,
    {
      writes: [
        {
          path: targetCompPath,
          content: buildStarterCompositionSource(
            compositionId,
            options.theme ?? 'blank',
            options.language,
          ),
        },
        {
          path: rootPath,
          content: nextRootContent,
        },
      ],
      deletes,
    },
    options.ownerUserId,
  );

  return {
    compositionId,
    createdFiles: result.applied.map((f) => f.path),
    removedFiles: result.removed,
    snapshotId: result.snapshotId,
    changedAbsPaths: result.changedAbsPaths,
    clearedCompositionIds,
  };
}

export const createNewVideoInWorkspace = resetWorkspaceForNewVideo;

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

function parseImportClause(clause: string): {
  defaultName?: string;
  named: Array<{ raw: string; local: string }>;
} {
  let defaultName: string | undefined;
  const named: Array<{ raw: string; local: string }> = [];

  const braceStart = clause.indexOf('{');
  const braceEnd = clause.lastIndexOf('}');
  if (braceStart >= 0 && braceEnd > braceStart) {
    const before = clause.slice(0, braceStart).replace(/,\s*$/, '').trim();
    if (before && /^[A-Za-z_$][\w$]*$/.test(before)) {
      defaultName = before;
    }
    const inside = clause.slice(braceStart + 1, braceEnd);
    for (const part of inside.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const asMatch = trimmed.match(/^(?:type\s+)?([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/);
      if (asMatch) {
        named.push({
          raw: trimmed,
          local: asMatch[2] ?? asMatch[1]!,
        });
      }
    }
  } else {
    const trimmed = clause.trim();
    if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) {
      defaultName = trimmed;
    }
  }

  return { defaultName, named };
}

/**
 * Removes `<Composition id={compositionId} ... />` from `src/Root.tsx`, cleans up empty
 * `<Folder>` wrappers or empty JSX returns, and prunes newly unused imports.
 */
export function removeCompositionFromRootSource(
  rootSource: string,
  compositionId: string,
): { content: string; unusedImportSpecifiers: string[] } | null {
  if (!compositionId) return null;

  const compRe = /<Composition(?=\s)/g;
  const idRe = new RegExp(
    `\\bid\\s*=\\s*(?:['"]${escapeRegExp(compositionId)}['"]|\\{\\s*['"]${escapeRegExp(compositionId)}['"]\\s*\\})`,
  );

  let targetStart = -1;
  let targetEnd = -1;
  let m: RegExpExecArray | null;

  while ((m = compRe.exec(rootSource)) !== null) {
    const openEnd = findTagOpenEnd(rootSource, m.index);
    if (openEnd === -1) continue;

    const openTag = rootSource.slice(m.index, openEnd + 1);
    if (!idRe.test(openTag)) continue;

    targetStart = m.index;
    if (rootSource[openEnd - 1] === '/') {
      targetEnd = openEnd + 1;
    } else {
      const closeTag = '</Composition>';
      const closeIdx = rootSource.indexOf(closeTag, openEnd + 1);
      targetEnd = closeIdx >= 0 ? closeIdx + closeTag.length : openEnd + 1;
    }
    break;
  }

  if (targetStart === -1 || targetEnd === -1) {
    return null;
  }

  // Expand to remove leading line indentation & trailing newline when tag occupies whole lines
  let cutStart = targetStart;
  const lineStart = rootSource.lastIndexOf('\n', targetStart - 1) + 1;
  if (/^[ \t]*$/.test(rootSource.slice(lineStart, targetStart))) {
    cutStart = lineStart;
  }

  let cutEnd = targetEnd;
  const afterTag = rootSource.slice(targetEnd);
  const trailingNewlineMatch = afterTag.match(/^[ \t]*\r?\n/);
  if (trailingNewlineMatch && cutStart === lineStart) {
    cutEnd += trailingNewlineMatch[0].length;
  }

  let next = `${rootSource.slice(0, cutStart)}${rootSource.slice(cutEnd)}`;

  // Collapse any <Folder> elements left empty after deletion
  const emptyFolderRe = /[ \t]*<Folder\b[^>]*>\s*<\/Folder>[ \t]*(?:\r?\n)?/g;
  while (emptyFolderRe.test(next)) {
    next = next.replace(emptyFolderRe, '');
  }

  // Collapse empty JSX fragments or empty return(...) blocks to `return null;`
  next = next.replace(/return\s*\(\s*(?:<>\s*<\/\s*>\s*)?\)\s*;/g, 'return null;');

  // Prune unused imports based on remaining non-import source body
  const importLineRe = /^import\s+(?!type\s+)(.+?)\s+from\s+(['"])([^'"]+)\2\s*;?\s*$/;
  const lines = next.split(/\r?\n/);
  const nonImportBody = lines
    .filter((line) => !importLineRe.test(line.trim()))
    .join('\n');

  const unusedImportSpecifiers: string[] = [];
  const prunedLines: string[] = [];

  for (const line of lines) {
    const im = line.trim().match(importLineRe);
    if (!im) {
      prunedLines.push(line);
      continue;
    }

    const clause = im[1]!;
    const quote = im[2]!;
    const specifier = im[3]!;
    const parsed = parseImportClause(clause);

    // Leave side-effect, namespace (* as X), or unparsed imports untouched
    if (!parsed.defaultName && parsed.named.length === 0) {
      prunedLines.push(line);
      continue;
    }

    const isUsed = (ident: string) =>
      new RegExp(`\\b${escapeRegExp(ident)}\\b`).test(nonImportBody);

    const keptDefault = parsed.defaultName && isUsed(parsed.defaultName) ? parsed.defaultName : undefined;
    const keptNamed = parsed.named.filter((n) => isUsed(n.local));

    if (!keptDefault && keptNamed.length === 0) {
      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        unusedImportSpecifiers.push(specifier);
      }
      continue;
    }

    const parts: string[] = [];
    if (keptDefault) parts.push(keptDefault);
    if (keptNamed.length > 0) parts.push(`{ ${keptNamed.map((n) => n.raw).join(', ')} }`);
    prunedLines.push(`import ${parts.join(', ')} from ${quote}${specifier}${quote};`);
  }

  return {
    content: prunedLines.join('\n').replace(/\n{3,}/g, '\n\n'),
    unusedImportSpecifiers,
  };
}

/**
 * Deletes a composition registration from `src/Root.tsx` (and optionally removes its
 * unreferenced file under `src/compositions/`), saving a revertible snapshot.
 */
export async function deleteCompositionFromWorkspace(options: {
  projectRoot: string;
  compositionId: string;
  deleteFile?: boolean;
  ownerUserId?: string;
  snapshotStore: WorkspaceSnapshotStore;
}): Promise<DeleteCompositionResponse & { changedAbsPaths: string[] }> {
  const rootAbs = resolve(options.projectRoot);
  const rootCandidates = ['src/Root.tsx', 'src/Root.ts'];
  const rootPath = rootCandidates.find((rel) => existsSync(join(rootAbs, rel)));
  if (!rootPath) {
    throw new Error('Could not find src/Root.tsx or src/Root.ts in project.');
  }

  const rootContent = await readFile(join(rootAbs, rootPath), 'utf8');
  const updated = removeCompositionFromRootSource(rootContent, options.compositionId);
  if (!updated) {
    throw new Error(`Composition "${options.compositionId}" not found in ${rootPath}.`);
  }

  const deletes: string[] = [];
  if (options.deleteFile !== false && updated.unusedImportSpecifiers.length > 0) {
    const allSrcFiles = await listFilesRecursive(join(rootAbs, 'src'), rootAbs);
    const otherSrcFiles = allSrcFiles.filter((p) => p !== rootPath);

    for (const spec of updated.unusedImportSpecifiers) {
      const normalized = spec.replace(/^\.\//, '');
      if (!normalized.startsWith('compositions/')) {
        continue;
      }
      const stem = normalized.replace(/\.(tsx?|jsx?)$/i, '');
      const candidates = [`src/${stem}.tsx`, `src/${stem}.ts`, `src/${stem}.jsx`, `src/${stem}.js`];
      const existingFile = candidates.find((c) => existsSync(join(rootAbs, c)));
      if (!existingFile) {
        continue;
      }

      const checked = validateProjectRelativePath(rootAbs, existingFile);
      const baseStem = stem.split('/').pop() ?? '';
      let referencedElsewhere = false;
      for (const otherRel of otherSrcFiles) {
        if (otherRel === checked.relPosix) continue;
        const otherContent = await readFile(join(rootAbs, otherRel), 'utf8');
        if (baseStem && otherContent.includes(baseStem)) {
          referencedElsewhere = true;
          break;
        }
      }
      if (!referencedElsewhere) {
        deletes.push(checked.relPosix);
      }
    }
  }

  const result = await options.snapshotStore.applyWorkspaceChanges(
    rootAbs,
    {
      writes: [{ path: rootPath, content: updated.content }],
      deletes,
    },
    options.ownerUserId,
  );

  return {
    compositionId: options.compositionId,
    updatedRootFile: rootPath,
    removedFiles: result.removed,
    snapshotId: result.snapshotId,
    changedAbsPaths: result.changedAbsPaths,
  };
}

/**
 * Deletes multiple compositions owned by a deleted user from `src/Root.tsx` and `src/compositions/`.
 */
export async function deleteCompositionsForUser(
  projectRoot: string,
  compositionIds: readonly string[],
): Promise<string[]> {
  if (compositionIds.length === 0) return [];
  const tempSnapshots = new WorkspaceSnapshotStore();
  const changed = new Set<string>();
  for (const compId of compositionIds) {
    try {
      const res = await deleteCompositionFromWorkspace({
        projectRoot,
        compositionId: compId,
        deleteFile: true,
        snapshotStore: tempSnapshots,
      });
      for (const absPath of res.changedAbsPaths) {
        changed.add(absPath);
      }
    } catch {
      // Ignore compositions already removed from Root.tsx or disk
    }
  }
  return Array.from(changed);
}
