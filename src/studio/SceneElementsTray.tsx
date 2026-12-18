import { useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type {
  AiProviderSettings,
  AiTtsResponse,
  OpenAiTtsModel,
  OpenAiTtsVoice,
  PersistedNarrationItem,
} from '../renderer/ai/types.js';
import type { ScannedSceneElement, SceneElementCategory } from './scene-scanner.js';

const CATEGORY_META: Record<SceneElementCategory, { short: string; label: string }> = {
  background: { short: 'BG', label: 'Background' },
  text: { short: 'TEXT', label: 'Text' },
  'speech-bubble': { short: 'SPEECH', label: 'Speech' },
  character: { short: 'CHAR', label: 'Character' },
  image: { short: 'IMG', label: 'Image' },
  object: { short: 'OBJ', label: 'Object' },
};

const TTS_VOICES: readonly OpenAiTtsVoice[] = [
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

const TTS_MODELS: readonly OpenAiTtsModel[] = ['gpt-4o-mini-tts', 'tts-1', 'tts-1-hd'];

const AI_SETTINGS_STORAGE_KEY = 'flowmotion_ai_settings_v1';
const TTS_KEY_STORAGE_KEY = 'flowmotion_tts_openai_key_v1';

function readStoredOpenAiCredentials(namespace?: string): { apiKey: string; baseUrl: string } {
  let apiKey = '';
  let baseUrl = '';
  const settingsKey = namespace ? `${AI_SETTINGS_STORAGE_KEY}:${namespace}` : AI_SETTINGS_STORAGE_KEY;
  const ttsStorageKey = namespace ? `${TTS_KEY_STORAGE_KEY}:${namespace}` : TTS_KEY_STORAGE_KEY;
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
  return { apiKey, baseUrl };
}

export interface SceneElementsTrayProps {
  elements: ScannedSceneElement[];
  narrations?: PersistedNarrationItem[];
  selectedElementId: string | null;
  selectedNarrationId?: string | null;
  hoveredElementId: string | null;
  currentFrame: number;
  isPlaying: boolean;
  wysiwygEnabled: boolean;
  activeCompositionId?: string;
  apiBase?: string;
  storageNamespace?: string;
  canManageAiSettings?: boolean;
  onToggleWysiwyg: () => void;
  onSelectElement: (element: ScannedSceneElement | null) => void;
  onSelectNarration?: (narration: PersistedNarrationItem | null) => void;
  onNarrationsChanged?: () => void;
  onOpenTextEditor?: () => void;
  onHoverElement: (elementId: string | null) => void;
  onPromptSelectedElement: (element: ScannedSceneElement, prompt: string) => void;
}

/**
 * Docked below the Studio Player: displays all visible elements in the paused scene
 * (text, speech bubbles, characters, images, backgrounds, objects) plus narration clips,
 * lets the user select one to prompt targeted edits or edit text/narration directly.
 */
export function SceneElementsTray({
  elements,
  narrations = [],
  selectedElementId,
  selectedNarrationId = null,
  hoveredElementId,
  currentFrame,
  isPlaying,
  wysiwygEnabled,
  activeCompositionId,
  apiBase = '',
  storageNamespace,
  canManageAiSettings = true,
  onToggleWysiwyg,
  onSelectElement,
  onSelectNarration,
  onNarrationsChanged,
  onOpenTextEditor,
  onHoverElement,
  onPromptSelectedElement,
}: SceneElementsTrayProps) {
  const [filter, setFilter] = useState<'all' | SceneElementCategory | 'narration'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState('');

  const [narrationOpen, setNarrationOpen] = useState(false);
  const [showTtsAdvanced, setShowTtsAdvanced] = useState(false);
  const [narrationText, setNarrationText] = useState('');
  const [narrationVoice, setNarrationVoice] = useState<OpenAiTtsVoice>('coral');
  const [narrationModel, setNarrationModel] = useState<OpenAiTtsModel>('gpt-4o-mini-tts');
  const [narrationSpeed, setNarrationSpeed] = useState(1);
  const [narrationStartFrame, setNarrationStartFrame] = useState(currentFrame);
  const [narrationInstructions, setNarrationInstructions] = useState('');
  const [narrationApiKey, setNarrationApiKey] = useState<string>(
    () => readStoredOpenAiCredentials().apiKey,
  );
  const [isGeneratingTts, setIsGeneratingTts] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [ttsResult, setTtsResult] = useState<(AiTtsResponse & { reverted?: boolean }) | null>(null);
  const [isRevertingTts, setIsRevertingTts] = useState(false);

  const selectedElement = useMemo(
    () => elements.find((el) => el.id === selectedElementId) ?? null,
    [elements, selectedElementId],
  );

  const isTextLikeSelected =
    selectedElement?.category === 'text' || selectedElement?.category === 'speech-bubble';

  // Keep narration script/frame synced when opening or switching selected text element
  useEffect(() => {
    if (!narrationOpen) return;
    setNarrationStartFrame(currentFrame);
    if (selectedElement && (selectedElement.category === 'text' || selectedElement.category === 'speech-bubble')) {
      setNarrationText(selectedElement.textPreview ?? selectedElement.label);
    }
  }, [selectedElement?.id, narrationOpen]);

  const openNarrationForSelection = () => {
    setCollapsed(false);
    setTtsError(null);
    setNarrationStartFrame(currentFrame);
    if (selectedElement && (selectedElement.category === 'text' || selectedElement.category === 'speech-bubble')) {
      setNarrationText(selectedElement.textPreview ?? selectedElement.label);
    }
    setNarrationOpen((prev) => !prev);
  };

  const handleGenerateNarration = async () => {
    const trimmed = narrationText.trim();
    if (!trimmed || isGeneratingTts) return;

    setTtsError(null);
    setIsGeneratingTts(true);

    const stored = readStoredOpenAiCredentials(storageNamespace);
    const resolvedKey = narrationApiKey.trim() || stored.apiKey || undefined;
    if (narrationApiKey.trim()) {
      const ttsStorageKey = storageNamespace
        ? `${TTS_KEY_STORAGE_KEY}:${storageNamespace}`
        : TTS_KEY_STORAGE_KEY;
      try {
        window.localStorage.setItem(ttsStorageKey, narrationApiKey.trim());
      } catch {
        // Ignore storage errors
      }
    }

    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/ai/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          voice: narrationVoice,
          model: narrationModel,
          speed: narrationSpeed,
          instructions: narrationInstructions.trim() || undefined,
          compositionId: activeCompositionId,
          startFrame: narrationStartFrame,
          targetLabel: selectedElement?.label,
          attachToComposition: Boolean(activeCompositionId),
          apiKey: resolvedKey,
          baseUrl: stored.baseUrl || undefined,
        }),
      });

      const data = (await res.json()) as Partial<AiTtsResponse> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `TTS request failed (${res.status})`);
      }

      setTtsResult({
        publicPath: data.publicPath ?? '',
        audioUrl: data.audioUrl ?? '',
        voice: data.voice ?? narrationVoice,
        model: data.model ?? narrationModel,
        startFrame: data.startFrame ?? narrationStartFrame,
        durationSeconds: data.durationSeconds,
        attachedFile: data.attachedFile,
        snapshotId: data.snapshotId,
        narration: data.narration,
      });
      onNarrationsChanged?.();
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGeneratingTts(false);
    }
  };

  const handleRevertNarration = async () => {
    if (!ttsResult?.snapshotId || isRevertingTts) return;
    setTtsError(null);
    setIsRevertingTts(true);
    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/ai/revert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshotId: ttsResult.snapshotId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Revert failed (${res.status})`);
      }
      setTtsResult((prev) => (prev ? { ...prev, reverted: true } : prev));
      onNarrationsChanged?.();
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRevertingTts(false);
    }
  };

  const categoryCounts = useMemo(() => {
    const counts = new Map<SceneElementCategory, number>();
    for (const el of elements) {
      counts.set(el.category, (counts.get(el.category) ?? 0) + 1);
    }
    return counts;
  }, [elements]);

  const sortedNarrations = useMemo(
    () => [...narrations].sort((a, b) => a.startFrame - b.startFrame),
    [narrations],
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredElements = useMemo(() => {
    if (filter === 'narration') return [];
    const byCat = filter === 'all' ? elements : elements.filter((el) => el.category === filter);
    if (!normalizedSearch) return byCat;
    return byCat.filter((el) => {
      const catLabel = CATEGORY_META[el.category].label.toLowerCase();
      return (
        el.label.toLowerCase().includes(normalizedSearch) ||
        (el.textPreview?.toLowerCase().includes(normalizedSearch) ?? false) ||
        el.category.toLowerCase().includes(normalizedSearch) ||
        catLabel.includes(normalizedSearch) ||
        el.id.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [elements, filter, normalizedSearch]);

  const filteredNarrations = useMemo(() => {
    const byCat = filter === 'all' || filter === 'narration' ? sortedNarrations : [];
    if (!normalizedSearch) return byCat;
    return byCat.filter((nar) => {
      return (
        nar.text.toLowerCase().includes(normalizedSearch) ||
        (nar.label?.toLowerCase().includes(normalizedSearch) ?? false) ||
        nar.voice.toLowerCase().includes(normalizedSearch) ||
        `f${nar.startFrame}`.includes(normalizedSearch)
      );
    });
  }, [sortedNarrations, filter, normalizedSearch]);

  const totalItemCount = elements.length + narrations.length;

  const handleSubmitQuickPrompt = () => {
    if (!selectedElement || !quickPrompt.trim()) return;
    onPromptSelectedElement(selectedElement, quickPrompt.trim());
    setQuickPrompt('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmitQuickPrompt();
    }
  };

  return (
    <section
      className={`fm-tray-root ${narrationOpen && !collapsed ? 'expanded' : ''}`}
      aria-label="Scene Elements WYSIWYG Tray"
    >
      <div className="fm-tray-header">
        <div className="fm-tray-title-group">
          <span className="fm-tray-title">Scene Elements</span>
          <span className="fm-comp-sub">f{currentFrame}</span>
          {!collapsed && (
            <div className="fm-tray-filters" role="tablist" aria-label="Element category filter">
              <button
                type="button"
                className={`fm-filter-pill ${filter === 'all' ? 'active' : ''}`}
                onClick={() => setFilter('all')}
              >
                All ({totalItemCount})
              </button>
              {narrations.length > 0 && (
                <button
                  type="button"
                  className={`fm-filter-pill ${filter === 'narration' ? 'active' : ''}`}
                  onClick={() => setFilter('narration')}
                >
                  Narration ({narrations.length})
                </button>
              )}
              {(Object.keys(CATEGORY_META) as SceneElementCategory[]).map((cat) => {
                const count = categoryCounts.get(cat) ?? 0;
                if (count === 0) return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`fm-filter-pill ${filter === cat ? 'active' : ''}`}
                    onClick={() => setFilter(cat)}
                  >
                    {CATEGORY_META[cat].label} ({count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {!collapsed && (
            <div className="fm-tray-search-wrap">
              <input
                type="search"
                className="fm-tray-search-input"
                aria-label="Search scene elements"
                placeholder="Search elements..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="fm-tray-search-clear"
                  aria-label="Clear scene elements search"
                  onClick={() => setSearchQuery('')}
                  title="Clear search"
                >
                  ×
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            className={`fm-btn ${narrationOpen ? 'active' : ''}`}
            onClick={openNarrationForSelection}
            title="Generate OpenAI TTS voiceover narration at this frame"
          >
            + Narration
          </button>
          <button
            type="button"
            className={`fm-btn ${wysiwygEnabled ? 'active' : ''}`}
            onClick={onToggleWysiwyg}
            title="Toggle clickable WYSIWYG bounding boxes on the paused video stage"
          >
            Pick
          </button>
          <button
            type="button"
            className="fm-btn"
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? 'Expand' : 'Collapse'}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          <div
            className="fm-tray-list"
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
          >
            {isPlaying ? (
              <div className="fm-comp-sub" style={{ padding: '2px 0' }}>
                Playing — pause to pick elements at the current frame.
              </div>
            ) : filteredElements.length === 0 && filteredNarrations.length === 0 ? (
              <div className="fm-comp-sub" style={{ padding: '2px 0' }}>
                {normalizedSearch
                  ? `No scene elements matching "${searchQuery.trim()}".`
                  : `No visible scene elements at frame ${currentFrame}.`}
              </div>
            ) : (
              <>
                {filteredElements.map((el) => {
                  const isSelected = el.id === selectedElementId;
                  const isHovered = el.id === hoveredElementId;
                  const meta = CATEGORY_META[el.category];
                  return (
                    <button
                      key={el.id}
                      type="button"
                      className={`fm-tray-card ${isSelected ? 'selected' : ''} ${isHovered ? 'hovered' : ''}`}
                      onMouseEnter={() => onHoverElement(el.id)}
                      onMouseLeave={() => onHoverElement(null)}
                      onClick={() => onSelectElement(isSelected ? null : el)}
                      title={`${meta.label}: ${el.label} (${el.rect.width}×${el.rect.height})`}
                    >
                      <span className={`fm-cat-badge cat-${el.category}`}>{meta.short}</span>
                      {el.colorSwatch && (
                        <span
                          className="fm-color-dot"
                          style={{ backgroundColor: el.colorSwatch }}
                        />
                      )}
                      <span className="fm-tray-card-label">{el.label}</span>
                    </button>
                  );
                })}
                {filteredNarrations.map((nar) => {
                  const isSelected = nar.id === selectedNarrationId;
                  return (
                    <button
                      key={nar.id}
                      type="button"
                      className={`fm-tray-card ${isSelected ? 'selected' : ''}`}
                      onClick={() => onSelectNarration?.(isSelected ? null : nar)}
                      title={`Narration (${nar.voice} @ frame ${nar.startFrame}): ${nar.text}`}
                    >
                      <span className="fm-cat-badge cat-narration">VO</span>
                      <span className="fm-tray-card-label">{nar.text}</span>
                      <span className="fm-tray-card-size">
                        {nar.voice} · f{nar.startFrame}
                        {nar.durationSeconds ? ` · ${nar.durationSeconds}s` : ''}
                      </span>
                    </button>
                  );
                })}
              </>
            )}
          </div>

          {selectedElement && !isPlaying && (
            <div className="fm-tray-prompt-bar">
              <div className="fm-target-pill">
                <span>
                  Target: <strong>[{CATEGORY_META[selectedElement.category].short}]</strong>{' '}
                  {selectedElement.label}
                </span>
                <button
                  type="button"
                  className="fm-attach-remove"
                  onClick={() => onSelectElement(null)}
                  title="Deselect element"
                  aria-label="Deselect target element"
                >
                  ×
                </button>
              </div>
              <input
                type="text"
                className="fm-search-input"
                style={{ flex: 1 }}
                placeholder={`Prompt to change only "${selectedElement.label}"...`}
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              {isTextLikeSelected && (
                <>
                  {onOpenTextEditor && (
                    <button
                      type="button"
                      className="fm-btn"
                      onClick={onOpenTextEditor}
                      title="Edit this text content directly without AI"
                    >
                      Edit Text
                    </button>
                  )}
                  <button
                    type="button"
                    className={`fm-btn ${narrationOpen ? 'active' : ''}`}
                    onClick={openNarrationForSelection}
                    title="Generate OpenAI voiceover narration for this text"
                  >
                    Add Narration
                  </button>
                </>
              )}
              <button
                type="button"
                className="fm-btn-primary"
                disabled={!quickPrompt.trim()}
                onClick={handleSubmitQuickPrompt}
              >
                Edit Selected
              </button>
            </div>
          )}

          {narrationOpen && (
            <div className="fm-narration-panel" aria-label="OpenAI Voiceover Narration">
              <div className="fm-narration-grid">
                <div className="fm-narration-field" style={{ flex: 2, minWidth: 220 }}>
                  <label className="fm-kv-label" htmlFor="fm-tts-script">
                    Narration Script (OpenAI TTS)
                  </label>
                  <textarea
                    id="fm-tts-script"
                    rows={1}
                    className="fm-search-input"
                    style={{ resize: 'none', overflow: 'hidden' }}
                    placeholder="Enter text to speak as voiceover..."
                    value={narrationText}
                    onChange={(e) => setNarrationText(e.target.value)}
                  />
                </div>

                <div className="fm-narration-field">
                  <label className="fm-kv-label" htmlFor="fm-tts-voice">
                    Voice
                  </label>
                  <select
                    id="fm-tts-voice"
                    className="fm-select"
                    value={narrationVoice}
                    onChange={(e) => setNarrationVoice(e.target.value as OpenAiTtsVoice)}
                  >
                    {TTS_VOICES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fm-narration-field" style={{ width: 78 }}>
                  <label className="fm-kv-label" htmlFor="fm-tts-frame">
                    Start Frame
                  </label>
                  <input
                    id="fm-tts-frame"
                    type="number"
                    min={0}
                    step={1}
                    className="fm-search-input"
                    value={narrationStartFrame}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) {
                        setNarrationStartFrame(Math.max(0, Math.round(v)));
                      }
                    }}
                  />
                </div>

                <button
                  type="button"
                  className={`fm-btn ${showTtsAdvanced ? 'active' : ''}`}
                  onClick={() => setShowTtsAdvanced((v) => !v)}
                  title="Configure TTS model, speed, tone instructions, or OpenAI key"
                >
                  Options
                </button>

                <button
                  type="button"
                  className="fm-btn-primary"
                  disabled={isGeneratingTts || !narrationText.trim()}
                  onClick={() => void handleGenerateNarration()}
                >
                  {isGeneratingTts ? 'Generating Voice...' : 'Generate & Add Voiceover'}
                </button>
              </div>

              {showTtsAdvanced && (
                <div className="fm-narration-row">
                  <div className="fm-narration-field">
                    <label className="fm-kv-label" htmlFor="fm-tts-model">
                      TTS Model
                    </label>
                    <select
                      id="fm-tts-model"
                      className="fm-select"
                      value={narrationModel}
                      onChange={(e) => setNarrationModel(e.target.value as OpenAiTtsModel)}
                    >
                      {TTS_MODELS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="fm-narration-field" style={{ width: 70 }}>
                    <label className="fm-kv-label" htmlFor="fm-tts-speed">
                      Speed
                    </label>
                    <input
                      id="fm-tts-speed"
                      type="number"
                      min={0.5}
                      max={2}
                      step={0.1}
                      className="fm-search-input"
                      value={narrationSpeed}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) {
                          setNarrationSpeed(Math.min(2, Math.max(0.5, v)));
                        }
                      }}
                    />
                  </div>

                  {narrationModel === 'gpt-4o-mini-tts' && (
                    <div className="fm-narration-field" style={{ flex: 1, minWidth: 160 }}>
                      <label className="fm-kv-label" htmlFor="fm-tts-style">
                        Voice Direction
                      </label>
                      <input
                        id="fm-tts-style"
                        type="text"
                        className="fm-search-input"
                        placeholder="e.g. Warm, calm narrator..."
                        value={narrationInstructions}
                        onChange={(e) => setNarrationInstructions(e.target.value)}
                      />
                    </div>
                  )}

                  {canManageAiSettings ? (
                    <div className="fm-narration-field" style={{ width: 170 }}>
                      <label className="fm-kv-label" htmlFor="fm-tts-apikey">
                        OpenAI Key
                      </label>
                      <input
                        id="fm-tts-apikey"
                        type="password"
                        className="fm-search-input"
                        placeholder="Uses env or AI settings"
                        value={narrationApiKey}
                        onChange={(e) => setNarrationApiKey(e.target.value)}
                      />
                    </div>
                  ) : (
                    <span className="fm-comp-sub" style={{ alignSelf: 'center' }}>
                      Using administrator OpenAI API key
                    </span>
                  )}
                </div>
              )}

              {ttsError && <div className="fm-error-box">{ttsError}</div>}

              {ttsResult && (
                <div className="fm-narration-result">
                  <span className="fm-file-pill created">
                    {ttsResult.attachedFile
                      ? `Added staticFile('${ttsResult.publicPath}') @ f${ttsResult.startFrame}`
                      : `Saved ${ttsResult.publicPath}`}
                    {ttsResult.durationSeconds ? ` (${ttsResult.durationSeconds}s)` : ''}
                  </span>
                  {ttsResult.audioUrl && (
                    <audio
                      controls
                      src={ttsResult.audioUrl}
                      style={{ height: 28, maxWidth: 240 }}
                    />
                  )}
                  {ttsResult.snapshotId && (
                    <button
                      type="button"
                      className="fm-btn"
                      disabled={ttsResult.reverted || isRevertingTts}
                      onClick={() => void handleRevertNarration()}
                    >
                      {ttsResult.reverted
                        ? 'Narration Undone'
                        : isRevertingTts
                          ? 'Undoing...'
                          : 'Undo Narration'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
