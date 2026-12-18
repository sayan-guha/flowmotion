import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { extname, isAbsolute, join, normalize, relative, resolve } from 'node:path';
import type { TimelineConfig } from '../../core/timeline.js';
import type {
  NewVideoThemeId,
  PersistedChatEntry,
  PersistedNarrationItem,
  PersistedUploadedFile,
  PersistedVideoRecord,
  SavedAttachmentInfo,
  VideoLibraryItem,
} from './types.js';

interface StudioSessionsFile {
  version: 1;
  videos: Record<string, PersistedVideoRecord>;
}

const SESSIONS_REL_PATH = join('.flowmotion', 'studio-sessions.json');
const MAX_STORED_ENTRIES_PER_VIDEO = 120;

export function sanitizeUserNamespace(userId: string): string {
  return userId.trim().replace(/[^a-zA-Z0-9._-]+/g, '_') || 'default';
}

function resolveUserSessionsPath(projectRoot: string, userId?: string): string {
  const root = resolve(projectRoot);
  if (userId && userId.trim()) {
    return join(root, '.flowmotion', 'users', sanitizeUserNamespace(userId), 'studio-sessions.json');
  }
  return join(root, SESSIONS_REL_PATH);
}

/**
 * One-time migration of legacy single-tenant `.flowmotion/studio-sessions.json` into the
 * initial Admin's per-user namespace when setting up authentication on an existing project.
 */
export async function migrateLegacySessionsToUser(
  projectRoot: string,
  adminUserId: string,
): Promise<void> {
  const legacyPath = resolveUserSessionsPath(projectRoot);
  const targetPath = resolveUserSessionsPath(projectRoot, adminUserId);
  if (!existsSync(legacyPath) || existsSync(targetPath)) {
    return;
  }
  await mkdir(join(resolve(projectRoot), '.flowmotion', 'users', sanitizeUserNamespace(adminUserId)), {
    recursive: true,
  });
  await copyFile(legacyPath, targetPath);
}

/**
 * Moves selected video session histories/files metadata from a deleted user to another user
 * (e.g., reassigning a deleted user's compositions to an Admin).
 */
export async function moveUserSessionsToUser(
  projectRoot: string,
  fromUserId: string,
  toUserId: string,
  compositionIds: readonly string[],
): Promise<void> {
  if (compositionIds.length === 0) return;
  const fromStore = new StudioSessionStore(projectRoot, fromUserId);
  const toStore = new StudioSessionStore(projectRoot, toUserId);
  const fromData = await fromStore.loadAll();
  const toData = await toStore.loadAll();

  let changedTo = false;
  let changedFrom = false;
  for (const compId of compositionIds) {
    const rec = fromData.videos[compId];
    if (rec) {
      toData.videos[compId] = rec;
      delete fromData.videos[compId];
      changedTo = true;
      changedFrom = true;
    }
  }
  if (changedTo) {
    await toStore.saveAll(toData);
  }
  if (changedFrom) {
    await fromStore.saveAll(fromData);
  }
}

function mergeUploadedFiles(
  existing: PersistedUploadedFile[],
  incoming: PersistedUploadedFile[],
): PersistedUploadedFile[] {
  if (incoming.length === 0) return existing;
  const map = new Map<string, PersistedUploadedFile>();
  for (const item of existing) {
    const key = item.publicPath ?? item.storedRelPath ?? item.id ?? item.name;
    map.set(key, item);
  }
  for (const item of incoming) {
    const key = item.publicPath ?? item.storedRelPath ?? item.id ?? item.name;
    map.set(key, item);
  }
  return Array.from(map.values());
}

export function savedAssetsToUploadedFiles(
  assets: readonly SavedAttachmentInfo[],
  uploadedAt = Date.now(),
): PersistedUploadedFile[] {
  return assets.map((asset) => ({
    id: `file-${randomUUID()}`,
    name: asset.name,
    kind: asset.kind,
    mimeType: asset.mimeType,
    size: asset.size,
    publicPath: asset.publicPath,
    storedRelPath: asset.storedRelPath,
    extractedPreview: asset.extractedPreview,
    pageCount: asset.pageCount,
    uploadedAt,
  }));
}

/**
 * Formats a concise prompt context section describing files previously uploaded for a video,
 * omitting any file re-attached in the current turn.
 */
export function buildPersistedFilesPromptContext(
  record: PersistedVideoRecord,
  currentAssetNames: ReadonlySet<string> = new Set(),
): string {
  const previous = record.uploadedFiles.filter(
    (f) => !currentAssetNames.has(f.name) && !currentAssetNames.has(f.publicPath ?? ''),
  );
  if (previous.length === 0) return '';

  const lines = [
    '',
    `## Previously Uploaded Material for "${record.compositionId}"`,
    'These files were uploaded earlier in this video conversation and remain available:',
  ];

  for (const file of previous) {
    if (file.kind === 'image' && file.publicPath) {
      lines.push(
        `- Image "${file.name}" (${file.mimeType}) available via \`staticFile('${file.publicPath}')\``,
      );
    } else if (file.extractedPreview) {
      lines.push(
        `- ${file.kind.toUpperCase()} "${file.name}"${file.pageCount ? ` (${file.pageCount} pages)` : ''} excerpt:\n\`\`\`\n${file.extractedPreview}\n\`\`\``,
      );
    } else {
      lines.push(`- ${file.kind.toUpperCase()} "${file.name}"`);
    }
  }

  return lines.join('\n');
}

/**
 * Resolves and validates a stored `.flowmotion/uploads/<file>` path safely inside `projectRoot`.
 * When `userId` is provided, restricts user-scoped `.flowmotion/uploads/<userId>/...` paths to that user.
 */
export function resolvePersistedUploadPath(
  projectRoot: string,
  rawRelPath: string,
  userId?: string,
): string {
  const cleaned = rawRelPath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (!cleaned.startsWith('.flowmotion/uploads/')) {
    throw new Error('Access denied: path must reside under .flowmotion/uploads/.');
  }
  const rootAbs = resolve(projectRoot);
  const abs = normalize(resolve(rootAbs, cleaned));
  const rel = relative(join(rootAbs, '.flowmotion', 'uploads'), abs).replace(/\\/g, '/');
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error('Invalid persisted upload path.');
  }
  if (userId && userId.trim()) {
    const safeUser = sanitizeUserNamespace(userId);
    const segments = rel.split('/');
    // Legacy flat files `.flowmotion/uploads/<file>` (migrated to Admin) have 1 segment;
    // per-user files live under `.flowmotion/uploads/<userId>/<file>`.
    if (segments.length > 1 && segments[0] !== safeUser) {
      throw new Error('Access denied: uploaded file belongs to another user.');
    }
  }
  return abs;
}

export function inferMimeFromFilename(filename: string): string {
  const ext = extname(filename).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.md' || ext === '.markdown') return 'text/markdown; charset=utf-8';
  if (ext === '.json') return 'application/json; charset=utf-8';
  if (ext === '.csv') return 'text/csv; charset=utf-8';
  if (ext === '.html') return 'text/html; charset=utf-8';
  if (ext === '.css') return 'text/css; charset=utf-8';
  if (ext === '.svg') return 'image/svg+xml';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'text/plain; charset=utf-8';
}

function createEmptyRecord(compositionId: string, now = Date.now()): PersistedVideoRecord {
  return {
    compositionId,
    createdAt: now,
    updatedAt: now,
    narrations: [],
    entries: [],
    uploadedFiles: [],
  };
}

/**
 * Disk-backed per-video persistence for Studio AI conversations, uploaded guides/images,
 * and video library metadata (`<projectRoot>/.flowmotion/studio-sessions.json`).
 */
export class StudioSessionStore {
  private readonly storePath: string;
  private readonly projectRoot: string;
  readonly userId?: string;

  constructor(projectRoot: string, userId?: string) {
    this.projectRoot = resolve(projectRoot);
    this.userId = userId?.trim() || undefined;
    this.storePath = resolveUserSessionsPath(this.projectRoot, this.userId);
  }

  async loadAll(): Promise<StudioSessionsFile> {
    if (!existsSync(this.storePath)) {
      return { version: 1, videos: {} };
    }
    try {
      const raw = await readFile(this.storePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StudioSessionsFile>;
      if (!parsed || typeof parsed !== 'object' || !parsed.videos || typeof parsed.videos !== 'object') {
        return { version: 1, videos: {} };
      }
      return {
        version: 1,
        videos: parsed.videos,
      };
    } catch {
      return { version: 1, videos: {} };
    }
  }

  async saveAll(data: StudioSessionsFile): Promise<void> {
    const parent = this.userId
      ? join(this.projectRoot, '.flowmotion', 'users', sanitizeUserNamespace(this.userId))
      : join(this.projectRoot, '.flowmotion');
    await mkdir(parent, { recursive: true });
    await writeFile(this.storePath, JSON.stringify(data, null, 2), 'utf8');
  }

  async getSession(compositionId: string): Promise<PersistedVideoRecord> {
    const data = await this.loadAll();
    const found = data.videos[compositionId];
    if (!found) {
      return createEmptyRecord(compositionId);
    }
    return {
      ...found,
      narrations: Array.isArray(found.narrations) ? found.narrations : [],
      entries: Array.isArray(found.entries) ? found.entries : [],
      uploadedFiles: Array.isArray(found.uploadedFiles) ? found.uploadedFiles : [],
    };
  }

  async upsertVideoMeta(
    compositionId: string,
    meta: Partial<{
      theme: NewVideoThemeId;
      strictTheme: boolean;
      language: string;
      width: number;
      height: number;
      fps: number;
      durationInFrames: number;
      autoNarrate: boolean;
      narrationVoice: string;
      timelineConfig: TimelineConfig;
      createdAt: number;
      updatedAt: number;
    }>,
  ): Promise<PersistedVideoRecord> {
    const data = await this.loadAll();
    const now = Date.now();
    const existing = data.videos[compositionId] ?? createEmptyRecord(compositionId, meta.createdAt ?? now);
    const updated: PersistedVideoRecord = {
      ...existing,
      compositionId,
      theme: meta.theme ?? existing.theme,
      strictTheme: meta.strictTheme !== undefined ? meta.strictTheme : existing.strictTheme,
      language: meta.language ?? existing.language,
      width: meta.width ?? existing.width,
      height: meta.height ?? existing.height,
      fps: meta.fps ?? existing.fps,
      durationInFrames: meta.durationInFrames ?? existing.durationInFrames,
      autoNarrate: meta.autoNarrate !== undefined ? meta.autoNarrate : existing.autoNarrate,
      narrationVoice:
        meta.narrationVoice !== undefined ? meta.narrationVoice : existing.narrationVoice,
      timelineConfig: meta.timelineConfig ?? existing.timelineConfig,
      narrations: Array.isArray(existing.narrations) ? existing.narrations : [],
      createdAt: meta.createdAt ?? existing.createdAt,
      updatedAt: meta.updatedAt ?? now,
      entries: Array.isArray(existing.entries) ? existing.entries : [],
      uploadedFiles: Array.isArray(existing.uploadedFiles) ? existing.uploadedFiles : [],
    };
    data.videos[compositionId] = updated;
    await this.saveAll(data);
    return updated;
  }

  async addNarrations(
    compositionId: string,
    items: PersistedNarrationItem[],
    options?: { replaceAutoGenerated?: boolean },
  ): Promise<PersistedVideoRecord> {
    const data = await this.loadAll();
    const now = Date.now();
    const existing = data.videos[compositionId] ?? createEmptyRecord(compositionId, now);
    const current = Array.isArray(existing.narrations) ? existing.narrations : [];
    const retained = options?.replaceAutoGenerated
      ? current.filter((n) => !n.autoGenerated)
      : current;
    const byId = new Map<string, PersistedNarrationItem>();
    for (const item of retained) {
      byId.set(item.id, item);
    }
    for (const item of items) {
      byId.set(item.id, item);
    }
    const updated: PersistedVideoRecord = {
      ...existing,
      compositionId,
      updatedAt: now,
      narrations: Array.from(byId.values()).sort((a, b) => a.startFrame - b.startFrame),
    };
    data.videos[compositionId] = updated;
    await this.saveAll(data);
    return updated;
  }

  async updateNarration(
    compositionId: string,
    updatedItem: PersistedNarrationItem,
  ): Promise<PersistedVideoRecord> {
    const data = await this.loadAll();
    const now = Date.now();
    const existing = data.videos[compositionId] ?? createEmptyRecord(compositionId, now);
    const current = Array.isArray(existing.narrations) ? existing.narrations : [];
    const nextNarrations = current
      .map((item) => (item.id === updatedItem.id ? updatedItem : item))
      .sort((a, b) => a.startFrame - b.startFrame);
    const updated: PersistedVideoRecord = {
      ...existing,
      compositionId,
      updatedAt: now,
      narrations: nextNarrations,
    };
    data.videos[compositionId] = updated;
    await this.saveAll(data);
    return updated;
  }

  async removeNarration(
    compositionId: string,
    narrationId: string,
  ): Promise<PersistedVideoRecord> {
    const data = await this.loadAll();
    const now = Date.now();
    const existing = data.videos[compositionId] ?? createEmptyRecord(compositionId, now);
    const current = Array.isArray(existing.narrations) ? existing.narrations : [];
    const updated: PersistedVideoRecord = {
      ...existing,
      compositionId,
      updatedAt: now,
      narrations: current.filter((item) => item.id !== narrationId),
    };
    data.videos[compositionId] = updated;
    await this.saveAll(data);
    return updated;
  }

  async setNarrations(
    compositionId: string,
    narrations: PersistedNarrationItem[],
  ): Promise<PersistedVideoRecord> {
    const data = await this.loadAll();
    const now = Date.now();
    const existing = data.videos[compositionId] ?? createEmptyRecord(compositionId, now);
    const updated: PersistedVideoRecord = {
      ...existing,
      compositionId,
      updatedAt: now,
      narrations: [...narrations].sort((a, b) => a.startFrame - b.startFrame),
    };
    data.videos[compositionId] = updated;
    await this.saveAll(data);
    return updated;
  }

  async appendChatTurn(options: {
    compositionId: string;
    userEntry: PersistedChatEntry;
    assistantEntry: PersistedChatEntry;
    uploadedFiles?: PersistedUploadedFile[];
    carryFromCompositionId?: string;
  }): Promise<PersistedVideoRecord> {
    const data = await this.loadAll();
    const now = Date.now();
    const targetId = options.compositionId;

    const existing = data.videos[targetId] ?? createEmptyRecord(targetId, now);
    const baseEntries = Array.isArray(existing.entries) ? existing.entries : [];
    const baseFiles = Array.isArray(existing.uploadedFiles) ? existing.uploadedFiles : [];
    const nextEntries = [...baseEntries, options.userEntry, options.assistantEntry].slice(
      -MAX_STORED_ENTRIES_PER_VIDEO,
    );

    // If generated while another composition was open, carry over uploaded files for this turn
    const carriedFiles =
      options.carryFromCompositionId &&
      options.carryFromCompositionId !== targetId &&
      !data.videos[targetId]
        ? []
        : baseFiles;

    const carrySource =
      options.carryFromCompositionId && options.carryFromCompositionId !== targetId
        ? data.videos[options.carryFromCompositionId]
        : undefined;

    const nextFiles = mergeUploadedFiles(carriedFiles, options.uploadedFiles ?? []);
    const updated: PersistedVideoRecord = {
      ...existing,
      compositionId: targetId,
      theme: existing.theme ?? carrySource?.theme,
      strictTheme:
        existing.strictTheme !== undefined ? existing.strictTheme : carrySource?.strictTheme,
      language: existing.language ?? carrySource?.language,
      autoNarrate:
        existing.autoNarrate !== undefined ? existing.autoNarrate : carrySource?.autoNarrate,
      narrationVoice: existing.narrationVoice ?? carrySource?.narrationVoice,
      narrations: Array.isArray(existing.narrations) ? existing.narrations : [],
      updatedAt: now,
      lastPrompt: options.userEntry.content,
      entries: nextEntries,
      uploadedFiles: nextFiles,
    };

    data.videos[targetId] = updated;
    await this.saveAll(data);
    return updated;
  }

  async saveEntries(
    compositionId: string,
    entries: PersistedChatEntry[],
  ): Promise<PersistedVideoRecord> {
    const data = await this.loadAll();
    const now = Date.now();
    const existing = data.videos[compositionId] ?? createEmptyRecord(compositionId, now);
    const lastUser = [...entries].reverse().find((e) => e.role === 'user');
    const updated: PersistedVideoRecord = {
      ...existing,
      compositionId,
      updatedAt: now,
      lastPrompt: lastUser?.content,
      entries: entries.slice(-MAX_STORED_ENTRIES_PER_VIDEO),
    };
    data.videos[compositionId] = updated;
    await this.saveAll(data);
    return updated;
  }

  async removeUploadedFile(compositionId: string, fileId: string): Promise<PersistedVideoRecord> {
    const data = await this.loadAll();
    const now = Date.now();
    const existing = data.videos[compositionId] ?? createEmptyRecord(compositionId, now);
    const updated: PersistedVideoRecord = {
      ...existing,
      updatedAt: now,
      uploadedFiles: existing.uploadedFiles.filter((f) => f.id !== fileId),
    };
    data.videos[compositionId] = updated;
    await this.saveAll(data);
    return updated;
  }

  async deleteSession(compositionId: string): Promise<void> {
    const data = await this.loadAll();
    if (data.videos[compositionId]) {
      delete data.videos[compositionId];
      await this.saveAll(data);
    }
  }

  /**
   * Lists all video metadata merged with on-disk `src/compositions/` files,
   * sorted newest-first by `updatedAt`. When `ownedCompositionIds` is provided,
   * strictly filters results to only compositions owned by the active user.
   */
  async listVideoLibrary(options?: {
    ownedCompositionIds?: ReadonlySet<string>;
  }): Promise<VideoLibraryItem[]> {
    const ownedSet = options?.ownedCompositionIds;
    const data = await this.loadAll();
    const itemsMap = new Map<string, VideoLibraryItem>();

    for (const [id, rec] of Object.entries(data.videos)) {
      if (ownedSet && !ownedSet.has(id)) {
        continue;
      }
      const entries = Array.isArray(rec.entries) ? rec.entries : [];
      const uploadedFiles = Array.isArray(rec.uploadedFiles) ? rec.uploadedFiles : [];
      itemsMap.set(id, {
        compositionId: id,
        theme: rec.theme,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        width: rec.width,
        height: rec.height,
        fps: rec.fps,
        durationInFrames: rec.durationInFrames,
        messageCount: entries.length,
        uploadCount: uploadedFiles.length,
        lastPrompt: rec.lastPrompt,
        uploadedFiles,
      });
    }

    const compDir = join(this.projectRoot, 'src', 'compositions');
    if (existsSync(compDir)) {
      const entries = await readdir(compDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !/\.(tsx?|jsx?)$/i.test(entry.name)) continue;
        const compId = entry.name.replace(/\.(tsx?|jsx?)$/i, '');
        if (ownedSet && !ownedSet.has(compId)) {
          continue;
        }
        if (!itemsMap.has(compId)) {
          try {
            const st = await stat(join(compDir, entry.name));
            itemsMap.set(compId, {
              compositionId: compId,
              createdAt: st.birthtimeMs || st.mtimeMs,
              updatedAt: st.mtimeMs,
              messageCount: 0,
              uploadCount: 0,
              uploadedFiles: [],
            });
          } catch {
            // Skip unreadable file
          }
        }
      }
    }

    if (ownedSet) {
      for (const id of ownedSet) {
        if (!itemsMap.has(id)) {
          const now = Date.now();
          itemsMap.set(id, {
            compositionId: id,
            createdAt: now,
            updatedAt: now,
            messageCount: 0,
            uploadCount: 0,
            uploadedFiles: [],
          });
        }
      }
    }

    return Array.from(itemsMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }
}
