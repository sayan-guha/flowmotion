import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClipboardEvent, DragEvent, KeyboardEvent } from 'react';
import type {
  AdminAiSettingsResponse,
  AiChatMessage,
  AiChatResponseType,
  AiChatStage,
  AiClarifyingQuestion,
  AiGenerateResponse,
  AiListModelsResponse,
  AiModelOption,
  AiPromptAttachment,
  AiProviderId,
  AiProviderSettings,
  AiStatusResponse,
  AiTargetElement,
  AppliedFileChange,
  NewVideoThemeId,
  PersistedChatEntry,
  PersistedUploadedFile,
  PersistedVideoRecord,
  ProviderStatus,
  PublicAdminAiSettings,
  SavedAttachmentInfo,
  ThemeComplianceSummary,
  VideoStoryboard,
} from '../renderer/ai/types.js';
import { StoryboardEditorDialog } from './StoryboardEditorDialog.js';

const CHAT_THEME_OPTIONS: Array<{ id: NewVideoThemeId; label: string }> = [
  { id: 'blank', label: 'Blank Canvas' },
  { id: 'stick', label: 'Stick Animation' },
  { id: 'conversation', label: 'Conversation (Characters)' },
  { id: 'text-image', label: 'Text & Image Slideshow' },
  { id: 'charts', label: 'Data & Charts' },
];

const CHAT_LANGUAGE_OPTIONS: Array<{ name: string; label: string }> = [
  { name: 'English', label: 'English' },
  { name: 'Hindi', label: 'Hindi (हिन्दी)' },
  { name: 'Spanish', label: 'Spanish (Español)' },
  { name: 'French', label: 'French (Français)' },
  { name: 'German', label: 'German (Deutsch)' },
  { name: 'Portuguese', label: 'Portuguese (Português)' },
  { name: 'Italian', label: 'Italian (Italiano)' },
  { name: 'Japanese', label: 'Japanese (日本語)' },
  { name: 'Korean', label: 'Korean (한국어)' },
  { name: 'Chinese (Mandarin)', label: 'Chinese (中文)' },
  { name: 'Arabic', label: 'Arabic (العربية)' },
  { name: 'Bengali', label: 'Bengali (বাংলা)' },
  { name: 'Tamil', label: 'Tamil (தமிழ்)' },
  { name: 'Telugu', label: 'Telugu (తెలుగు)' },
  { name: 'Marathi', label: 'Marathi (मराठी)' },
  { name: 'Indonesian', label: 'Indonesian (Bahasa Indonesia)' },
  { name: 'Russian', label: 'Russian (Русский)' },
  { name: 'Turkish', label: 'Turkish (Türkçe)' },
  { name: 'Dutch', label: 'Dutch (Nederlands)' },
];

function getThemeLabel(id: NewVideoThemeId): string {
  return CHAT_THEME_OPTIONS.find((t) => t.id === id)?.label ?? id;
}
import type { ScannedSceneElement } from './scene-scanner.js';

const SETTINGS_STORAGE_KEY = 'flowmotion_ai_settings_v1';
export const CHAT_HISTORY_STORAGE_KEY = 'flowmotion_ai_chat_history_v1';
const VIDEO_SESSIONS_STORAGE_KEY = 'flowmotion_ai_video_sessions_v1';
const MAX_UI_ATTACHMENTS = 6;
const MAX_UI_FILE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_FILE_EXTENSIONS =
  'image/*,.pdf,.txt,.md,.markdown,.csv,.json,.xml,.yaml,.yml,.html,.css,.js,.ts,.tsx,.jsx';

interface PendingAttachment extends AiPromptAttachment {
  id: string;
  kind: 'image' | 'pdf' | 'text';
  previewUrl?: string;
}

interface UiSentAttachmentMeta {
  name: string;
  kind: 'image' | 'pdf' | 'text';
  size?: number;
}

interface UiChatEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  responseType?: AiChatResponseType;
  questions?: AiClarifyingQuestion[];
  questionsAnswered?: boolean;
  storyboard?: VideoStoryboard;
  storyboardEdited?: boolean;
  storyboardApproved?: boolean;
  targetLabel?: string;
  attachments?: UiSentAttachmentMeta[];
  savedAssets?: SavedAttachmentInfo[];
  compositionId?: string;
  files?: AppliedFileChange[];
  snapshotId?: string;
  reverted?: boolean;
  provider?: AiProviderId;
  model?: string;
  themeCompliance?: ThemeComplianceSummary;
}

const STARTER_PROMPTS = [
  'Create a sleek 4-second product launch intro with spring kinetic typography and glowing orbs.',
  'Create a 5-second animated data card counting up to 10,000 users with a progress bar.',
  'Update the current composition to add a subtle animated gradient border and smoother spring timing.',
];

const FALLBACK_PROVIDERS: ProviderStatus[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    configured: false,
    defaultModel: 'gemini-2.5-flash',
    envVar: 'GEMINI_API_KEY',
  },
  {
    id: 'openai',
    label: 'OpenAI / Compatible',
    configured: false,
    defaultModel: 'gpt-4o-mini',
    envVar: 'OPENAI_API_KEY',
    defaultBaseUrl: 'https://api.openai.com/v1',
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    configured: false,
    defaultModel: 'claude-3-5-sonnet-latest',
    envVar: 'ANTHROPIC_API_KEY',
  },
  {
    id: 'ollama',
    label: 'Ollama (Local)',
    configured: true,
    defaultModel: 'qwen2.5-coder:7b',
    envVar: 'OLLAMA_BASE_URL',
    defaultBaseUrl: 'http://127.0.0.1:11434',
  },
];

function safeReadStorage<T>(storage: 'local' | 'session', key: string, fallback: T): T {
  try {
    const store = storage === 'local' ? window.localStorage : window.sessionStorage;
    const raw = store.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteStorage(storage: 'local' | 'session', key: string, value: unknown): void {
  try {
    const store = storage === 'local' ? window.localStorage : window.sessionStorage;
    store.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota or disabled storage errors
  }
}

export interface ExternalTargetPromptRequest {
  id: number;
  prompt: string;
  targetElement: AiTargetElement;
}

export interface ConversationResetSignal {
  id: number;
  compositionId: string;
  snapshotId?: string;
  removedCount?: number;
  theme?: NewVideoThemeId;
  strictTheme?: boolean;
  language?: string;
}

export type BackgroundTaskStage = 'questions' | 'storyboard' | 'generate';

export interface ActiveBackgroundTask {
  taskId: string;
  compositionId: string;
  stage: BackgroundTaskStage;
  label: string;
  startedAt: number;
}

export interface BackgroundTaskCompletion {
  taskId: string;
  originCompositionId: string;
  compositionId?: string;
  stage: BackgroundTaskStage;
  responseType: AiChatResponseType;
  message: string;
}

export interface BackgroundTaskError {
  taskId: string;
  originCompositionId: string;
  stage: BackgroundTaskStage;
  error: string;
}

export interface AiChatPanelProps {
  activeCompositionId?: string;
  selectedElement?: ScannedSceneElement | null;
  currentFrame?: number;
  onClearSelectedElement?: () => void;
  externalPromptRequest?: ExternalTargetPromptRequest | null;
  resetSignal?: ConversationResetSignal | null;
  activeTasksByComp?: Record<string, ActiveBackgroundTask>;
  onBackgroundTaskStart?: (task: ActiveBackgroundTask) => void;
  onBackgroundTaskComplete?: (result: BackgroundTaskCompletion) => void;
  onBackgroundTaskError?: (err: BackgroundTaskError) => void;
  onCompositionCreated?: (compositionId: string) => void;
  onPreviewComposition?: (compositionId: string) => void;
  onVideoActivity?: (compositionId?: string) => void;
  apiBase?: string;
  storageNamespace?: string;
  canManageAiSettings?: boolean;
  adminManagedAi?: boolean;
}

interface LocalVideoSessionCache {
  entries: UiChatEntry[];
  uploadedFiles: PersistedUploadedFile[];
}

function scopeKey(base: string, namespace?: string): string {
  return namespace ? `${base}:${namespace}` : base;
}

function readLocalVideoSession(compKey: string, namespace?: string): LocalVideoSessionCache {
  const all = safeReadStorage<Record<string, LocalVideoSessionCache>>(
    'session',
    scopeKey(VIDEO_SESSIONS_STORAGE_KEY, namespace),
    {},
  );
  const found = all[compKey];
  if (found && Array.isArray(found.entries)) {
    return {
      entries: found.entries,
      uploadedFiles: Array.isArray(found.uploadedFiles) ? found.uploadedFiles : [],
    };
  }
  return { entries: [], uploadedFiles: [] };
}

function writeLocalVideoSession(
  compKey: string,
  session: LocalVideoSessionCache,
  namespace?: string,
): void {
  const storageKey = scopeKey(VIDEO_SESSIONS_STORAGE_KEY, namespace);
  const all = safeReadStorage<Record<string, LocalVideoSessionCache>>('session', storageKey, {});
  all[compKey] = session;
  safeWriteStorage('session', storageKey, all);
}

/**
 * Interactive AI Chat window inside Flowmotion Studio that generates and edits
 * composition TSX files directly in the project with one-click Undo.
 */
export function AiChatPanel({
  activeCompositionId,
  selectedElement = null,
  currentFrame = 0,
  onClearSelectedElement,
  externalPromptRequest = null,
  resetSignal = null,
  activeTasksByComp,
  onBackgroundTaskStart,
  onBackgroundTaskComplete,
  onBackgroundTaskError,
  onCompositionCreated,
  onPreviewComposition,
  onVideoActivity,
  apiBase = '',
  storageNamespace,
  canManageAiSettings = true,
  adminManagedAi = false,
}: AiChatPanelProps) {
  const activeKey = activeCompositionId || '__default__';
  const settingsKey = scopeKey(SETTINGS_STORAGE_KEY, storageNamespace);
  const chatHistoryKey = scopeKey(CHAT_HISTORY_STORAGE_KEY, storageNamespace);
  const ttsKeyStorage = scopeKey('flowmotion_tts_openai_key_v1', storageNamespace);

  const [providers, setProviders] = useState<ProviderStatus[]>(FALLBACK_PROVIDERS);
  const [settings, setSettings] = useState<AiProviderSettings>(() =>
    safeReadStorage<AiProviderSettings>('local', settingsKey, {
      provider: 'gemini',
    }),
  );
  const [showSettings, setShowSettings] = useState(false);

  const [entries, setEntries] = useState<UiChatEntry[]>(() => {
    const cached = readLocalVideoSession(activeKey, storageNamespace);
    if (cached.entries.length > 0) return cached.entries;
    return safeReadStorage<UiChatEntry[]>('session', chatHistoryKey, []);
  });
  const [persistedFiles, setPersistedFiles] = useState<PersistedUploadedFile[]>(() =>
    readLocalVideoSession(activeKey, storageNamespace).uploadedFiles,
  );
  const [prompt, setPrompt] = useState('');
  const [localTasksByComp, setLocalTasksByComp] = useState<Record<string, ActiveBackgroundTask>>(
    {},
  );
  const effectiveTasks = activeTasksByComp ?? localTasksByComp;
  const currentTask = effectiveTasks[activeKey];
  const isGenerating = Boolean(currentTask);
  const generatingStage = currentTask?.stage ?? null;
  const [guidedPlan, setGuidedPlan] = useState(true);
  const [questionAnswers, setQuestionAnswers] = useState<Record<string, Record<string, string>>>({});
  const [editingStoryboard, setEditingStoryboard] = useState<{
    entryId: string;
    storyboard: VideoStoryboard;
  } | null>(null);
  const [revertingId, setRevertingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedCodeIds, setExpandedCodeIds] = useState<Record<string, boolean>>({});
  const [expandedFullCodeIds, setExpandedFullCodeIds] = useState<Record<string, boolean>>({});
  const [expandedStoryboardIds, setExpandedStoryboardIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [availableModels, setAvailableModels] = useState<AiModelOption[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [useCustomModel, setUseCustomModel] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [activeTheme, setActiveTheme] = useState<NewVideoThemeId>('blank');
  const [strictTheme, setStrictTheme] = useState<boolean>(true);
  const [activeLanguage, setActiveLanguage] = useState<string>('English');
  const [resetBanner, setResetBanner] = useState<{
    compositionId: string;
    snapshotId?: string;
    removedCount?: number;
    reverted?: boolean;
  } | null>(null);
  const [revertingReset, setRevertingReset] = useState(false);
  const [serverAdminSettings, setServerAdminSettings] = useState<PublicAdminAiSettings | null>(
    null,
  );
  const [serverCanManage, setServerCanManage] = useState<boolean | null>(null);
  const [isSavingAdminSettings, setIsSavingAdminSettings] = useState(false);
  const [adminSaveNotice, setAdminSaveNotice] = useState<string | null>(null);
  const [adminSaveError, setAdminSaveError] = useState<string | null>(null);
  const effectiveCanManage = serverCanManage ?? canManageAiSettings;

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastHandledExternalIdRef = useRef<number | null>(null);
  const lastResetIdRef = useRef<number | null>(null);
  const lastResetCompIdRef = useRef<string | null>(null);
  const prevCompIdRef = useRef<string | undefined>(activeCompositionId);
  const activeKeyRef = useRef<string>(activeKey);
  const effectiveTasksRef = useRef<Record<string, ActiveBackgroundTask>>(effectiveTasks);
  const mountedRef = useRef<boolean>(true);
  const prevSessionWriteKeyRef = useRef<string>(activeKey);

  useEffect(() => {
    activeKeyRef.current = activeKey;
  }, [activeKey]);

  useEffect(() => {
    effectiveTasksRef.current = effectiveTasks;
  }, [effectiveTasks]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`${apiBase}/__flowmotion/api/ai/status`)
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as AiStatusResponse;
        if (cancelled || !Array.isArray(data.providers) || data.providers.length === 0) return;
        setProviders(data.providers);
        if (typeof data.canManageAiSettings === 'boolean') {
          setServerCanManage(data.canManageAiSettings);
        }
        if (data.adminSettings !== undefined) {
          setServerAdminSettings(data.adminSettings ?? null);
        }
        const canEdit =
          typeof data.canManageAiSettings === 'boolean'
            ? data.canManageAiSettings
            : canManageAiSettings;
        if (data.adminSettings) {
          const adminCfg = data.adminSettings;
          if (!canEdit) {
            setSettings({
              provider: adminCfg.provider,
              model: adminCfg.model,
              temperature: adminCfg.temperature,
            });
            return;
          }
          setSettings((prev) => ({
            ...prev,
            provider: adminCfg.provider,
            ...(adminCfg.model ? { model: adminCfg.model } : {}),
            ...(adminCfg.baseUrl ? { baseUrl: adminCfg.baseUrl } : {}),
            ...(adminCfg.temperature !== undefined ? { temperature: adminCfg.temperature } : {}),
          }));
          return;
        }
        setSettings((prev) => {
          const hasStored = Boolean(
            safeReadStorage<AiProviderSettings | null>('local', settingsKey, null),
          );
          if (hasStored && canEdit) return prev;
          return { ...prev, provider: data.defaultProvider };
        });
      })
      .catch(() => {
        // Studio may be rendered standalone without dev server AI middleware
      });
    return () => {
      cancelled = true;
    };
  }, [apiBase, canManageAiSettings, settingsKey, storageNamespace]);

  const prevNamespaceRef = useRef(storageNamespace);
  useEffect(() => {
    if (prevNamespaceRef.current === storageNamespace) return;
    prevNamespaceRef.current = storageNamespace;
    setSettings(
      safeReadStorage<AiProviderSettings>('local', settingsKey, {
        provider: providers[0]?.id ?? 'gemini',
      }),
    );
    const cached = readLocalVideoSession(activeKey, storageNamespace);
    setEntries(cached.entries);
    setPersistedFiles(cached.uploadedFiles);
    setPrompt('');
    setPendingAttachments([]);
    setError(null);
  }, [activeKey, providers, settingsKey, storageNamespace]);

  useEffect(() => {
    safeWriteStorage('local', settingsKey, settings);
  }, [settings, settingsKey]);

  useEffect(() => {
    if (prevSessionWriteKeyRef.current !== activeKey) {
      prevSessionWriteKeyRef.current = activeKey;
      return;
    }
    safeWriteStorage('session', chatHistoryKey, entries);
    writeLocalVideoSession(activeKey, { entries, uploadedFiles: persistedFiles }, storageNamespace);
  }, [activeKey, chatHistoryKey, entries, persistedFiles, storageNamespace]);

  // Load persisted conversation & uploaded files when active composition changes
  useEffect(() => {
    const prevCompId = prevCompIdRef.current;
    prevCompIdRef.current = activeCompositionId;

    const switchedBetweenComps =
      prevCompId !== undefined &&
      activeCompositionId !== undefined &&
      prevCompId !== activeCompositionId;

    if (switchedBetweenComps && activeCompositionId) {
      const cached = readLocalVideoSession(activeCompositionId, storageNamespace);
      setEntries(cached.entries);
      setPersistedFiles(cached.uploadedFiles);
      setPrompt('');
      setPendingAttachments([]);
      setError(null);
      setExpandedCodeIds({});
      setQuestionAnswers({});
      setEditingStoryboard(null);
      if (lastResetCompIdRef.current !== activeCompositionId) {
        setResetBanner(null);
      }
    }

    if (!activeCompositionId) {
      return;
    }

    let cancelled = false;
    fetch(`${apiBase}/__flowmotion/api/ai/session/${encodeURIComponent(activeCompositionId)}`)
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as PersistedVideoRecord;
        if (cancelled || !data || !Array.isArray(data.entries)) return;
        const resolvedSessionTheme: NewVideoThemeId = data.theme ?? 'blank';
        setActiveTheme(resolvedSessionTheme);
        setStrictTheme(
          data.strictTheme !== undefined
            ? data.strictTheme
            : resolvedSessionTheme !== 'blank',
        );
        setActiveLanguage(data.language ?? 'English');
        const files = Array.isArray(data.uploadedFiles) ? data.uploadedFiles : [];
        const hasActiveTaskForComp = Boolean(effectiveTasksRef.current[activeCompositionId]);
        if (hasActiveTaskForComp) {
          const cachedNow = readLocalVideoSession(activeCompositionId, storageNamespace);
          if (data.entries.length > cachedNow.entries.length) {
            setEntries(data.entries);
            setPersistedFiles(files);
            writeLocalVideoSession(
              activeCompositionId,
              {
                entries: data.entries,
                uploadedFiles: files,
              },
              storageNamespace,
            );
          }
        } else if (switchedBetweenComps || data.entries.length > 0 || files.length > 0) {
          setEntries(data.entries);
          setPersistedFiles(files);
          writeLocalVideoSession(
            activeCompositionId,
            {
              entries: data.entries,
              uploadedFiles: files,
            },
            storageNamespace,
          );
        }
      })
      .catch(() => {
        // Ignore when running standalone without middleware
      });

    return () => {
      cancelled = true;
    };
  }, [activeCompositionId, apiBase, storageNamespace]);

  useEffect(() => {
    if (!resetSignal || lastResetIdRef.current === resetSignal.id) {
      return;
    }
    lastResetIdRef.current = resetSignal.id;
    lastResetCompIdRef.current = resetSignal.compositionId;
    setEntries([]);
    setPersistedFiles([]);
    setPrompt('');
    setPendingAttachments([]);
    setError(null);
    setExpandedCodeIds({});
    setQuestionAnswers({});
    setEditingStoryboard(null);
    setRevertingReset(false);
    const nextResetTheme: NewVideoThemeId = resetSignal.theme ?? 'blank';
    setActiveTheme(nextResetTheme);
    setStrictTheme(
      resetSignal.strictTheme !== undefined
        ? resetSignal.strictTheme
        : nextResetTheme !== 'blank',
    );
    setActiveLanguage(resetSignal.language ?? 'English');
    setResetBanner({
      compositionId: resetSignal.compositionId,
      snapshotId: resetSignal.snapshotId,
      removedCount: resetSignal.removedCount,
    });
    writeLocalVideoSession(resetSignal.compositionId, { entries: [], uploadedFiles: [] }, storageNamespace);
    try {
      window.sessionStorage.removeItem(chatHistoryKey);
    } catch {
      // Ignore storage errors
    }
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, [chatHistoryKey, resetSignal, storageNamespace]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries.length, isGenerating]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(140, Math.max(52, el.scrollHeight))}px`;
  }, [prompt]);

  const activeProviderMeta =
    providers.find((p) => p.id === settings.provider) ?? providers[0] ?? FALLBACK_PROVIDERS[0]!;

  const canFetchModels =
    settings.provider === 'ollama' ||
    activeProviderMeta.configured ||
    Boolean(settings.apiKey?.trim()) ||
    Boolean(serverAdminSettings?.configuredProviders?.includes(settings.provider));

  const fetchModels = useCallback(async () => {
    if (!effectiveCanManage) return;
    setIsLoadingModels(true);
    setModelsError(null);
    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/ai/models`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: settings.provider,
          apiKey: settings.apiKey,
          baseUrl: settings.baseUrl,
        }),
      });
      const data = (await res.json()) as Partial<AiListModelsResponse> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Failed to list models (${res.status})`);
      }
      setAvailableModels(Array.isArray(data.models) ? data.models : []);
    } catch (err) {
      setAvailableModels([]);
      setModelsError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoadingModels(false);
    }
  }, [apiBase, effectiveCanManage, settings.provider, settings.apiKey, settings.baseUrl]);

  useEffect(() => {
    if (!showSettings || !effectiveCanManage || !canFetchModels) {
      return;
    }
    const timer = window.setTimeout(() => {
      void fetchModels();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [showSettings, effectiveCanManage, canFetchModels, fetchModels]);

  const handleSaveAdminSettings = useCallback(
    async (clearKey = false) => {
      if (!effectiveCanManage || isSavingAdminSettings) return;
      setIsSavingAdminSettings(true);
      setAdminSaveNotice(null);
      setAdminSaveError(null);
      try {
        const res = await fetch(`${apiBase}/__flowmotion/api/ai/admin-settings`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: settings.provider,
            model: settings.model?.trim() || undefined,
            ...(clearKey
              ? { clearApiKey: true }
              : settings.apiKey?.trim()
                ? { apiKey: settings.apiKey.trim() }
                : {}),
            baseUrl: settings.baseUrl,
            temperature: settings.temperature ?? null,
          }),
        });
        const data = (await res.json()) as Partial<AdminAiSettingsResponse> & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || `Failed to save workspace AI settings (${res.status})`);
        }
        if (Array.isArray(data.providers) && data.providers.length > 0) {
          setProviders(data.providers);
        }
        if (data.settings !== undefined) {
          setServerAdminSettings(data.settings ?? null);
        }
        setSettings((prev) => ({
          ...prev,
          apiKey: '',
        }));
        setAdminSaveNotice(
          clearKey
            ? 'Cleared saved API key for this provider.'
            : 'Saved globally for all workspace users.',
        );
      } catch (err) {
        setAdminSaveError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsSavingAdminSettings(false);
      }
    },
    [apiBase, effectiveCanManage, isSavingAdminSettings, settings],
  );

  const classifyAndReadFile = async (file: File): Promise<PendingAttachment> => {
    if (file.size > MAX_UI_FILE_BYTES) {
      throw new Error(`"${file.name}" exceeds the 10 MB upload limit.`);
    }

    const lowerName = file.name.toLowerCase();
    const mime = (file.type || '').toLowerCase();
    const isPdf = mime === 'application/pdf' || lowerName.endsWith('.pdf');
    const isImage =
      mime.startsWith('image/') ||
      /\.(png|jpe?g|webp|gif|svg)$/i.test(lowerName);
    const isText =
      !isImage &&
      !isPdf &&
      (mime.startsWith('text/') ||
        ['application/json', 'application/xml', 'application/javascript', 'text/javascript'].includes(mime) ||
        /\.(txt|md|markdown|csv|json|xml|yaml|yml|html|css|js|ts|tsx|jsx)$/i.test(lowerName));

    if (!isImage && !isPdf && !isText) {
      throw new Error(
        `Unsupported file "${file.name}". Attach images, PDFs, or text/markdown/JSON/CSV/code files.`,
      );
    }

    const dataUrl = await new Promise<string>((resolveRead, rejectRead) => {
      const reader = new FileReader();
      reader.onload = () => resolveRead(String(reader.result ?? ''));
      reader.onerror = () => rejectRead(new Error(`Failed to read "${file.name}".`));
      reader.readAsDataURL(file);
    });

    const commaIdx = dataUrl.indexOf(',');
    const dataBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    const resolvedMime =
      mime ||
      (isPdf ? 'application/pdf' : isImage ? 'image/png' : 'text/plain');
    const kind: PendingAttachment['kind'] = isPdf ? 'pdf' : isImage ? 'image' : 'text';

    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name || (isImage ? 'pasted-image.png' : 'attachment.txt'),
      mimeType: resolvedMime,
      dataBase64,
      size: file.size,
      kind,
      previewUrl: isImage ? dataUrl : undefined,
    };
  };

  const addFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setError(null);
    const remainingSlots = MAX_UI_ATTACHMENTS - pendingAttachments.length;
    if (remainingSlots <= 0) {
      setError(`Maximum ${MAX_UI_ATTACHMENTS} attachments allowed per message.`);
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    const added: PendingAttachment[] = [];
    for (const f of toProcess) {
      try {
        added.push(await classifyAndReadFile(f));
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    }

    if (added.length > 0) {
      setPendingAttachments((prev) => [...prev, ...added].slice(0, MAX_UI_ATTACHMENTS));
    }
    if (files.length > remainingSlots) {
      setError(`Only ${MAX_UI_ATTACHMENTS} attachments can be sent per message.`);
    }
  };

  const buildActiveTargetPayload = useCallback((): AiTargetElement | undefined => {
    if (!selectedElement) return undefined;
    return {
      id: selectedElement.id,
      label: selectedElement.label,
      category: selectedElement.category,
      tagName: selectedElement.tagName,
      frame: currentFrame,
      textPreview: selectedElement.textPreview,
      rect: selectedElement.rect,
      styles: selectedElement.styles,
      htmlSnippet: selectedElement.htmlSnippet,
    };
  }, [selectedElement, currentFrame]);

  const syncEntriesToServer = useCallback(
    async (nextEntries: UiChatEntry[], compositionIdOverride?: string) => {
      const targetId = compositionIdOverride ?? activeCompositionId;
      if (!targetId) return;
      try {
        const payloadEntries: PersistedChatEntry[] = nextEntries.map((item, idx) => ({
          ...item,
          createdAt: Date.now() + idx,
        }));
        await fetch(
          `${apiBase}/__flowmotion/api/ai/session/${encodeURIComponent(targetId)}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entries: payloadEntries }),
          },
        );
        onVideoActivity?.(targetId);
      } catch {
        // Ignore standalone persistence errors
      }
    },
    [activeCompositionId, apiBase, onVideoActivity],
  );

  const submitPrompt = useCallback(
    async (
      textOverride?: string,
      targetOverride?: AiTargetElement,
      options?: {
        stageOverride?: AiChatStage;
        storyboardOverride?: VideoStoryboard;
        markQuestionsAnsweredEntryId?: string;
        markStoryboardApprovedEntryId?: string;
        skipAttachments?: boolean;
      },
    ) => {
      const trimmed = (textOverride ?? prompt).trim();
      const useComposerAttachments = textOverride === undefined && !options?.skipAttachments;
      const attachmentsToSend = useComposerAttachments ? pendingAttachments : [];
      if ((!trimmed && attachmentsToSend.length === 0) || isGenerating) return;

      const resolvedTarget = targetOverride ?? buildActiveTargetPayload();
      const latestAssistant = [...entries]
        .reverse()
        .find((item) => item.role === 'assistant');
      const hasOpenQuestions =
        latestAssistant?.responseType === 'questions' &&
        Boolean(latestAssistant.questions?.length) &&
        !latestAssistant.questionsAnswered;
      const hasUnapprovedStoryboard =
        latestAssistant?.responseType === 'storyboard' &&
        Boolean(latestAssistant.storyboard) &&
        !latestAssistant.storyboardApproved;
      const hasGeneratedVideoBefore = entries.some(
        (item) => item.role === 'assistant' && Boolean(item.files && item.files.length > 0),
      );

      let stageToSend: AiChatStage = options?.stageOverride ?? 'generate';
      let storyboardPayload = options?.storyboardOverride;
      let markQuestionsId = options?.markQuestionsAnsweredEntryId;
      const markApprovedId = options?.markStoryboardApprovedEntryId;

      if (!options?.stageOverride) {
        if (resolvedTarget || !guidedPlan) {
          stageToSend = 'generate';
        } else if (hasOpenQuestions && latestAssistant) {
          stageToSend = 'storyboard';
          markQuestionsId = latestAssistant.id;
        } else if (hasUnapprovedStoryboard && latestAssistant?.storyboard) {
          stageToSend = 'storyboard';
          storyboardPayload = latestAssistant.storyboard;
        } else if (!hasGeneratedVideoBefore) {
          stageToSend = 'questions';
        } else {
          stageToSend = 'generate';
        }
      }

      setError(null);
      setResetBanner(null);
      const displayContent = trimmed || `Generate video from ${attachmentsToSend.length} attached file(s).`;
      const userEntry: UiChatEntry = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        content: displayContent,
        targetLabel: resolvedTarget ? `[${resolvedTarget.category}] ${resolvedTarget.label}` : undefined,
        attachments:
          attachmentsToSend.length > 0
            ? attachmentsToSend.map((a) => ({ name: a.name, kind: a.kind, size: a.size }))
            : undefined,
      };

      const historyPayload: AiChatMessage[] = entries.map((e) => {
        if (e.role === 'assistant' && e.responseType === 'questions' && e.questions?.length) {
          const qs = e.questions.map((q, i) => `${i + 1}. ${q.question}`).join('\n');
          return { role: e.role, content: `${e.content}\n${qs}` };
        }
        if (e.role === 'assistant' && e.responseType === 'storyboard' && e.storyboard) {
          const sc = e.storyboard.scenes
            .map(
              (s) =>
                `Scene ${s.sceneNumber} (${s.durationSeconds}s) ${s.title}: visuals="${s.visuals}"; text="${s.onScreenText}"; narration="${s.narration}"`,
            )
            .join('\n');
          return {
            role: e.role,
            content: `${e.content}\nStoryboard "${e.storyboard.title}" (${e.storyboard.totalDurationSeconds}s):\n${sc}`,
          };
        }
        return {
          role: e.role,
          content: e.content,
        };
      });

      const entriesWithPreMarks = entries.map((item) => {
        if (markQuestionsId && item.id === markQuestionsId) {
          return { ...item, questionsAnswered: true };
        }
        if (markApprovedId && item.id === markApprovedId) {
          return { ...item, storyboardApproved: true };
        }
        return item;
      });

      const optimisticEntries = [...entriesWithPreMarks, userEntry];
      const originCompId = activeCompositionId;
      const originKey = activeKey;
      const originFiles = persistedFiles;
      const originNamespace = storageNamespace;
      const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const taskLabel =
        stageToSend === 'questions'
          ? 'Drafting questions...'
          : stageToSend === 'storyboard'
            ? 'Generating storyboard...'
            : 'Generating video...';
      const taskRecord: ActiveBackgroundTask = {
        taskId,
        compositionId: originKey,
        stage: stageToSend,
        label: taskLabel,
        startedAt: Date.now(),
      };

      setEntries(optimisticEntries);
      writeLocalVideoSession(
        originKey,
        { entries: optimisticEntries, uploadedFiles: originFiles },
        originNamespace,
      );
      if (useComposerAttachments || textOverride === undefined) {
        setPrompt('');
        setPendingAttachments([]);
      }
      if (!activeTasksByComp) {
        setLocalTasksByComp((prev) => ({ ...prev, [originKey]: taskRecord }));
      }
      onBackgroundTaskStart?.(taskRecord);

      try {
        let storedOpenAiKey = '';
        let storedOpenAiBaseUrl = '';
        if (effectiveCanManage) {
          try {
            if (settings.provider === 'openai' && settings.apiKey) {
              storedOpenAiKey = settings.apiKey;
              if (settings.baseUrl) storedOpenAiBaseUrl = settings.baseUrl;
            }
            const ttsKey = window.localStorage.getItem(ttsKeyStorage);
            if (ttsKey && !storedOpenAiKey) {
              storedOpenAiKey = ttsKey;
            }
          } catch {
            // Ignore storage errors
          }
        }

        const res = await fetch(`${apiBase}/__flowmotion/api/ai/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: trimmed,
            stage: stageToSend,
            ...(storyboardPayload ? { storyboard: storyboardPayload } : {}),
            history: historyPayload,
            activeCompositionId,
            ...(effectiveCanManage ? { settings } : {}),
            targetElement: resolvedTarget,
            theme: activeTheme,
            strictTheme: activeTheme !== 'blank' ? strictTheme : false,
            language: activeLanguage,
            ...(effectiveCanManage
              ? {
                  openaiApiKey: storedOpenAiKey || undefined,
                  openaiBaseUrl: storedOpenAiBaseUrl || undefined,
                }
              : {}),
            attachments:
              attachmentsToSend.length > 0
                ? attachmentsToSend.map(({ name, mimeType, dataBase64, size }) => ({
                    name,
                    mimeType,
                    dataBase64,
                    size,
                  }))
                : undefined,
          }),
        });

        const data = (await res.json()) as Partial<AiGenerateResponse> & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || `Request failed (${res.status})`);
        }

        const baseMessage = data.message ?? 'Applied generated changes.';
        const fullMessage = data.narrationWarning
          ? `${baseMessage}\n\nAuto-narration note: ${data.narrationWarning}`
          : baseMessage;

        const inferredType: AiChatResponseType =
          data.responseType ??
          (Array.isArray(data.questions) && data.questions.length > 0
            ? 'questions'
            : data.storyboard
              ? 'storyboard'
              : 'video');

        const assistantEntry: UiChatEntry = {
          id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          content: fullMessage,
          responseType: inferredType,
          questions: data.questions,
          questionsAnswered: inferredType === 'questions' ? false : undefined,
          storyboard: data.storyboard,
          compositionId: data.compositionId,
          files: data.files ?? [],
          savedAssets: data.savedAssets,
          snapshotId: data.snapshotId,
          provider: data.provider,
          model: data.model,
          themeCompliance: data.themeCompliance,
        };

        const prevFlagsById = new Map(entriesWithPreMarks.map((e) => [e.id, e]));
        const targetCompKey = data.compositionId || originKey;
        const rawNextEntries: UiChatEntry[] = data.persistedSession?.entries
          ? data.persistedSession.entries.map((entry) => {
              const prev = prevFlagsById.get(entry.id);
              if (!prev) return entry;
              return {
                ...entry,
                ...(prev.questionsAnswered ? { questionsAnswered: true } : {}),
                ...(prev.storyboardApproved ? { storyboardApproved: true } : {}),
                ...(prev.storyboardEdited && prev.storyboard
                  ? { storyboardEdited: true, storyboard: prev.storyboard }
                  : {}),
              };
            })
          : [...entriesWithPreMarks, userEntry, assistantEntry];

        const fallbackNewFiles: PersistedUploadedFile[] = (data.savedAssets ?? []).map((a, idx) => ({
          id: `file-${Date.now()}-${idx}`,
          name: a.name,
          kind: a.kind,
          mimeType: a.mimeType,
          size: a.size,
          publicPath: a.publicPath,
          storedRelPath: a.storedRelPath,
          extractedPreview: a.extractedPreview,
          pageCount: a.pageCount,
          uploadedAt: Date.now(),
        }));
        const nextFiles =
          data.persistedSession?.uploadedFiles ??
          (fallbackNewFiles.length > 0 ? [...originFiles, ...fallbackNewFiles] : originFiles);

        writeLocalVideoSession(
          originKey,
          {
            entries: rawNextEntries,
            uploadedFiles: nextFiles,
          },
          originNamespace,
        );
        if (targetCompKey !== originKey) {
          writeLocalVideoSession(
            targetCompKey,
            {
              entries: rawNextEntries,
              uploadedFiles: nextFiles,
            },
            originNamespace,
          );
        }
        if (data.persistedSession && (markQuestionsId || markApprovedId)) {
          void syncEntriesToServer(
            rawNextEntries,
            data.compositionId ?? originCompId ?? 'default',
          );
        }

        if (
          mountedRef.current &&
          (activeKeyRef.current === originKey || activeKeyRef.current === targetCompKey)
        ) {
          if (data.theme) {
            setActiveTheme(data.theme);
          }
          if (data.language) {
            setActiveLanguage(data.language);
          }
          setEntries(rawNextEntries);
          setPersistedFiles(nextFiles);
        }

        if (!activeTasksByComp && mountedRef.current) {
          setLocalTasksByComp((prev) => {
            const next = { ...prev };
            delete next[originKey];
            return next;
          });
        }

        onBackgroundTaskComplete?.({
          taskId,
          originCompositionId: originKey,
          compositionId: data.compositionId ?? originCompId,
          stage: stageToSend,
          responseType: inferredType,
          message: baseMessage,
        });

        onVideoActivity?.(data.compositionId ?? originCompId);
        if (data.compositionId && activeKeyRef.current === originKey) {
          onCompositionCreated?.(data.compositionId);
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        if (mountedRef.current && activeKeyRef.current === originKey) {
          setError(errMsg);
        }
        if (!activeTasksByComp && mountedRef.current) {
          setLocalTasksByComp((prev) => {
            const next = { ...prev };
            delete next[originKey];
            return next;
          });
        }
        onBackgroundTaskError?.({
          taskId,
          originCompositionId: originKey,
          stage: stageToSend,
          error: errMsg,
        });
      }
    },
    [
      prompt,
      pendingAttachments,
      isGenerating,
      buildActiveTargetPayload,
      entries,
      guidedPlan,
      persistedFiles,
      apiBase,
      activeCompositionId,
      activeKey,
      activeTheme,
      strictTheme,
      activeLanguage,
      settings,
      effectiveCanManage,
      storageNamespace,
      activeTasksByComp,
      syncEntriesToServer,
      onBackgroundTaskStart,
      onBackgroundTaskComplete,
      onBackgroundTaskError,
      onCompositionCreated,
      onVideoActivity,
    ],
  );

  useEffect(() => {
    if (!externalPromptRequest) return;
    if (lastHandledExternalIdRef.current === externalPromptRequest.id) return;
    lastHandledExternalIdRef.current = externalPromptRequest.id;
    void submitPrompt(externalPromptRequest.prompt, externalPromptRequest.targetElement, {
      stageOverride: 'generate',
    });
  }, [externalPromptRequest, submitPrompt]);

  const handleRemovePersistedFile = async (fileId: string) => {
    const next = persistedFiles.filter((f) => f.id !== fileId);
    setPersistedFiles(next);
    if (!activeCompositionId) return;
    try {
      const res = await fetch(
        `${apiBase}/__flowmotion/api/ai/session/${encodeURIComponent(activeCompositionId)}/file/${encodeURIComponent(fileId)}`,
        { method: 'DELETE' },
      );
      if (res.ok) {
        onVideoActivity?.(activeCompositionId);
      }
    } catch {
      // Ignore standalone errors
    }
  };

  const handleRevert = async (entryId: string, snapshotId: string) => {
    setError(null);
    setRevertingId(entryId);
    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/ai/revert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshotId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Failed to revert (${res.status})`);
      }
      const nextEntries = entries.map((item) =>
        item.id === entryId ? { ...item, reverted: true } : item,
      );
      setEntries(nextEntries);
      void syncEntriesToServer(nextEntries);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRevertingId(null);
    }
  };

  const handleRevertReset = async () => {
    if (!resetBanner?.snapshotId || revertingReset || resetBanner.reverted) return;
    setError(null);
    setRevertingReset(true);
    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/ai/revert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshotId: resetBanner.snapshotId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Failed to revert (${res.status})`);
      }
      setResetBanner((prev) => (prev ? { ...prev, reverted: true } : null));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRevertingReset(false);
    }
  };

  const handleCopyCode = async (entryId: string, files: AppliedFileChange[]) => {
    const bundleText = files
      .map((f) => `// === ${f.path} ===\n${f.content}`)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(bundleText);
      setCopiedId(entryId);
      setTimeout(() => setCopiedId((prev) => (prev === entryId ? null : prev)), 1500);
    } catch {
      // Clipboard API may be unavailable in non-secure contexts
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitPrompt();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const pastedFiles = items
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (pastedFiles.length > 0) {
      e.preventDefault();
      void addFiles(pastedFiles);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      void addFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="fm-chat-root">
      {/* Top Status & Controls */}
      <div className="fm-chat-topbar">
        <div className="fm-chat-provider-pill" title="Active AI model">
          <span
            className={`fm-status-dot ${
              activeProviderMeta.configured ||
              Boolean(settings.apiKey?.trim()) ||
              Boolean(serverAdminSettings?.configuredProviders?.includes(settings.provider))
                ? 'ready'
                : 'missing'
            }`}
          />
          <span>
            {activeProviderMeta.label} · {settings.model?.trim() || activeProviderMeta.defaultModel}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          {entries.length > 0 && (
            <button
              type="button"
              className="fm-btn"
              onClick={() => {
                setEntries([]);
                setError(null);
                void syncEntriesToServer([]);
              }}
              title="Clear chat history for this video"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            className={`fm-btn ${showSettings ? 'active' : ''}`}
            onClick={() => setShowSettings((v) => !v)}
          >
            Settings
          </button>
        </div>
      </div>

      {/* Provider Settings Drawer — Compact 2-Column Grid (Zero Inner Scrollbar) */}
      {showSettings && (
        <div className="fm-settings-box">
          {effectiveCanManage ? (
            <>
              <div className="fm-settings-grid">
                <div className="fm-settings-row">
                  <label className="fm-kv-label" htmlFor="fm-ai-provider">
                    Provider
                  </label>
                  <select
                    id="fm-ai-provider"
                    className="fm-select"
                    value={settings.provider}
                    onChange={(e) => {
                      const nextProvider = e.target.value as AiProviderId;
                      const nextMeta = providers.find((p) => p.id === nextProvider);
                      setSettings((prev) => ({
                        ...prev,
                        provider: nextProvider,
                        model: '',
                        baseUrl: nextMeta?.defaultBaseUrl ?? '',
                      }));
                      setAvailableModels([]);
                      setModelsError(null);
                      setUseCustomModel(false);
                      setAdminSaveNotice(null);
                    }}
                  >
                    {providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} {p.configured ? '(ready)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fm-settings-row">
                  <div className="fm-props-header">
                    <label className="fm-kv-label" htmlFor="fm-ai-model">
                      Model
                    </label>
                    <div style={{ display: 'flex', gap: 3 }}>
                      {availableModels.length > 0 && (
                        <button
                          type="button"
                          className={`fm-btn ${useCustomModel ? 'active' : ''}`}
                          onClick={() => setUseCustomModel((v) => !v)}
                          style={{ padding: '1px 5px', fontSize: 10 }}
                        >
                          {useCustomModel ? 'List' : 'Custom'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="fm-btn"
                        disabled={isLoadingModels || !canFetchModels}
                        onClick={() => void fetchModels()}
                        style={{ padding: '1px 5px', fontSize: 10 }}
                        title="Fetch available models for this key"
                      >
                        {isLoadingModels ? 'Loading...' : 'Refresh'}
                      </button>
                    </div>
                  </div>

                  {availableModels.length > 0 && !useCustomModel ? (
                    <select
                      id="fm-ai-model"
                      className="fm-select"
                      value={settings.model?.trim() || activeProviderMeta.defaultModel}
                      onChange={(e) => setSettings((prev) => ({ ...prev, model: e.target.value }))}
                    >
                      {!availableModels.some(
                        (m) => m.id === (settings.model?.trim() || activeProviderMeta.defaultModel),
                      ) && (
                        <option value={settings.model?.trim() || activeProviderMeta.defaultModel}>
                          {settings.model?.trim() || activeProviderMeta.defaultModel} (default)
                        </option>
                      )}
                      {availableModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label && m.label !== m.id ? `${m.label} (${m.id})` : m.id}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="fm-ai-model"
                      type="text"
                      className="fm-search-input"
                      placeholder={activeProviderMeta.defaultModel}
                      value={settings.model ?? ''}
                      onChange={(e) => setSettings((prev) => ({ ...prev, model: e.target.value }))}
                    />
                  )}
                </div>
              </div>

              {modelsError && (
                <span style={{ fontSize: 10.5, color: '#f5b4b4' }}>{modelsError}</span>
              )}
              {!modelsError && availableModels.length > 0 && (
                <span className="fm-comp-sub">
                  {availableModels.length} model(s) available for this key
                </span>
              )}

              {settings.provider !== 'ollama' && (
                <div
                  className={
                    settings.provider === 'openai' ? 'fm-settings-grid' : 'fm-settings-row'
                  }
                >
                  <div className="fm-settings-row">
                    <label className="fm-kv-label" htmlFor="fm-ai-key">
                      API Key{' '}
                      <span style={{ textTransform: 'none', opacity: 0.75 }}>
                        (
                        {serverAdminSettings?.configuredProviders?.includes(settings.provider)
                          ? 'saved for workspace'
                          : activeProviderMeta.configured
                            ? 'env'
                            : activeProviderMeta.envVar}
                        )
                      </span>
                    </label>
                    <input
                      id="fm-ai-key"
                      type="password"
                      className="fm-search-input"
                      placeholder={
                        serverAdminSettings?.configuredProviders?.includes(settings.provider)
                          ? '•••••••• (saved for all users)'
                          : activeProviderMeta.configured
                            ? '•••••••• (env)'
                            : 'Paste key...'
                      }
                      value={settings.apiKey ?? ''}
                      onChange={(e) => setSettings((prev) => ({ ...prev, apiKey: e.target.value }))}
                    />
                  </div>

                  {settings.provider === 'openai' && (
                    <div className="fm-settings-row">
                      <label className="fm-kv-label" htmlFor="fm-ai-baseurl">
                        Base URL
                      </label>
                      <input
                        id="fm-ai-baseurl"
                        type="text"
                        className="fm-search-input"
                        placeholder={activeProviderMeta.defaultBaseUrl}
                        value={settings.baseUrl ?? ''}
                        onChange={(e) => setSettings((prev) => ({ ...prev, baseUrl: e.target.value }))}
                      />
                    </div>
                  )}
                </div>
              )}

              {settings.provider === 'ollama' && (
                <div className="fm-settings-row">
                  <label className="fm-kv-label" htmlFor="fm-ai-baseurl">
                    Base URL
                  </label>
                  <input
                    id="fm-ai-baseurl"
                    type="text"
                    className="fm-search-input"
                    placeholder={activeProviderMeta.defaultBaseUrl}
                    value={settings.baseUrl ?? ''}
                    onChange={(e) => setSettings((prev) => ({ ...prev, baseUrl: e.target.value }))}
                  />
                </div>
              )}
            </>
          ) : (
            <div className="fm-admin-managed-note" role="note">
              <strong>LLM provider, model, and API key are managed by your administrator.</strong>
              <span className="fm-comp-sub">
                Active: {activeProviderMeta.label} ·{' '}
                {settings.model?.trim() || activeProviderMeta.defaultModel}
              </span>
            </div>
          )}

          <div className="fm-settings-grid">
            <div className="fm-settings-row">
              <label className="fm-kv-label" htmlFor="fm-chat-theme">
                Theme
              </label>
              <select
                id="fm-chat-theme"
                className="fm-select"
                aria-label="Video theme"
                value={activeTheme}
                disabled={isGenerating}
                onChange={(e) => {
                  const nextTheme = e.target.value as NewVideoThemeId;
                  const nextStrict = nextTheme !== 'blank';
                  setActiveTheme(nextTheme);
                  setStrictTheme(nextStrict);
                  if (activeCompositionId) {
                    void fetch(
                      `${apiBase}/__flowmotion/api/ai/session/${encodeURIComponent(activeCompositionId)}`,
                      {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ theme: nextTheme, strictTheme: nextStrict }),
                      },
                    ).catch(() => {
                      // Ignore standalone persistence errors
                    });
                  }
                }}
              >
                {CHAT_THEME_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="fm-settings-row">
              <label className="fm-kv-label" htmlFor="fm-chat-language">
                Language
              </label>
              <select
                id="fm-chat-language"
                className="fm-select"
                aria-label="Video language"
                value={activeLanguage}
                disabled={isGenerating}
                onChange={(e) => {
                  const nextLang = e.target.value;
                  setActiveLanguage(nextLang);
                  if (activeCompositionId) {
                    void fetch(
                      `${apiBase}/__flowmotion/api/ai/session/${encodeURIComponent(activeCompositionId)}`,
                      {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ language: nextLang }),
                      },
                    ).catch(() => {
                      // Ignore standalone persistence errors
                    });
                  }
                }}
              >
                {CHAT_LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang.name} value={lang.name}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {effectiveCanManage && (
            <>
              <div className="fm-settings-row">
                <label className="fm-kv-label" htmlFor="fm-ai-temperature">
                  Temperature{' '}
                  <span style={{ textTransform: 'none', opacity: 0.75 }}>
                    ({typeof settings.temperature === 'number'
                      ? settings.temperature.toFixed(1)
                      : 'Default — omitted'})
                  </span>
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.1}
                    value={typeof settings.temperature === 'number' ? settings.temperature : 1}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setSettings((prev) => ({
                        ...prev,
                        temperature: Number.isFinite(v) ? v : null,
                      }));
                    }}
                    style={{ flex: 1, accentColor: '#e05638', cursor: 'pointer', height: 4 }}
                    aria-label="Temperature slider"
                  />
                  <input
                    id="fm-ai-temperature"
                    type="number"
                    min={0}
                    max={2}
                    step={0.1}
                    className="fm-search-input"
                    style={{ width: 68 }}
                    placeholder="Omit"
                    value={typeof settings.temperature === 'number' ? String(settings.temperature) : ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (!raw) {
                        setSettings((prev) => ({ ...prev, temperature: null }));
                        return;
                      }
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed)) {
                        const clamped = Math.min(2, Math.max(0, parsed));
                        setSettings((prev) => ({ ...prev, temperature: clamped }));
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="fm-btn"
                    onClick={() => setSettings((prev) => ({ ...prev, temperature: null }))}
                    title="Omit temperature so the model uses its provider default"
                  >
                    Default
                  </button>
                </div>
              </div>

              {(adminManagedAi || serverAdminSettings !== null) && (
                <div className="fm-admin-save-row">
                  <button
                    type="button"
                    className="fm-btn-primary"
                    disabled={isSavingAdminSettings}
                    onClick={() => void handleSaveAdminSettings(false)}
                    style={{ padding: '4px 10px', fontSize: 11 }}
                  >
                    {isSavingAdminSettings ? 'Saving...' : 'Save for All Users'}
                  </button>
                  {serverAdminSettings?.configuredProviders?.includes(settings.provider) && (
                    <button
                      type="button"
                      className="fm-btn"
                      disabled={isSavingAdminSettings}
                      onClick={() => void handleSaveAdminSettings(true)}
                      style={{ padding: '4px 8px', fontSize: 11 }}
                    >
                      Clear Key
                    </button>
                  )}
                  {adminSaveNotice && (
                    <span className="fm-comp-sub" style={{ color: 'var(--fm-sage)' }}>
                      {adminSaveNotice}
                    </span>
                  )}
                  {adminSaveError && (
                    <span style={{ fontSize: 11, color: '#f5b4b4' }}>{adminSaveError}</span>
                  )}
                </div>
              )}
            </>
          )}

          <div className="fm-settings-switches">
            <label
              className="fm-theme-strict-label"
              title="Ask clarifying questions and review an editable storyboard/script before generating code"
            >
              <input
                type="checkbox"
                aria-label="Guided storyboard planning"
                checked={guidedPlan}
                disabled={isGenerating}
                onChange={(e) => setGuidedPlan(e.target.checked)}
              />
              Guided Plan
            </label>

            {activeTheme !== 'blank' && (
              <label
                className="fm-theme-strict-label"
                title="Strictly enforce theme primitives & guidelines on LLM output"
              >
                <input
                  type="checkbox"
                  aria-label="Strict theme enforcement"
                  checked={strictTheme}
                  disabled={isGenerating}
                  onChange={(e) => {
                    const nextStrict = e.target.checked;
                    setStrictTheme(nextStrict);
                    if (activeCompositionId) {
                      void fetch(
                        `${apiBase}/__flowmotion/api/ai/session/${encodeURIComponent(activeCompositionId)}`,
                        {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ theme: activeTheme, strictTheme: nextStrict }),
                        },
                      ).catch(() => {
                        // Ignore standalone persistence errors
                      });
                    }
                  }}
                />
                Strict Theme
              </label>
            )}
          </div>
        </div>
      )}

      {/* Chat Message List */}
      <div className="fm-chat-messages">
        {resetBanner && (
          <div className="fm-reset-banner" role="status">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontWeight: 600, color: 'var(--fm-ink)' }}>
                {resetBanner.reverted
                  ? 'Restored previous videos'
                  : `Started new video "${resetBanner.compositionId}"`}
              </span>
              {!resetBanner.reverted && (
                <span style={{ fontSize: 11, color: 'var(--fm-ink-muted)' }}>
                  Cleared previous conversation
                  {resetBanner.removedCount && resetBanner.removedCount > 0
                    ? ` and ${resetBanner.removedCount} composition file(s)`
                    : ''}
                  .
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {resetBanner.snapshotId && !resetBanner.reverted && (
                <button
                  type="button"
                  className="fm-btn"
                  disabled={revertingReset}
                  onClick={() => void handleRevertReset()}
                >
                  {revertingReset ? 'Restoring...' : 'Undo Reset'}
                </button>
              )}
              <button
                type="button"
                className="fm-attach-remove"
                aria-label="Dismiss new video notice"
                onClick={() => setResetBanner(null)}
              >
                ×
              </button>
            </div>
          </div>
        )}

        {entries.length === 0 && (
          <div className="fm-chat-empty">
            <div style={{ fontWeight: 600, color: 'var(--fm-ink)' }}>
              Prompt Flowmotion AI
            </div>
            <div style={{ color: 'var(--fm-ink-muted)', fontSize: 12, lineHeight: 1.45 }}>
              Describe a video to create a new composition or modify the active one. Code is written directly to your project and hot-reloads in the Studio.
            </div>
            <div className="fm-prompt-chips">
              {STARTER_PROMPTS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  className="fm-prompt-chip"
                  disabled={isGenerating}
                  onClick={() => void submitPrompt(starter)}
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        )}

        {entries.map((entry) => (
          <div key={entry.id} className={`fm-chat-msg ${entry.role}`}>
            <div className="fm-chat-msg-header">
              <span>{entry.role === 'user' ? 'You' : 'Flowmotion AI'}</span>
              {entry.model && <span className="fm-comp-sub">{entry.model}</span>}
            </div>
            <div className="fm-chat-msg-body">{entry.content}</div>

            {entry.themeCompliance && entry.themeCompliance.theme !== 'blank' && (
              <div className="fm-file-pills">
                {entry.themeCompliance.valid ? (
                  <span className="fm-theme-pill ok">
                    Theme: {getThemeLabel(entry.themeCompliance.theme)}
                    {entry.themeCompliance.retried ? ' (enforced)' : ''} ✓
                  </span>
                ) : (
                  <span className="fm-theme-pill warn">
                    Theme warning: {entry.themeCompliance.violations[0] ?? 'Missing theme primitives'}
                  </span>
                )}
              </div>
            )}

            {entry.targetLabel && (
              <div className="fm-file-pills">
                <span className="fm-file-pill">Target: {entry.targetLabel}</span>
              </div>
            )}

            {entry.attachments && entry.attachments.length > 0 && (
              <div className="fm-file-pills">
                {entry.attachments.map((att, idx) => (
                  <span key={`${att.name}-${idx}`} className="fm-file-pill">
                    [{att.kind.toUpperCase()}] {att.name}
                  </span>
                ))}
              </div>
            )}

            {entry.savedAssets && entry.savedAssets.length > 0 && (
              <div className="fm-file-pills">
                {entry.savedAssets
                  .filter((a) => a.publicPath)
                  .map((asset) => (
                    <span key={asset.publicPath} className="fm-file-pill created">
                      staticFile(&apos;{asset.publicPath}&apos;)
                    </span>
                  ))}
              </div>
            )}

            {entry.responseType === 'questions' && entry.questions && entry.questions.length > 0 && (
              <div className="fm-questions-card" aria-label="Clarifying questions">
                <div className="fm-questions-head">
                  <span className="fm-kv-label">Clarifying Questions</span>
                  {entry.questionsAnswered && (
                    <span className="fm-theme-pill ok">Answered ✓</span>
                  )}
                </div>
                {entry.questions.map((q, qIdx) => {
                  const currentVal = questionAnswers[entry.id]?.[q.id] ?? '';
                  return (
                    <div key={q.id} className="fm-question-item">
                      <div className="fm-question-text">
                        {qIdx + 1}. {q.question}
                      </div>
                      {!entry.questionsAnswered && q.suggestions && q.suggestions.length > 0 && (
                        <div className="fm-suggestion-chips">
                          {q.suggestions.map((sug) => {
                            const isPicked = currentVal.trim().toLowerCase() === sug.toLowerCase();
                            return (
                              <button
                                key={sug}
                                type="button"
                                className={`fm-suggestion-chip ${isPicked ? 'active' : ''}`}
                                disabled={isGenerating}
                                onClick={() =>
                                  setQuestionAnswers((prev) => ({
                                    ...prev,
                                    [entry.id]: {
                                      ...(prev[entry.id] ?? {}),
                                      [q.id]: sug,
                                    },
                                  }))
                                }
                              >
                                {sug}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {!entry.questionsAnswered && (
                        <input
                          type="text"
                          className="fm-search-input"
                          aria-label={`Answer ${qIdx + 1}: ${q.question}`}
                          placeholder={q.placeholder || 'Type your answer (optional)...'}
                          value={currentVal}
                          disabled={isGenerating}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQuestionAnswers((prev) => ({
                              ...prev,
                              [entry.id]: {
                                ...(prev[entry.id] ?? {}),
                                [q.id]: val,
                              },
                            }));
                          }}
                        />
                      )}
                    </div>
                  );
                })}
                {!entry.questionsAnswered && (
                  <div className="fm-storyboard-actions">
                    <button
                      type="button"
                      className="fm-btn-primary"
                      disabled={isGenerating}
                      onClick={() => {
                        const answersMap = questionAnswers[entry.id] ?? {};
                        const lines = (entry.questions ?? [])
                          .map((q, idx) => {
                            const ans = (answersMap[q.id] ?? '').trim();
                            return ans ? `${idx + 1}. ${q.question}\nAnswer: ${ans}` : null;
                          })
                          .filter((x): x is string => x !== null);
                        if (prompt.trim()) {
                          lines.push(`Additional notes: ${prompt.trim()}`);
                          setPrompt('');
                        }
                        const combinedAnswers =
                          lines.length > 0
                            ? lines.join('\n\n')
                            : 'Use your best creative judgment and generate a storyboard.';
                        void submitPrompt(combinedAnswers, undefined, {
                          stageOverride: 'storyboard',
                          markQuestionsAnsweredEntryId: entry.id,
                          skipAttachments: true,
                        });
                      }}
                    >
                      Generate Storyboard
                    </button>
                    <button
                      type="button"
                      className="fm-btn"
                      disabled={isGenerating}
                      onClick={() =>
                        void submitPrompt(
                          'Skip questions and draft a storyboard using your best creative judgment.',
                          undefined,
                          {
                            stageOverride: 'storyboard',
                            markQuestionsAnsweredEntryId: entry.id,
                            skipAttachments: true,
                          },
                        )
                      }
                    >
                      Skip Questions
                    </button>
                  </div>
                )}
              </div>
            )}

            {entry.responseType === 'storyboard' && entry.storyboard && (
              <div className="fm-storyboard-card" aria-label="Storyboard preview">
                <div className="fm-storyboard-header">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    <span className="fm-storyboard-title">{entry.storyboard.title}</span>
                    <span className="fm-storyboard-meta">
                      {entry.storyboard.scenes.length}{' '}
                      {entry.storyboard.scenes.length === 1 ? 'scene' : 'scenes'} ·{' '}
                      {entry.storyboard.totalDurationSeconds}s · {entry.storyboard.tone}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {entry.storyboardEdited && (
                      <span className="fm-theme-pill warn">Edited</span>
                    )}
                    {entry.storyboardApproved && (
                      <span className="fm-theme-pill ok">Approved ✓</span>
                    )}
                  </div>
                </div>

                {entry.storyboard.summary && (
                  <div className="fm-storyboard-summary">{entry.storyboard.summary}</div>
                )}

                <div className="fm-storyboard-scenes">
                  {(expandedStoryboardIds[entry.id]
                    ? entry.storyboard.scenes
                    : entry.storyboard.scenes.slice(0, 3)
                  ).map((sc) => (
                    <div key={sc.id || sc.sceneNumber} className="fm-storyboard-scene">
                      <div className="fm-storyboard-scene-head">
                        <span>
                          Scene {sc.sceneNumber}: {sc.title}
                        </span>
                        <span className="fm-comp-sub">{sc.durationSeconds}s</span>
                      </div>
                      {sc.visuals && (
                        <div className="fm-storyboard-field">
                          <strong>Visuals:</strong> {sc.visuals}
                        </div>
                      )}
                      {sc.onScreenText && (
                        <div className="fm-storyboard-field">
                          <strong>Text:</strong> {sc.onScreenText}
                        </div>
                      )}
                      {sc.narration && (
                        <div className="fm-storyboard-field">
                          <strong>Script:</strong> {sc.narration}
                        </div>
                      )}
                      {sc.notes && (
                        <div className="fm-storyboard-field" style={{ opacity: 0.78 }}>
                          <strong>Notes:</strong> {sc.notes}
                        </div>
                      )}
                    </div>
                  ))}
                  {entry.storyboard.scenes.length > 3 && (
                    <button
                      type="button"
                      className="fm-disclosure-btn"
                      onClick={() =>
                        setExpandedStoryboardIds((prev) => ({
                          ...prev,
                          [entry.id]: !prev[entry.id],
                        }))
                      }
                    >
                      {expandedStoryboardIds[entry.id]
                        ? 'Show fewer scenes'
                        : `Show all ${entry.storyboard.scenes.length} scenes`}
                    </button>
                  )}
                </div>

                <div className="fm-storyboard-actions">
                  <button
                    type="button"
                    className="fm-btn-primary"
                    disabled={isGenerating}
                    onClick={() =>
                      void submitPrompt(
                        `Generate the video following the approved storyboard "${entry.storyboard!.title}".`,
                        undefined,
                        {
                          stageOverride: 'generate',
                          storyboardOverride: entry.storyboard,
                          markStoryboardApprovedEntryId: entry.id,
                          skipAttachments: true,
                        },
                      )
                    }
                  >
                    Continue
                  </button>
                  <button
                    type="button"
                    className="fm-btn"
                    disabled={isGenerating}
                    onClick={() =>
                      setEditingStoryboard({
                        entryId: entry.id,
                        storyboard: entry.storyboard!,
                      })
                    }
                  >
                    Edit
                  </button>
                </div>
              </div>
            )}

            {entry.files && entry.files.length > 0 && (
              <div className="fm-chat-artifacts">
                <div className="fm-file-pills">
                  {entry.files.map((f) => (
                    <span key={f.path} className={`fm-file-pill ${f.action}`}>
                      {f.action === 'created' ? '+' : '~'} {f.path}
                    </span>
                  ))}
                </div>

                <div className="fm-chat-actions">
                  <button
                    type="button"
                    className="fm-btn"
                    onClick={() =>
                      setExpandedCodeIds((prev) => ({
                        ...prev,
                        [entry.id]: !prev[entry.id],
                      }))
                    }
                  >
                    {expandedCodeIds[entry.id] ? 'Hide Code' : 'View Code'}
                  </button>

                  {entry.compositionId && (onPreviewComposition || onCompositionCreated) && (
                    <button
                      type="button"
                      className="fm-btn"
                      onClick={() => (onPreviewComposition ?? onCompositionCreated)?.(entry.compositionId!)}
                    >
                      Preview {entry.compositionId}
                    </button>
                  )}

                  {entry.snapshotId && (
                    <button
                      type="button"
                      className="fm-btn"
                      disabled={entry.reverted || revertingId === entry.id}
                      onClick={() => void handleRevert(entry.id, entry.snapshotId!)}
                    >
                      {entry.reverted
                        ? 'Reverted'
                        : revertingId === entry.id
                          ? 'Reverting...'
                          : 'Undo Changes'}
                    </button>
                  )}
                </div>

                {expandedCodeIds[entry.id] && (() => {
                  const fullBundleCode = entry.files
                    .map((f) => `// === ${f.path} (${f.action}) ===\n${f.content}`)
                    .join('\n\n');
                  const allCodeLines = fullBundleCode.split('\n');
                  const isFullOpen = Boolean(expandedFullCodeIds[entry.id]);
                  const previewText =
                    isFullOpen || allCodeLines.length <= 22
                      ? fullBundleCode
                      : `${allCodeLines.slice(0, 22).join('\n')}\n…`;
                  return (
                    <div className="fm-code-wrap">
                      <div className="fm-code-toolbar">
                        <span>
                          {entry.files.length} file(s) · {allCodeLines.length} lines
                        </span>
                        <button
                          type="button"
                          className="fm-btn"
                          onClick={() => void handleCopyCode(entry.id, entry.files!)}
                        >
                          {copiedId === entry.id ? 'Copied!' : 'Copy'}
                        </button>
                      </div>
                      <pre className="fm-code-block">{previewText}</pre>
                      {allCodeLines.length > 22 && (
                        <button
                          type="button"
                          className="fm-disclosure-btn"
                          onClick={() =>
                            setExpandedFullCodeIds((prev) => ({
                              ...prev,
                              [entry.id]: !prev[entry.id],
                            }))
                          }
                        >
                          {isFullOpen
                            ? 'Show compact preview'
                            : `Show all ${allCodeLines.length} lines`}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        ))}

        {isGenerating && (
          <div className="fm-chat-msg assistant">
            <div className="fm-chat-msg-header">
              <span>Flowmotion AI</span>
            </div>
            <div className="fm-chat-msg-body" style={{ color: 'var(--fm-ink-muted)' }}>
              {generatingStage === 'questions'
                ? 'Preparing clarifying questions for your video...'
                : generatingStage === 'storyboard'
                  ? 'Drafting your storyboard & script...'
                  : 'Generating React composition and updating project files...'}
            </div>
          </div>
        )}

        <div ref={listEndRef} />
      </div>

      {/* Persisted Uploaded Files for Active Video */}
      {persistedFiles.length > 0 && (
        <div className="fm-persisted-files" aria-label="Uploaded files for this video">
          <div className="fm-kv-label" style={{ marginBottom: 4 }}>
            Uploaded Files ({persistedFiles.length})
          </div>
          <div className="fm-attach-strip">
            {persistedFiles.map((file) => {
              const fileHref = file.publicPath
                ? `/${file.publicPath}`
                : file.storedRelPath
                  ? `${apiBase}/__flowmotion/api/ai/session-file?path=${encodeURIComponent(file.storedRelPath)}`
                  : undefined;
              return (
                <div key={file.id} className="fm-attach-chip">
                  {file.kind === 'image' && file.publicPath ? (
                    <img src={`/${file.publicPath}`} alt={file.name} className="fm-attach-thumb" />
                  ) : (
                    <span className="fm-attach-badge">{file.kind.toUpperCase()}</span>
                  )}
                  {fileHref ? (
                    <a
                      href={fileHref}
                      target="_blank"
                      rel="noreferrer"
                      className="fm-attach-name"
                      style={{ color: 'var(--fm-brass)', textDecoration: 'none' }}
                      title={file.extractedPreview || file.name}
                    >
                      {file.name}
                    </a>
                  ) : (
                    <span className="fm-attach-name" title={file.name}>
                      {file.name}
                    </span>
                  )}
                  <button
                    type="button"
                    className="fm-attach-remove"
                    aria-label={`Remove persisted file ${file.name}`}
                    onClick={() => void handleRemovePersistedFile(file.id)}
                    title="Remove file from video session"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Composer */}
      <div
        className={`fm-chat-composer ${isDragging ? 'dragging' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {error && <div className="fm-error-box">{error}</div>}

        {selectedElement && (
          <div className="fm-target-pill">
            <span>
              Editing only: <strong>[{selectedElement.category}]</strong> {selectedElement.label} (f{currentFrame})
            </span>
            {onClearSelectedElement && (
              <button
                type="button"
                className="fm-attach-remove"
                onClick={onClearSelectedElement}
                title="Clear selected element"
                aria-label="Clear selected element"
              >
                ×
              </button>
            )}
          </div>
        )}

        {pendingAttachments.length > 0 && (
          <div className="fm-attach-strip">
            {pendingAttachments.map((att) => (
              <div key={att.id} className="fm-attach-chip">
                {att.previewUrl ? (
                  <img src={att.previewUrl} alt={att.name} className="fm-attach-thumb" />
                ) : (
                  <span className="fm-attach-badge">{att.kind.toUpperCase()}</span>
                )}
                <span className="fm-attach-name" title={att.name}>
                  {att.name}
                </span>
                <button
                  type="button"
                  className="fm-attach-remove"
                  onClick={() =>
                    setPendingAttachments((prev) => prev.filter((item) => item.id !== att.id))
                  }
                  aria-label={`Remove ${att.name}`}
                  title="Remove attachment"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_FILE_EXTENSIONS}
          style={{ display: 'none' }}
          aria-label="Upload guide files"
          onChange={(e) => {
            if (e.target.files?.length) {
              void addFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <textarea
          ref={textareaRef}
          className="fm-chat-input"
          rows={2}
          placeholder="Describe a video to create or edit, or drop/paste images, PDFs & text guides..."
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          disabled={isGenerating}
        />
        <div className="fm-chat-submit-row">
          <button
            type="button"
            className="fm-btn"
            disabled={isGenerating || pendingAttachments.length >= MAX_UI_ATTACHMENTS}
            onClick={() => fileInputRef.current?.click()}
            title="Attach images, PDFs, or text files as video guides/material"
          >
            + Attach Files
          </button>
          <button
            type="button"
            className="fm-btn-primary"
            disabled={isGenerating || (!prompt.trim() && pendingAttachments.length === 0)}
            onClick={() => void submitPrompt()}
          >
            {isGenerating
              ? 'Generating...'
              : [...entries]
                    .reverse()
                    .find((item) => item.role === 'assistant')?.responseType === 'questions' &&
                  ![...entries]
                    .reverse()
                    .find((item) => item.role === 'assistant')?.questionsAnswered
                ? 'Build Storyboard'
                : 'Generate Video'}
          </button>
        </div>
      </div>

      {editingStoryboard && (
        <StoryboardEditorDialog
          storyboard={editingStoryboard.storyboard}
          isGenerating={isGenerating}
          onClose={() => setEditingStoryboard(null)}
          onSave={(updated) => {
            const targetEntryId = editingStoryboard.entryId;
            const nextEntries = entries.map((item) =>
              item.id === targetEntryId
                ? { ...item, storyboard: updated, storyboardEdited: true }
                : item,
            );
            setEntries(nextEntries);
            setEditingStoryboard(null);
            void syncEntriesToServer(nextEntries);
          }}
          onSaveAndContinue={(updated) => {
            const targetEntryId = editingStoryboard.entryId;
            const nextEntries = entries.map((item) =>
              item.id === targetEntryId
                ? {
                    ...item,
                    storyboard: updated,
                    storyboardEdited: true,
                    storyboardApproved: true,
                  }
                : item,
            );
            setEntries(nextEntries);
            setEditingStoryboard(null);
            void submitPrompt(
              `Generate the video following the edited storyboard "${updated.title}".`,
              undefined,
              {
                stageOverride: 'generate',
                storyboardOverride: updated,
                markStoryboardApprovedEntryId: targetEntryId,
                skipAttachments: true,
              },
            );
          }}
        />
      )}
    </div>
  );
}
