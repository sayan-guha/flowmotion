import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, ErrorInfo, ReactNode } from 'react';
import {
  CompositionCollector,
  getRegisteredRoot,
  resolveCompositionMetadata,
} from '../core/index.js';
import type { CompositionDefinition, ResolvedCompositionMetadata } from '../core/index.js';
import { Player } from '../player/index.js';
import type { PlayerRef } from '../player/index.js';
import type {
  AiProviderSettings,
  AiTargetElement,
  AiTtsSampleResponse,
  CompositionSourceResponse,
  DeleteCompositionResponse,
  DirectTextEditResponse,
  NewVideoResponse,
  NewVideoThemeId,
  OpenAiTtsVoice,
  PersistedNarrationItem,
  PersistedVideoRecord,
  VideoLibraryItem,
} from '../renderer/ai/types.js';
import type {
  AuthStatusResponse,
  AuthSuccessResponse,
  AuthUser,
} from '../renderer/auth/types.js';
import { AiChatPanel, CHAT_HISTORY_STORAGE_KEY } from './AiChatPanel.js';
import type { ConversationResetSignal, ExternalTargetPromptRequest } from './AiChatPanel.js';
import { AccountModal } from './AccountModal.js';
import { AuthGate } from './AuthGate.js';
import { ExportModal } from './ExportModal.js';
import { NarrationEditPopup } from './NarrationEditPopup.js';
import { SceneElementsTray } from './SceneElementsTray.js';
import { TextEditPopup } from './TextEditPopup.js';
import { UserManagementModal } from './UserManagementModal.js';
import { VideoLibraryModal } from './VideoLibraryModal.js';
import { scanSceneElements } from './scene-scanner.js';
import type { ScannedSceneElement } from './scene-scanner.js';
import { STUDIO_STYLES } from './styles.js';

interface ErrorBoundaryState {
  error: Error | null;
}

class CompositionErrorBoundary extends Component<
  { resetKey: string; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is rendered visibly inside the Studio stage
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fm-empty-state">
          <div style={{ fontWeight: 700, color: '#fca5a5', fontSize: 15 }}>
            Composition Render Error
          </div>
          <div className="fm-error-box" style={{ maxWidth: 640, textAlign: 'left' }}>
            {this.state.error.stack || this.state.error.message}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface StudioAppProps {
  rootComponent?: ComponentType | null;
  initialCompositionId?: string;
}

const PENDING_SELECT_KEY = 'flowmotion_studio_pending_comp_v1';
const PENDING_AUTOPLAY_KEY = 'flowmotion_studio_pending_autoplay_v1';
const MAX_SIDEBAR_VIDEOS = 10;

type AspectPresetId = '16:9' | '9:16' | '1:1';

const ASPECT_PRESETS: Record<AspectPresetId, { label: string; width: number; height: number }> = {
  '16:9': { label: '16:9 Landscape (1280×720)', width: 1280, height: 720 },
  '9:16': { label: '9:16 Vertical (1080×1920)', width: 1080, height: 1920 },
  '1:1': { label: '1:1 Square (1080×1080)', width: 1080, height: 1080 },
};

const NEW_VIDEO_THEME_OPTIONS: Array<{ id: NewVideoThemeId; label: string }> = [
  { id: 'blank', label: 'Blank Canvas' },
  { id: 'stick', label: 'Stick Animation' },
  { id: 'conversation', label: 'Conversation (Characters)' },
  { id: 'text-image', label: 'Text & Image Slideshow' },
  { id: 'charts', label: 'Data & Charts' },
];

const NARRATION_VOICES: readonly OpenAiTtsVoice[] = [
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

const VIDEO_LANGUAGE_LIST: Array<{ name: string; label: string }> = [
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

function readStoredOpenAiTtsCreds(namespace?: string): { apiKey?: string; baseUrl?: string } {
  let apiKey = '';
  let baseUrl = '';
  const settingsKey = namespace ? `flowmotion_ai_settings_v1:${namespace}` : 'flowmotion_ai_settings_v1';
  const ttsStorageKey = namespace
    ? `flowmotion_tts_openai_key_v1:${namespace}`
    : 'flowmotion_tts_openai_key_v1';
  try {
    const rawSettings = window.localStorage.getItem(settingsKey);
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings) as Partial<AiProviderSettings>;
      if (parsed.provider === 'openai') {
        if (parsed.apiKey) apiKey = parsed.apiKey;
        if (parsed.baseUrl) baseUrl = parsed.baseUrl;
      }
    }
    const ttsKey = window.localStorage.getItem(ttsStorageKey);
    if (ttsKey && !apiKey) {
      apiKey = ttsKey;
    }
  } catch {
    // Ignore storage errors
  }
  return {
    apiKey: apiKey.trim() || undefined,
    baseUrl: baseUrl.trim() || undefined,
  };
}

function getUserInitials(user: AuthUser): string {
  const parts = (user.displayName || user.username || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return (parts[0] ?? 'U').slice(0, 2).toUpperCase();
}

function readSessionFlag(key: string): boolean {
  try {
    return window.sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

/**
 * Lean Developer Preview Studio for Flowmotion compositions.
 */
export function StudioApp({ rootComponent, initialCompositionId }: StudioAppProps) {
  const Root = rootComponent ?? getRegisteredRoot();

  const [compositions, setCompositions] = useState<CompositionDefinition[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialCompositionId ?? '');
  const [pendingSelectId, setPendingSelectId] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem(PENDING_SELECT_KEY);
    } catch {
      return null;
    }
  });
  const [playNonce, setPlayNonce] = useState(0);
  const [search, setSearch] = useState('');
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  const [showCheckerboard, setShowCheckerboard] = useState(false);
  const [showSafeArea, setShowSafeArea] = useState(false);
  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [rightPanelTab, setRightPanelTab] = useState<'chat' | 'inspector' | null>('chat');

  const [propsDraft, setPropsDraft] = useState<string>('{}');
  const [parsedProps, setParsedProps] = useState<Record<string, unknown>>({});
  const [compositionSource, setCompositionSource] = useState<CompositionSourceResponse | null>(null);
  const [isLoadingSource, setIsLoadingSource] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [sourceCopied, setSourceCopied] = useState(false);
  const [sourceRefreshNonce, setSourceRefreshNonce] = useState(0);
  const [resolvedMeta, setResolvedMeta] = useState<ResolvedCompositionMetadata | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [wysiwygEnabled, setWysiwygEnabled] = useState(true);
  const [sceneElements, setSceneElements] = useState<ScannedSceneElement[]>([]);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [hoveredElementId, setHoveredElementId] = useState<string | null>(null);
  const [textPopupOpen, setTextPopupOpen] = useState(false);
  const [scanNonce, setScanNonce] = useState(0);
  const [externalPromptRequest, setExternalPromptRequest] =
    useState<ExternalTargetPromptRequest | null>(null);
  const [showNewVideoModal, setShowNewVideoModal] = useState(false);
  const [newVideoName, setNewVideoName] = useState('');
  const [newVideoTheme, setNewVideoTheme] = useState<NewVideoThemeId>('blank');
  const [newVideoPreset, setNewVideoPreset] = useState<AspectPresetId>('16:9');
  const [newVideoDurationSec, setNewVideoDurationSec] = useState('4');
  const [newVideoAutoNarrate, setNewVideoAutoNarrate] = useState(false);
  const [newVideoNarrationVoice, setNewVideoNarrationVoice] = useState<OpenAiTtsVoice>('coral');
  const [newVideoLanguage, setNewVideoLanguage] = useState<string>('English');
  const [voiceSampleUrls, setVoiceSampleUrls] = useState<Record<string, string>>({});
  const [loadingSampleVoice, setLoadingSampleVoice] = useState<OpenAiTtsVoice | null>(null);
  const [voiceSampleError, setVoiceSampleError] = useState<string | null>(null);
  const [isCreatingNewVideo, setIsCreatingNewVideo] = useState(false);
  const [newVideoError, setNewVideoError] = useState<string | null>(null);
  const [activeNarrations, setActiveNarrations] = useState<PersistedNarrationItem[]>([]);
  const [selectedNarrationId, setSelectedNarrationId] = useState<string | null>(null);
  const [resetConversationSignal, setResetConversationSignal] =
    useState<ConversationResetSignal | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleteSourceFile, setDeleteSourceFile] = useState(true);
  const [isDeletingComp, setIsDeletingComp] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletedBanner, setDeletedBanner] = useState<{
    compositionId: string;
    snapshotId: string;
    removedCount: number;
    reverted?: boolean;
  } | null>(null);
  const [isUndoingDelete, setIsUndoingDelete] = useState(false);
  const [videoMetaMap, setVideoMetaMap] = useState<Record<string, VideoLibraryItem>>({});
  const [showLibraryModal, setShowLibraryModal] = useState(false);

  const [authState, setAuthState] = useState<{
    loading: boolean;
    authEnabled: boolean;
    initialized: boolean;
    selfSignupEnabled: boolean;
    user: AuthUser | null;
  }>({
    loading: true,
    authEnabled: false,
    initialized: true,
    selfSignupEnabled: false,
    user: null,
  });
  const [ownedCompositionIds, setOwnedCompositionIds] = useState<Set<string> | null>(null);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showUserManagementModal, setShowUserManagementModal] = useState(false);

  const registryRef = useRef<Map<string, CompositionDefinition>>(new Map());
  const syncScheduledRef = useRef(false);
  const playerRef = useRef<PlayerRef | null>(null);
  const voiceSampleAudioRef = useRef<HTMLAudioElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const pendingAutoPlayRef = useRef<boolean>(readSessionFlag(PENDING_AUTOPLAY_KEY));
  const reloadTimerRef = useRef<number | null>(null);

  const syncCompositions = useCallback(() => {
    syncScheduledRef.current = false;
    const next = Array.from(registryRef.current.values());
    setCompositions((prev) => {
      if (
        prev.length === next.length &&
        prev.every(
          (p, idx) =>
            p.id === next[idx]?.id &&
            p.component === next[idx]?.component &&
            p.width === next[idx]?.width &&
            p.height === next[idx]?.height &&
            p.fps === next[idx]?.fps &&
            p.durationInFrames === next[idx]?.durationInFrames,
        )
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  const scheduleSync = useCallback(() => {
    if (!syncScheduledRef.current) {
      syncScheduledRef.current = true;
      queueMicrotask(syncCompositions);
    }
  }, [syncCompositions]);

  const handleRegister = useCallback(
    (def: CompositionDefinition) => {
      registryRef.current.set(def.id, def);
      scheduleSync();
    },
    [scheduleSync],
  );

  const handleUnregister = useCallback(
    (id: string) => {
      if (registryRef.current.delete(id)) {
        scheduleSync();
      }
    },
    [scheduleSync],
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/__flowmotion/api/auth/status')
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          setAuthState({
            loading: false,
            authEnabled: false,
            initialized: true,
            selfSignupEnabled: false,
            user: null,
          });
          return;
        }
        const data = (await res.json()) as Partial<AuthStatusResponse>;
        if (cancelled) return;
        setAuthState({
          loading: false,
          authEnabled: Boolean(data.authEnabled),
          initialized: data.initialized ?? true,
          selfSignupEnabled: Boolean(data.selfSignupEnabled),
          user: data.user ?? null,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setAuthState({
            loading: false,
            authEnabled: false,
            initialized: true,
            selfSignupEnabled: false,
            user: null,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!showUserMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowUserMenu(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [showUserMenu]);

  useEffect(() => {
    return () => {
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current);
      }
    };
  }, []);

  const refreshVideoLibrary = useCallback(async () => {
    if (authState.loading) return;
    if (authState.authEnabled && !authState.user) return;
    try {
      const res = await fetch('/__flowmotion/api/ai/videos');
      if (res.status === 401 && authState.authEnabled) {
        setAuthState((prev) => ({ ...prev, user: null }));
        setOwnedCompositionIds(null);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { videos?: VideoLibraryItem[] };
      if (!Array.isArray(data.videos)) return;
      const next: Record<string, VideoLibraryItem> = {};
      const owned = new Set<string>();
      for (const item of data.videos) {
        next[item.compositionId] = item;
        owned.add(item.compositionId);
      }
      setVideoMetaMap(next);
      if (authState.authEnabled && authState.user) {
        setOwnedCompositionIds(owned);
      }
    } catch {
      // Ignore when running standalone without middleware
    }
  }, [authState.authEnabled, authState.loading, authState.user]);

  useEffect(() => {
    void refreshVideoLibrary();
  }, [refreshVideoLibrary, compositions.length]);

  useEffect(() => {
    if (!showNewVideoModal) {
      voiceSampleAudioRef.current?.pause();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCreatingNewVideo) {
        setShowNewVideoModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showNewVideoModal, isCreatingNewVideo]);

  useEffect(() => {
    if (!deleteTargetId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeletingComp) {
        setDeleteTargetId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTargetId, isDeletingComp]);

  const userScopedCompositions = useMemo(() => {
    if (!authState.authEnabled || !authState.user) {
      return compositions;
    }
    if (ownedCompositionIds === null) {
      return [];
    }
    return compositions.filter((c) => ownedCompositionIds.has(c.id));
  }, [authState.authEnabled, authState.user, compositions, ownedCompositionIds]);

  useEffect(() => {
    if (userScopedCompositions.length === 0) {
      if (authState.authEnabled && ownedCompositionIds !== null && selectedId) {
        setSelectedId('');
      }
      return;
    }
    if (pendingSelectId && userScopedCompositions.some((c) => c.id === pendingSelectId)) {
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current);
        reloadTimerRef.current = null;
      }
      setSelectedId(pendingSelectId);
      setPendingSelectId(null);
      try {
        window.sessionStorage.removeItem(PENDING_SELECT_KEY);
      } catch {
        // Ignore storage errors
      }
      return;
    }
    if (!selectedId || !userScopedCompositions.some((c) => c.id === selectedId)) {
      setSelectedId(userScopedCompositions[0]!.id);
    }
  }, [authState.authEnabled, ownedCompositionIds, pendingSelectId, selectedId, userScopedCompositions]);

  const handleCompositionCreated = useCallback(
    (compId: string) => {
      pendingAutoPlayRef.current = true;
      setSourceRefreshNonce((n) => n + 1);
      if (authState.authEnabled && authState.user) {
        setOwnedCompositionIds((prev) => new Set(prev ? [...prev, compId] : [compId]));
      }
      try {
        window.sessionStorage.setItem(PENDING_AUTOPLAY_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      if (registryRef.current.has(compId)) {
        setSelectedId(compId);
        setPlayNonce((n) => n + 1);
        return;
      }
      setPendingSelectId(compId);
      try {
        window.sessionStorage.setItem(PENDING_SELECT_KEY, compId);
      } catch {
        // Ignore storage errors
      }
    },
    [authState.authEnabled, authState.user],
  );

  const handlePreviewComposition = useCallback((compId: string) => {
    pendingAutoPlayRef.current = true;
    try {
      window.sessionStorage.setItem(PENDING_AUTOPLAY_KEY, '1');
    } catch {
      // Ignore storage errors
    }

    if (registryRef.current.has(compId)) {
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current);
        reloadTimerRef.current = null;
      }
      setSelectedId(compId);
      setPlayNonce((n) => n + 1);
      return;
    }

    setPendingSelectId(compId);
    try {
      window.sessionStorage.setItem(PENDING_SELECT_KEY, compId);
    } catch {
      // Ignore storage errors
    }

    if (reloadTimerRef.current !== null) {
      window.clearTimeout(reloadTimerRef.current);
    }
    reloadTimerRef.current = window.setTimeout(() => {
      reloadTimerRef.current = null;
      if (!registryRef.current.has(compId)) {
        try {
          window.location.reload();
        } catch {
          // Ignore reload failures in non-browser test environments
        }
      }
    }, 250);
  }, []);

  const refreshActiveNarrations = useCallback(async (compId?: string) => {
    if (!compId) {
      setActiveNarrations([]);
      return;
    }
    try {
      const res = await fetch(`/__flowmotion/api/ai/session/${encodeURIComponent(compId)}`);
      if (!res.ok) return;
      const data = (await res.json()) as Partial<PersistedVideoRecord>;
      if (Array.isArray(data.narrations)) {
        setActiveNarrations(data.narrations);
      } else {
        setActiveNarrations([]);
      }
    } catch {
      // Ignore when running standalone without middleware
    }
  }, []);

  const openNewVideoModal = useCallback(() => {
    setNewVideoName('');
    setNewVideoTheme('blank');
    setNewVideoPreset('16:9');
    setNewVideoDurationSec('4');
    setNewVideoAutoNarrate(false);
    setNewVideoNarrationVoice('coral');
    setNewVideoLanguage('English');
    setVoiceSampleError(null);
    setNewVideoError(null);
    setShowNewVideoModal(true);
  }, []);

  const handlePreviewVoiceSample = useCallback(
    async (voice: OpenAiTtsVoice, language: string) => {
      if (loadingSampleVoice || isCreatingNewVideo) return;
      setVoiceSampleError(null);

      const sampleKey = `${voice}:${language}`;
      const existingUrl = voiceSampleUrls[sampleKey];
      if (existingUrl) {
        const audio = voiceSampleAudioRef.current;
        if (audio) {
          audio.currentTime = 0;
          void Promise.resolve(audio.play()).catch(() => {
            // Ignore autoplay blocks in non-interactive environments
          });
        }
        return;
      }

      setLoadingSampleVoice(voice);
      const creds = readStoredOpenAiTtsCreds(authState.user?.id);
      try {
        const res = await fetch('/__flowmotion/api/ai/tts-sample', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            voice,
            language,
            apiKey: creds.apiKey,
            baseUrl: creds.baseUrl,
          }),
        });
        const data = (await res.json()) as Partial<AiTtsSampleResponse> & { error?: string };
        if (!res.ok || !data.audioUrl) {
          throw new Error(data.error || `Failed to load voice sample (${res.status})`);
        }
        const resolvedUrl = data.audioUrl;
        setVoiceSampleUrls((prev) => ({ ...prev, [sampleKey]: resolvedUrl }));
        window.setTimeout(() => {
          const audio = voiceSampleAudioRef.current;
          if (audio) {
            audio.currentTime = 0;
            void Promise.resolve(audio.play()).catch(() => {
              // Ignore autoplay blocks in non-interactive environments
            });
          }
        }, 0);
      } catch (err) {
        setVoiceSampleError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingSampleVoice(null);
      }
    },
    [isCreatingNewVideo, loadingSampleVoice, voiceSampleUrls],
  );

  const handleConfirmNewVideo = useCallback(async () => {
    if (isCreatingNewVideo) return;
    setIsCreatingNewVideo(true);
    setNewVideoError(null);

    const preset = ASPECT_PRESETS[newVideoPreset];
    const parsedSeconds = Number(newVideoDurationSec);
    const fps = 30;
    const durationInFrames =
      Number.isFinite(parsedSeconds) && parsedSeconds > 0
        ? Math.min(36000, Math.max(15, Math.round(parsedSeconds * fps)))
        : 120;
    const openAiCreds = newVideoAutoNarrate ? readStoredOpenAiTtsCreds(authState.user?.id) : {};

    try {
      const res = await fetch('/__flowmotion/api/ai/new-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          compositionId: newVideoName.trim() || undefined,
          theme: newVideoTheme,
          language: newVideoLanguage,
          width: preset.width,
          height: preset.height,
          fps,
          durationInFrames,
          autoNarrate: newVideoAutoNarrate,
          narrationVoice: newVideoAutoNarrate ? newVideoNarrationVoice : undefined,
          openaiApiKey: openAiCreds.apiKey,
          openaiBaseUrl: openAiCreds.baseUrl,
        }),
      });
      const data = (await res.json()) as Partial<NewVideoResponse> & { error?: string };
      if (!res.ok || !data.compositionId) {
        throw new Error(data.error || `Failed to create new video (${res.status})`);
      }

      const compId = data.compositionId;
      if (authState.authEnabled && authState.user) {
        setOwnedCompositionIds((prev) => new Set(prev ? [...prev, compId] : [compId]));
      }
      setShowNewVideoModal(false);
      setSelectedElementId(null);
      setSelectedNarrationId(null);
      setHoveredElementId(null);
      setTextPopupOpen(false);
      setExternalPromptRequest(null);
      setSearch('');
      setRightPanelTab('chat');
      setActiveNarrations(Array.isArray(data.narrations) ? data.narrations : []);
      setSourceRefreshNonce((n) => n + 1);
      pendingAutoPlayRef.current = false;

      const scopedChatKey = authState.user?.id
        ? `${CHAT_HISTORY_STORAGE_KEY}:${authState.user.id}`
        : CHAT_HISTORY_STORAGE_KEY;
      try {
        window.sessionStorage.removeItem(scopedChatKey);
        window.sessionStorage.removeItem(PENDING_AUTOPLAY_KEY);
      } catch {
        // Ignore storage errors
      }

      setResetConversationSignal({
        id: Date.now() + Math.random(),
        compositionId: compId,
        snapshotId: data.snapshotId,
        removedCount: data.removedFiles?.length ?? 0,
        theme: data.theme ?? newVideoTheme,
        strictTheme: data.strictTheme ?? newVideoTheme !== 'blank',
        language: data.language ?? newVideoLanguage,
      });
      void refreshVideoLibrary();

      if (registryRef.current.has(compId)) {
        if (reloadTimerRef.current !== null) {
          window.clearTimeout(reloadTimerRef.current);
          reloadTimerRef.current = null;
        }
        setSelectedId(compId);
      } else {
        setPendingSelectId(compId);
        try {
          window.sessionStorage.setItem(PENDING_SELECT_KEY, compId);
        } catch {
          // Ignore storage errors
        }
        if (reloadTimerRef.current !== null) {
          window.clearTimeout(reloadTimerRef.current);
        }
        reloadTimerRef.current = window.setTimeout(() => {
          reloadTimerRef.current = null;
          if (!registryRef.current.has(compId)) {
            try {
              window.location.reload();
            } catch {
              // Ignore reload failures in non-browser test environments
            }
          }
        }, 600);
      }
    } catch (err) {
      setNewVideoError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCreatingNewVideo(false);
    }
  }, [
    isCreatingNewVideo,
    newVideoAutoNarrate,
    newVideoDurationSec,
    newVideoLanguage,
    newVideoName,
    newVideoNarrationVoice,
    newVideoPreset,
    newVideoTheme,
  ]);

  const activeComposition = useMemo(
    () => userScopedCompositions.find((c) => c.id === selectedId) ?? userScopedCompositions[0] ?? null,
    [userScopedCompositions, selectedId],
  );

  const openDeleteModal = useCallback((compId: string) => {
    setDeleteTargetId(compId);
    setDeleteSourceFile(true);
    setDeleteError(null);
  }, []);

  const handleConfirmDeleteComposition = useCallback(async () => {
    if (!deleteTargetId || isDeletingComp) return;
    setIsDeletingComp(true);
    setDeleteError(null);

    try {
      const res = await fetch('/__flowmotion/api/ai/delete-composition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          compositionId: deleteTargetId,
          deleteFile: deleteSourceFile,
        }),
      });
      const data = (await res.json()) as Partial<DeleteCompositionResponse> & { error?: string };
      if (!res.ok || !data.snapshotId) {
        throw new Error(data.error || `Failed to delete composition (${res.status})`);
      }

      if (authState.authEnabled && authState.user) {
        setOwnedCompositionIds((prev) => {
          if (!prev) return prev;
          const next = new Set(prev);
          next.delete(deleteTargetId);
          return next;
        });
      }

      if (deleteTargetId === activeComposition?.id) {
        setSelectedElementId(null);
        setHoveredElementId(null);
        setTextPopupOpen(false);
        const remaining = userScopedCompositions.filter((c) => c.id !== deleteTargetId);
        setSelectedId(remaining[0]?.id ?? '');
      }

      setDeletedBanner({
        compositionId: deleteTargetId,
        snapshotId: data.snapshotId,
        removedCount: data.removedFiles?.length ?? 0,
      });
      setDeleteTargetId(null);
      void refreshVideoLibrary();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsDeletingComp(false);
    }
  }, [activeComposition?.id, compositions, deleteSourceFile, deleteTargetId, isDeletingComp]);

  const handleUndoDeleteComposition = useCallback(async () => {
    if (!deletedBanner?.snapshotId || isUndoingDelete || deletedBanner.reverted) return;
    setIsUndoingDelete(true);
    try {
      const res = await fetch('/__flowmotion/api/ai/revert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshotId: deletedBanner.snapshotId }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || `Failed to restore (${res.status})`);
      }
      if (authState.authEnabled && authState.user && deletedBanner.compositionId) {
        setOwnedCompositionIds((prev) =>
          new Set(prev ? [...prev, deletedBanner.compositionId] : [deletedBanner.compositionId]),
        );
      }
      setDeletedBanner((prev) => (prev ? { ...prev, reverted: true } : null));
      void refreshVideoLibrary();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUndoingDelete(false);
    }
  }, [deletedBanner, isUndoingDelete]);

  // Execute queued autoplay once Player mounts with the resolved composition
  useEffect(() => {
    if (!pendingAutoPlayRef.current || !resolvedMeta || resolvedMeta.id !== selectedId) {
      return;
    }
    if (!playerRef.current) {
      return;
    }
    pendingAutoPlayRef.current = false;
    try {
      window.sessionStorage.removeItem(PENDING_AUTOPLAY_KEY);
    } catch {
      // Ignore storage errors
    }
    playerRef.current.seekTo(0);
    playerRef.current.play();
  }, [resolvedMeta, selectedId, playNonce]);

  // Reset selected element and refresh persisted narrations when switching compositions
  useEffect(() => {
    setSelectedElementId(null);
    setSelectedNarrationId(null);
    setHoveredElementId(null);
    setTextPopupOpen(false);
    void refreshActiveNarrations(activeComposition?.id);
  }, [activeComposition?.id, refreshActiveNarrations]);

  // Scan visible DOM scene elements whenever paused or frame/props change
  useEffect(() => {
    if (!resolvedMeta || isPlaying) {
      return;
    }
    let rafId = 0;
    const runScan = () => {
      if (!stageRef.current) return;
      const scanned = scanSceneElements(
        stageRef.current,
        resolvedMeta.width,
        resolvedMeta.height,
      );
      setSceneElements(scanned);
    };
    rafId = window.requestAnimationFrame(runScan);
    return () => window.cancelAnimationFrame(rafId);
  }, [resolvedMeta, currentFrame, isPlaying, propsDraft, activeComposition, scanNonce]);

  const selectedElement = useMemo(
    () => sceneElements.find((el) => el.id === selectedElementId) ?? null,
    [sceneElements, selectedElementId],
  );

  const selectedNarration = useMemo(
    () => activeNarrations.find((n) => n.id === selectedNarrationId) ?? null,
    [activeNarrations, selectedNarrationId],
  );

  const selectSceneElement = useCallback((el: ScannedSceneElement | null) => {
    if (!el) {
      setSelectedElementId(null);
      setTextPopupOpen(false);
      return;
    }
    setSelectedNarrationId(null);
    setSelectedElementId(el.id);
    const isTextLike = el.category === 'text' || el.category === 'speech-bubble';
    setTextPopupOpen(isTextLike);
  }, []);

  const selectNarrationElement = useCallback((narration: PersistedNarrationItem | null) => {
    if (!narration) {
      setSelectedNarrationId(null);
      return;
    }
    setSelectedElementId(null);
    setTextPopupOpen(false);
    setSelectedNarrationId(narration.id);
  }, []);

  const handleDirectTextApplied = useCallback((res: DirectTextEditResponse) => {
    if (res.updatedPropKey) {
      setParsedProps((prev) => {
        const next = { ...prev, [res.updatedPropKey!]: res.newText };
        setPropsDraft(JSON.stringify(next, null, 2));
        return next;
      });
    }
    setScanNonce((n) => n + 1);
    setSourceRefreshNonce((n) => n + 1);
  }, []);

  const handleDirectTextReverted = useCallback((res: DirectTextEditResponse) => {
    if (res.updatedPropKey) {
      setParsedProps((prev) => {
        const next = { ...prev, [res.updatedPropKey!]: res.oldText };
        setPropsDraft(JSON.stringify(next, null, 2));
        return next;
      });
    }
    setScanNonce((n) => n + 1);
    setSourceRefreshNonce((n) => n + 1);
  }, []);

  const handlePromptSelectedElement = useCallback(
    (el: ScannedSceneElement, promptText: string) => {
      const targetElement: AiTargetElement = {
        id: el.id,
        label: el.label,
        category: el.category,
        tagName: el.tagName,
        frame: currentFrame,
        textPreview: el.textPreview,
        rect: el.rect,
        styles: el.styles,
        htmlSnippet: el.htmlSnippet,
      };
      setRightPanelTab('chat');
      setExternalPromptRequest({
        id: Date.now() + Math.random(),
        prompt: promptText,
        targetElement,
      });
    },
    [currentFrame],
  );

  // Order hitboxes so smaller foreground elements sit on top of larger background layers
  const overlayElements = useMemo(() => {
    return [...sceneElements].sort(
      (a, b) => b.rect.width * b.rect.height - a.rect.width * a.rect.height,
    );
  }, [sceneElements]);

  const stageOverlay = useMemo(() => {
    if (isPlaying || !wysiwygEnabled || overlayElements.length === 0) {
      return null;
    }
    return (
      <>
        {overlayElements.map((el) => {
          const isSelected = el.id === selectedElementId;
          const isHovered = el.id === hoveredElementId;
          return (
            <div
              key={el.id}
              role="button"
              tabIndex={-1}
              aria-label={`Select ${el.category} ${el.label}`}
              onMouseEnter={(e) => {
                e.stopPropagation();
                setHoveredElementId(el.id);
              }}
              onMouseLeave={(e) => {
                e.stopPropagation();
                setHoveredElementId((prev) => (prev === el.id ? null : prev));
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (el.id === selectedElementId) {
                  selectSceneElement(null);
                } else {
                  selectSceneElement(el);
                }
              }}
              style={{
                position: 'absolute',
                left: el.rect.x,
                top: el.rect.y,
                width: Math.max(8, el.rect.width),
                height: Math.max(8, el.rect.height),
                pointerEvents: 'auto',
                cursor: 'pointer',
                boxSizing: 'border-box',
                border: isSelected
                  ? '2px solid #e05638'
                  : isHovered
                    ? '1.5px dashed #d49b3d'
                    : '1px solid transparent',
                backgroundColor: isSelected
                  ? 'rgba(224, 86, 56, 0.14)'
                  : isHovered
                    ? 'rgba(212, 155, 61, 0.09)'
                    : 'transparent',
              }}
            >
              {(isSelected || isHovered) && (
                <div
                  style={{
                    position: 'absolute',
                    top: el.rect.y < 28 ? 2 : -22,
                    left: 0,
                    padding: '2px 7px',
                    borderRadius: 3,
                    backgroundColor: isSelected ? '#e05638' : '#b8832c',
                    color: '#ffffff',
                    fontFamily: '"Cascadia Mono", "JetBrains Mono", ui-monospace, monospace',
                    fontSize: 10.5,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    pointerEvents: 'none',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.55)',
                  }}
                >
                  [{el.category}] {el.label}
                </div>
              )}
              {isSelected && (
                <>
                  <span className="fm-wy-handle tl" />
                  <span className="fm-wy-handle tr" />
                  <span className="fm-wy-handle bl" />
                  <span className="fm-wy-handle br" />
                </>
              )}
            </div>
          );
        })}
      </>
    );
  }, [isPlaying, wysiwygEnabled, overlayElements, selectedElementId, hoveredElementId]);

  // Reset default props when switching active composition
  useEffect(() => {
    if (!activeComposition) return;
    const defaults = activeComposition.defaultProps ?? {};
    setParsedProps(defaults);
    setPropsDraft(JSON.stringify(defaults, null, 2));
    setSourceCopied(false);
  }, [activeComposition?.id]);

  const fetchCompositionSource = useCallback(
    async (compId: string, signal?: AbortSignal) => {
      setIsLoadingSource(true);
      setSourceError(null);
      try {
        const res = await fetch(`/__flowmotion/api/ai/source/${encodeURIComponent(compId)}`, {
          signal,
        });
        const data = (await res.json()) as Partial<CompositionSourceResponse> & { error?: string };
        if (signal?.aborted) return;
        if (!res.ok || !data.path || typeof data.content !== 'string') {
          throw new Error(data.error || `Failed to load source code (${res.status})`);
        }
        setCompositionSource({
          compositionId: data.compositionId ?? compId,
          path: data.path,
          content: data.content,
        });
      } catch (err) {
        if (signal?.aborted) return;
        setCompositionSource(null);
        setSourceError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!signal?.aborted) {
          setIsLoadingSource(false);
        }
      }
    },
    [],
  );

  // Load generated TSX code whenever the Code tab is open for the active composition
  useEffect(() => {
    if (rightPanelTab !== 'inspector' || !activeComposition?.id) {
      return;
    }
    const controller = new AbortController();
    void fetchCompositionSource(activeComposition.id, controller.signal);
    return () => controller.abort();
  }, [rightPanelTab, activeComposition?.id, sourceRefreshNonce, fetchCompositionSource]);

  const handleCopyCompositionSource = useCallback(async () => {
    if (!compositionSource?.content) return;
    try {
      await navigator.clipboard.writeText(compositionSource.content);
      setSourceCopied(true);
      window.setTimeout(() => setSourceCopied(false), 1500);
    } catch {
      // Clipboard API may be unavailable in non-secure contexts
    }
  }, [compositionSource?.content]);

  // Resolve dynamic calculateMetadata whenever composition or props change
  useEffect(() => {
    if (!activeComposition) {
      setResolvedMeta(null);
      return;
    }

    const controller = new AbortController();
    setMetaError(null);

    resolveCompositionMetadata(activeComposition, parsedProps, controller.signal)
      .then((meta) => {
        if (!controller.signal.aborted) {
          setResolvedMeta(meta);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setMetaError(err instanceof Error ? err.message : String(err));
        }
      });

    return () => controller.abort();
  }, [activeComposition, parsedProps]);

  const orderedCompositions = useMemo(() => {
    const withOrder = userScopedCompositions.map((comp, idx) => ({
      comp,
      idx,
      updatedAt: videoMetaMap[comp.id]?.updatedAt ?? 0,
    }));
    withOrder.sort((a, b) => {
      if (b.updatedAt !== a.updatedAt) {
        return b.updatedAt - a.updatedAt;
      }
      return a.idx - b.idx;
    });
    return withOrder.map((entry) => entry.comp);
  }, [userScopedCompositions, videoMetaMap]);

  const filteredCompositions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orderedCompositions;
    return orderedCompositions.filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.folderPath.join('/').toLowerCase().includes(q),
    );
  }, [orderedCompositions, search]);

  const visibleSidebarCompositions = useMemo(
    () => filteredCompositions.slice(0, MAX_SIDEBAR_VIDEOS),
    [filteredCompositions],
  );

  const hiddenSidebarCount = Math.max(
    0,
    filteredCompositions.length - visibleSidebarCompositions.length,
  );

  const groupedCompositions = useMemo(() => {
    const groups = new Map<string, CompositionDefinition[]>();
    for (const comp of visibleSidebarCompositions) {
      const folder = comp.folderPath.length > 0 ? comp.folderPath.join(' / ') : 'Compositions';
      const existing = groups.get(folder) ?? [];
      existing.push(comp);
      groups.set(folder, existing);
    }
    return Array.from(groups.entries());
  }, [visibleSidebarCompositions]);

  const libraryItems = useMemo(
    () =>
      orderedCompositions.map((composition) => ({
        composition,
        meta: videoMetaMap[composition.id],
      })),
    [orderedCompositions, videoMetaMap],
  );

  const handleAuthenticated = useCallback((res: AuthSuccessResponse) => {
    setOwnedCompositionIds(null);
    setVideoMetaMap({});
    setSelectedId('');
    setActiveNarrations([]);
    setCompositionSource(null);
    setAuthState({
      loading: false,
      authEnabled: true,
      initialized: res.initialized,
      selfSignupEnabled: res.selfSignupEnabled,
      user: res.user,
    });
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await fetch('/__flowmotion/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout
    }
    setShowUserMenu(false);
    setShowAccountModal(false);
    setShowUserManagementModal(false);
    setShowNewVideoModal(false);
    setShowLibraryModal(false);
    setShowExportModal(false);
    setOwnedCompositionIds(null);
    setVideoMetaMap({});
    setSelectedId('');
    setActiveNarrations([]);
    setCompositionSource(null);
    setAuthState((prev) => ({ ...prev, user: null }));
  }, []);

  if (authState.loading) {
    return (
      <div className="fm-studio-root">
        <style>{STUDIO_STYLES}</style>
        <div className="fm-auth-shell">
          <div className="fm-comp-sub">Checking workspace session...</div>
        </div>
      </div>
    );
  }

  if (authState.authEnabled && !authState.user) {
    return (
      <div className="fm-studio-root">
        <style>{STUDIO_STYLES}</style>
        <AuthGate
          initialized={authState.initialized}
          selfSignupEnabled={authState.selfSignupEnabled}
          onAuthenticated={handleAuthenticated}
        />
      </div>
    );
  }

  return (
    <div className="fm-studio-root">
      <style>{STUDIO_STYLES}</style>
      {/* Hidden live discovery tree so Vite Fast Refresh updates reflect immediately */}
      {Root && (
        <div style={{ display: 'none' }}>
          <CompositionCollector onRegister={handleRegister} onUnregister={handleUnregister}>
            <Root />
          </CompositionCollector>
        </div>
      )}

      {/* Top Header */}
      <header className="fm-header">
        <div className="fm-brand">
          <span className="fm-brand-badge">F</span>
          <span>Flowmotion</span>
          {resolvedMeta && (
            <span className="fm-meta-pill">
              <strong>{resolvedMeta.id}</strong> · {resolvedMeta.width}×{resolvedMeta.height} ·{' '}
              {resolvedMeta.fps}fps ·{' '}
              {(resolvedMeta.durationInFrames / Math.max(1, resolvedMeta.fps)).toFixed(2)}s
            </span>
          )}
        </div>

        <div className="fm-toolbar">
          <div className="fm-toolbar-cluster" role="group" aria-label="Workspace and viewport controls">
            <button
              type="button"
              className={`fm-btn ${showLeftSidebar ? 'active' : ''}`}
              onClick={() => setShowLeftSidebar((v) => !v)}
              title="Toggle compositions bin"
            >
              Clips
            </button>
            <div className="fm-toolbar-sep" />
            <select
              className="fm-select"
              value={zoom === 'fit' ? 'fit' : String(zoom)}
              onChange={(e) => setZoom(e.target.value === 'fit' ? 'fit' : Number(e.target.value))}
              title="Viewport zoom"
            >
              <option value="fit">Fit</option>
              <option value="0.25">25%</option>
              <option value="0.5">50%</option>
              <option value="0.75">75%</option>
              <option value="1">100%</option>
            </select>
            <button
              type="button"
              className={`fm-btn ${showCheckerboard ? 'active' : ''}`}
              onClick={() => setShowCheckerboard((v) => !v)}
              title="Toggle transparency grid"
            >
              Grid
            </button>
            <button
              type="button"
              className={`fm-btn ${showSafeArea ? 'active' : ''}`}
              onClick={() => setShowSafeArea((v) => !v)}
              title="Toggle title/action safe guides"
            >
              Guides
            </button>
            <div className="fm-toolbar-sep" />
            <button
              type="button"
              className={`fm-btn ${rightPanelTab !== null ? 'active' : ''}`}
              onClick={() => setRightPanelTab((v) => (v === null ? 'chat' : null))}
              title="Toggle right dock"
            >
              Dock
            </button>
          </div>

          <button
            type="button"
            className="fm-btn"
            disabled={!activeComposition || !resolvedMeta}
            onClick={() => setShowExportModal(true)}
            title="Render and export the active composition to MP4 or GIF"
          >
            Export MP4
          </button>

          <button
            type="button"
            className="fm-btn-primary"
            onClick={openNewVideoModal}
            title="Start a new video composition"
          >
            + New Video
          </button>

          {authState.authEnabled && authState.user && (
            <div className="fm-user-menu-anchor" ref={userMenuRef}>
              <button
                type="button"
                className="fm-user-pill"
                aria-label="User account menu"
                aria-expanded={showUserMenu}
                onClick={() => setShowUserMenu((v) => !v)}
              >
                <span className="fm-user-avatar">{getUserInitials(authState.user)}</span>
                <span className="fm-user-pill-name">{authState.user.displayName}</span>
                {authState.user.role === 'admin' && (
                  <span className="fm-user-admin-dot" title="Administrator" />
                )}
              </button>
              {showUserMenu && (
                <div className="fm-user-menu" role="menu" aria-label="Account actions">
                  <div className="fm-user-menu-header">
                    <strong style={{ fontSize: 12.5, color: 'var(--fm-text)' }}>
                      {authState.user.displayName}
                    </strong>
                    <span className="fm-comp-sub">
                      @{authState.user.username} · {authState.user.role}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="fm-user-menu-item"
                    onClick={() => {
                      setShowUserMenu(false);
                      setShowAccountModal(true);
                    }}
                  >
                    Profile &amp; Security
                  </button>
                  {authState.user.role === 'admin' && (
                    <button
                      type="button"
                      role="menuitem"
                      className="fm-user-menu-item"
                      onClick={() => {
                        setShowUserMenu(false);
                        setShowUserManagementModal(true);
                      }}
                    >
                      Manage Users
                    </button>
                  )}
                  <div className="fm-user-menu-sep" />
                  <button
                    type="button"
                    role="menuitem"
                    className="fm-user-menu-item danger"
                    onClick={() => void handleSignOut()}
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Main 3-Pane Workspace */}
      <div className="fm-workspace">
        {/* Left Composition Sidebar */}
        {showLeftSidebar && (
        <aside className="fm-sidebar">
          <div className="fm-search-wrap">
            <input
              type="text"
              className="fm-search-input"
              placeholder="Filter compositions..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="fm-comp-list">
            {deletedBanner && (
              <div className="fm-delete-banner" role="status">
                <span>
                  {deletedBanner.reverted
                    ? `Restored "${deletedBanner.compositionId}"`
                    : `Deleted "${deletedBanner.compositionId}"`}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {!deletedBanner.reverted && (
                    <button
                      type="button"
                      className="fm-btn"
                      disabled={isUndoingDelete}
                      onClick={() => void handleUndoDeleteComposition()}
                      style={{ padding: '2px 6px', fontSize: 11 }}
                    >
                      {isUndoingDelete ? 'Restoring...' : 'Undo Delete'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="fm-attach-remove"
                    aria-label="Dismiss deleted notice"
                    onClick={() => setDeletedBanner(null)}
                  >
                    ×
                  </button>
                </div>
              </div>
            )}
            {!Root && (
              <div className="fm-error-box">
                No Root registered. Call registerRoot(Root) in your entry file or export default Root.
              </div>
            )}
            {groupedCompositions.map(([folder, items]) => (
              <div key={folder} style={{ marginBottom: 6 }}>
                <div className="fm-folder-label">{folder}</div>
                {items.map((comp) => {
                  const meta = videoMetaMap[comp.id];
                  const hasActivity = Boolean(meta && (meta.messageCount > 0 || meta.uploadCount > 0));
                  const durationSec = (comp.durationInFrames / Math.max(1, comp.fps)).toFixed(1);
                  return (
                    <div key={comp.id} className="fm-comp-row">
                      <button
                        type="button"
                        className={`fm-comp-item ${comp.id === activeComposition?.id ? 'selected' : ''}`}
                        onClick={() => setSelectedId(comp.id)}
                        title={`${comp.id} — ${comp.width}×${comp.height} · ${comp.fps}fps · ${comp.durationInFrames} frames`}
                      >
                        <span className="fm-comp-item-head">
                          <span className="fm-comp-item-title">{comp.id}</span>
                          {hasActivity && <span className="fm-activity-dot" title="Has AI session history" />}
                        </span>
                        <span className="fm-comp-sub">
                          {durationSec}s · {comp.width}×{comp.height}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="fm-comp-delete-btn"
                        aria-label={`Delete ${comp.id}`}
                        title={`Delete ${comp.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openDeleteModal(comp.id);
                        }}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
            {(userScopedCompositions.length > 0 || hiddenSidebarCount > 0) && (
              <button
                type="button"
                className="fm-more-btn"
                onClick={() => setShowLibraryModal(true)}
                title="Browse all videos with search and advanced filters"
              >
                <span>More...</span>
                {hiddenSidebarCount > 0 && (
                  <span className="fm-comp-sub">+{hiddenSidebarCount}</span>
                )}
              </button>
            )}
          </div>
        </aside>
        )}

        {/* Center Viewport + WYSIWYG Scene Elements Tray */}
        <main className="fm-stage-pane">
          {activeComposition && resolvedMeta ? (
            <>
              <div className="fm-player-wrap">
                <CompositionErrorBoundary resetKey={`${resolvedMeta.id}:${propsDraft}`}>
                  <Player
                    key={resolvedMeta.id}
                    ref={playerRef}
                    stageRef={stageRef}
                    stageOverlay={stageOverlay}
                    component={activeComposition.component}
                    compositionId={resolvedMeta.id}
                    compositionWidth={resolvedMeta.width}
                    compositionHeight={resolvedMeta.height}
                    fps={resolvedMeta.fps}
                    durationInFrames={resolvedMeta.durationInFrames}
                    inputProps={resolvedMeta.props}
                    zoom={zoom}
                    showCheckerboard={showCheckerboard}
                    showSafeArea={showSafeArea}
                    onFrameUpdate={setCurrentFrame}
                    onPlayStateChange={setIsPlaying}
                    controls
                    loop
                  />
                </CompositionErrorBoundary>

                {!isPlaying &&
                  textPopupOpen &&
                  selectedElement &&
                  (selectedElement.category === 'text' ||
                    selectedElement.category === 'speech-bubble') && (
                    <TextEditPopup
                      element={selectedElement}
                      compositionId={resolvedMeta.id}
                      onClose={() => setTextPopupOpen(false)}
                      onApplied={handleDirectTextApplied}
                      onReverted={handleDirectTextReverted}
                    />
                  )}

                {!isPlaying && selectedNarration && (
                    <NarrationEditPopup
                    narration={selectedNarration}
                    compositionId={resolvedMeta.id}
                    currentFrame={currentFrame}
                    storageNamespace={authState.user?.id}
                    onClose={() => setSelectedNarrationId(null)}
                    onUpdated={(res) => {
                      setSourceRefreshNonce((n) => n + 1);
                      if (Array.isArray(res.narrations)) {
                        setActiveNarrations(
                          [...res.narrations].sort((a, b) => a.startFrame - b.startFrame),
                        );
                        return;
                      }
                      setActiveNarrations((prev) =>
                        prev
                          .map((n) => (n.id === res.narration.id ? res.narration : n))
                          .sort((a, b) => a.startFrame - b.startFrame),
                      );
                    }}
                    onDeleted={(res) => {
                      setActiveNarrations((prev) => prev.filter((n) => n.id !== res.narrationId));
                      setSelectedNarrationId(null);
                      setSourceRefreshNonce((n) => n + 1);
                    }}
                    onReverted={() => {
                      setSourceRefreshNonce((n) => n + 1);
                      void refreshActiveNarrations(resolvedMeta.id);
                    }}
                  />
                )}
              </div>

              <SceneElementsTray
                elements={sceneElements}
                narrations={activeNarrations}
                selectedElementId={selectedElementId}
                selectedNarrationId={selectedNarrationId}
                hoveredElementId={hoveredElementId}
                currentFrame={currentFrame}
                isPlaying={isPlaying}
                wysiwygEnabled={wysiwygEnabled}
                activeCompositionId={activeComposition?.id}
                storageNamespace={authState.user?.id}
                onToggleWysiwyg={() => setWysiwygEnabled((v) => !v)}
                onSelectElement={selectSceneElement}
                onSelectNarration={selectNarrationElement}
                onNarrationsChanged={() => {
                  setSourceRefreshNonce((n) => n + 1);
                  void refreshActiveNarrations(activeComposition?.id);
                }}
                onOpenTextEditor={() => setTextPopupOpen(true)}
                onHoverElement={setHoveredElementId}
                onPromptSelectedElement={handlePromptSelectedElement}
              />
            </>
          ) : authState.authEnabled && authState.user && ownedCompositionIds !== null ? (
            <div className="fm-empty-state">
              <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--fm-text)' }}>
                No Videos in Your Workspace Yet
              </div>
              <div className="fm-comp-sub" style={{ maxWidth: 380, textAlign: 'center' }}>
                Create your first video or prompt AI Chat on the right. Your videos, chats, and
                uploaded files are private to your account.
              </div>
              <button
                type="button"
                className="fm-btn-primary"
                onClick={openNewVideoModal}
              >
                + New Video
              </button>
            </div>
          ) : (
            <div className="fm-empty-state">
              <div style={{ fontWeight: 600, fontSize: 15 }}>No Composition Selected</div>
              <div>Add a &lt;Composition /&gt; inside your Root component to preview it here.</div>
            </div>
          )}
        </main>

        {/* Right Tabbed Panel: AI Chat & Generated Code */}
        {rightPanelTab !== null && (
          <aside className="fm-right-panel">
            <div className="fm-tabs">
              <button
                type="button"
                className={`fm-tab ${rightPanelTab === 'chat' ? 'active' : ''}`}
                onClick={() => setRightPanelTab('chat')}
              >
                AI Chat
              </button>
              <button
                type="button"
                className={`fm-tab ${rightPanelTab === 'inspector' ? 'active' : ''}`}
                onClick={() => setRightPanelTab('inspector')}
              >
                Code
              </button>
            </div>

            {rightPanelTab === 'chat' ? (
              <AiChatPanel
                activeCompositionId={activeComposition?.id}
                selectedElement={selectedElement}
                currentFrame={currentFrame}
                onClearSelectedElement={() => setSelectedElementId(null)}
                externalPromptRequest={externalPromptRequest}
                resetSignal={resetConversationSignal}
                storageNamespace={authState.user?.id}
                onCompositionCreated={handleCompositionCreated}
                onPreviewComposition={handlePreviewComposition}
                onVideoActivity={(targetCompId) => {
                  setSourceRefreshNonce((n) => n + 1);
                  void refreshVideoLibrary();
                  void refreshActiveNarrations(targetCompId ?? activeComposition?.id);
                }}
              />
            ) : (
              <div className="fm-inspector-body">
                {resolvedMeta && (
                  <div className="fm-spec-strip" aria-label="Composition specifications">
                    <span>
                      {resolvedMeta.width}×{resolvedMeta.height}
                    </span>
                    <span>{resolvedMeta.fps} FPS</span>
                    <span>{resolvedMeta.durationInFrames}F</span>
                    <span>
                      {(resolvedMeta.durationInFrames / Math.max(1, resolvedMeta.fps)).toFixed(2)}s
                    </span>
                  </div>
                )}

                {metaError && <div className="fm-error-box">calculateMetadata: {metaError}</div>}

                <div className="fm-source-code-section">
                  <div className="fm-props-header">
                    <span className="fm-kv-label">Generated Code</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {activeComposition?.id && (
                        <button
                          type="button"
                          className="fm-btn"
                          disabled={isLoadingSource}
                          onClick={() => void fetchCompositionSource(activeComposition.id)}
                          title="Reload composition source code"
                        >
                          {isLoadingSource ? 'Loading...' : 'Refresh'}
                        </button>
                      )}
                      {compositionSource?.content && (
                        <button
                          type="button"
                          className="fm-btn"
                          onClick={() => void handleCopyCompositionSource()}
                          title="Copy composition code to clipboard"
                        >
                          {sourceCopied ? 'Copied!' : 'Copy'}
                        </button>
                      )}
                    </div>
                  </div>

                  {!activeComposition ? (
                    <div className="fm-comp-sub">Select a composition to view its source code.</div>
                  ) : sourceError ? (
                    <div className="fm-error-box">{sourceError}</div>
                  ) : isLoadingSource && !compositionSource ? (
                    <div className="fm-comp-sub">Loading composition code...</div>
                  ) : compositionSource ? (
                    <div className="fm-source-code-wrap">
                      <div className="fm-source-code-toolbar">
                        <span className="fm-file-pill" title={compositionSource.path}>
                          {compositionSource.path}
                        </span>
                        <span className="fm-comp-sub">
                          {compositionSource.content.split(/\r?\n/).length} lines
                        </span>
                      </div>
                      <pre
                        className="fm-source-code-block"
                        aria-label="Generated composition code"
                      >
                        <code>{compositionSource.content}</code>
                      </pre>
                    </div>
                  ) : (
                    <div className="fm-comp-sub">No composition code available.</div>
                  )}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {showNewVideoModal && (
        <div className="fm-modal-backdrop">
          <div
            className="fm-modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Start New Video"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fm-text-popup-header">
              <span style={{ fontWeight: 700, fontSize: 15, color: '#f8fafc' }}>
                Start New Video
              </span>
              <button
                type="button"
                className="fm-attach-remove"
                aria-label="Close new video dialog"
                disabled={isCreatingNewVideo}
                onClick={() => setShowNewVideoModal(false)}
              >
                ×
              </button>
            </div>

            <div style={{ fontSize: 12.5, lineHeight: 1.45, color: '#94a3b8' }}>
              Starts a fresh composition and persistent chat session in{' '}
              <code>src/compositions/</code> while keeping all previous videos available in the
              left panel.
            </div>

            <div className="fm-settings-row">
              <label className="fm-kv-label" htmlFor="fm-new-video-name">
                Video Name
              </label>
              <input
                id="fm-new-video-name"
                type="text"
                className="fm-search-input"
                placeholder="NewVideo"
                value={newVideoName}
                onChange={(e) => setNewVideoName(e.target.value)}
                disabled={isCreatingNewVideo}
              />
            </div>

            <div className="fm-settings-row">
              <label className="fm-kv-label" htmlFor="fm-new-video-theme">
                Theme
              </label>
              <select
                id="fm-new-video-theme"
                className="fm-select"
                value={newVideoTheme}
                onChange={(e) => setNewVideoTheme(e.target.value as NewVideoThemeId)}
                disabled={isCreatingNewVideo}
              >
                {NEW_VIDEO_THEME_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="fm-settings-row">
              <label className="fm-kv-label" htmlFor="fm-new-video-aspect">
                Aspect Ratio
              </label>
              <select
                id="fm-new-video-aspect"
                className="fm-select"
                value={newVideoPreset}
                onChange={(e) => setNewVideoPreset(e.target.value as AspectPresetId)}
                disabled={isCreatingNewVideo}
              >
                {(Object.keys(ASPECT_PRESETS) as AspectPresetId[]).map((key) => (
                  <option key={key} value={key}>
                    {ASPECT_PRESETS[key].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="fm-settings-row">
              <label className="fm-kv-label" htmlFor="fm-new-video-duration">
                Duration (seconds)
              </label>
              <input
                id="fm-new-video-duration"
                type="number"
                min={1}
                max={300}
                step={1}
                className="fm-search-input"
                value={newVideoDurationSec}
                onChange={(e) => setNewVideoDurationSec(e.target.value)}
                disabled={isCreatingNewVideo}
              />
            </div>

            <div className="fm-settings-row">
              <label className="fm-kv-label" htmlFor="fm-new-video-language">
                Language
              </label>
              <select
                id="fm-new-video-language"
                className="fm-select"
                aria-label="Language"
                value={newVideoLanguage}
                onChange={(e) => {
                  voiceSampleAudioRef.current?.pause();
                  setVoiceSampleError(null);
                  setNewVideoLanguage(e.target.value);
                }}
                disabled={isCreatingNewVideo}
              >
                {VIDEO_LANGUAGE_LIST.map((lang) => (
                  <option key={lang.name} value={lang.name}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="fm-settings-row">
              <label
                htmlFor="fm-new-video-autonarrate"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12.5,
                  color: '#e2e8f0',
                  cursor: 'pointer',
                }}
              >
                <input
                  id="fm-new-video-autonarrate"
                  type="checkbox"
                  checked={newVideoAutoNarrate}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setNewVideoAutoNarrate(checked);
                    if (!checked) {
                      voiceSampleAudioRef.current?.pause();
                    }
                  }}
                  disabled={isCreatingNewVideo}
                />
                Auto-generate narration
              </label>
              {newVideoAutoNarrate && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                  <label className="fm-kv-label" htmlFor="fm-new-video-voice">
                    Voice-over
                  </label>
                  <div className="fm-voice-picker-row">
                    <select
                      id="fm-new-video-voice"
                      className="fm-select"
                      aria-label="Voice-over"
                      style={{ flex: 1 }}
                      value={newVideoNarrationVoice}
                      onChange={(e) => {
                        voiceSampleAudioRef.current?.pause();
                        setVoiceSampleError(null);
                        setNewVideoNarrationVoice(e.target.value as OpenAiTtsVoice);
                      }}
                      disabled={isCreatingNewVideo}
                    >
                      {NARRATION_VOICES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="fm-btn"
                      aria-label="Preview voice sample"
                      disabled={isCreatingNewVideo || loadingSampleVoice !== null}
                      onClick={() =>
                        void handlePreviewVoiceSample(newVideoNarrationVoice, newVideoLanguage)
                      }
                      title={`Listen to a ${newVideoLanguage} sample of "${newVideoNarrationVoice}"`}
                    >
                      {loadingSampleVoice === newVideoNarrationVoice ? 'Loading...' : '▶ Preview'}
                    </button>
                  </div>
                  {voiceSampleUrls[`${newVideoNarrationVoice}:${newVideoLanguage}`] && (
                    <audio
                      ref={voiceSampleAudioRef}
                      controls
                      aria-label="Voice sample player"
                      src={voiceSampleUrls[`${newVideoNarrationVoice}:${newVideoLanguage}`]}
                      className="fm-voice-sample-audio"
                    />
                  )}
                  {voiceSampleError && <div className="fm-error-box">{voiceSampleError}</div>}
                  <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                    Narrative &amp; dialogue text in this video will be voiced automatically.
                  </span>
                </div>
              )}
            </div>

            {newVideoError && <div className="fm-error-box">{newVideoError}</div>}

            <div className="fm-modal-actions">
              <button
                type="button"
                className="fm-btn"
                disabled={isCreatingNewVideo}
                onClick={() => setShowNewVideoModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="fm-btn-primary"
                disabled={isCreatingNewVideo}
                onClick={() => void handleConfirmNewVideo()}
              >
                {isCreatingNewVideo ? 'Creating...' : 'Start New Video'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTargetId && (
        <div className="fm-modal-backdrop">
          <div
            className="fm-modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Delete Composition"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fm-text-popup-header">
              <span style={{ fontWeight: 700, fontSize: 15, color: '#f8fafc' }}>
                Delete Composition
              </span>
              <button
                type="button"
                className="fm-attach-remove"
                aria-label="Close delete dialog"
                disabled={isDeletingComp}
                onClick={() => setDeleteTargetId(null)}
              >
                ×
              </button>
            </div>

            <div style={{ fontSize: 12.5, lineHeight: 1.45, color: '#94a3b8' }}>
              Remove <strong>{deleteTargetId}</strong> from <code>src/Root.tsx</code>? You can Undo
              this right afterwards.
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12.5,
                color: '#cbd5e1',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={deleteSourceFile}
                onChange={(e) => setDeleteSourceFile(e.target.checked)}
                disabled={isDeletingComp}
              />
              Also delete unreferenced file in <code>src/compositions/</code>
            </label>

            {deleteError && <div className="fm-error-box">{deleteError}</div>}

            <div className="fm-modal-actions">
              <button
                type="button"
                className="fm-btn"
                disabled={isDeletingComp}
                onClick={() => setDeleteTargetId(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="fm-btn-danger"
                disabled={isDeletingComp}
                onClick={() => void handleConfirmDeleteComposition()}
              >
                {isDeletingComp ? 'Deleting...' : 'Delete Composition'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showExportModal && resolvedMeta && (
        <ExportModal
          composition={resolvedMeta}
          inputProps={parsedProps}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {showLibraryModal && (
        <VideoLibraryModal
          items={libraryItems}
          activeCompositionId={activeComposition?.id}
          onSelect={(id) => setSelectedId(id)}
          onDelete={(id) => openDeleteModal(id)}
          onClose={() => setShowLibraryModal(false)}
        />
      )}

      {showAccountModal && authState.user && (
        <AccountModal
          user={authState.user}
          onUserUpdated={(updated) =>
            setAuthState((prev) => ({ ...prev, user: updated }))
          }
          onClose={() => setShowAccountModal(false)}
        />
      )}

      {showUserManagementModal && authState.user?.role === 'admin' && (
        <UserManagementModal
          currentUser={authState.user}
          initialSelfSignupEnabled={authState.selfSignupEnabled}
          onSelfSignupChanged={(enabled) =>
            setAuthState((prev) => ({ ...prev, selfSignupEnabled: enabled }))
          }
          onVideosMutated={() => void refreshVideoLibrary()}
          onClose={() => setShowUserManagementModal(false)}
        />
      )}
    </div>
  );
}
