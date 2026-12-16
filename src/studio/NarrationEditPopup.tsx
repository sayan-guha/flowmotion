import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type {
  AiProviderSettings,
  DeleteNarrationResponse,
  OpenAiTtsVoice,
  PersistedNarrationItem,
  UpdateNarrationResponse,
} from '../renderer/ai/types.js';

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

const AI_SETTINGS_STORAGE_KEY = 'flowmotion_ai_settings_v1';
const TTS_KEY_STORAGE_KEY = 'flowmotion_tts_openai_key_v1';

function readStoredOpenAiCredentials(namespace?: string): { apiKey?: string; baseUrl?: string } {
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
  return {
    apiKey: apiKey.trim() || undefined,
    baseUrl: baseUrl.trim() || undefined,
  };
}

export interface NarrationEditPopupProps {
  narration: PersistedNarrationItem;
  compositionId: string;
  currentFrame: number;
  apiBase?: string;
  storageNamespace?: string;
  onClose: () => void;
  onUpdated?: (res: UpdateNarrationResponse) => void;
  onDeleted?: (res: DeleteNarrationResponse) => void;
  onReverted?: () => void;
}

/**
 * Floating WYSIWYG popup opened when a Narration element is selected in the object tray,
 * letting the user update narration text, voice, start frame, or remove the narration clip.
 */
export function NarrationEditPopup({
  narration,
  compositionId,
  currentFrame,
  apiBase = '',
  storageNamespace,
  onClose,
  onUpdated,
  onDeleted,
  onReverted,
}: NarrationEditPopupProps) {
  const [textDraft, setTextDraft] = useState(narration.text);
  const [voiceDraft, setVoiceDraft] = useState(narration.voice || 'coral');
  const [startFrameDraft, setStartFrameDraft] = useState(narration.startFrame);
  const [baseline, setBaseline] = useState({
    text: narration.text,
    voice: narration.voice || 'coral',
    startFrame: narration.startFrame,
    audioUrl: narration.audioUrl,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<
    (UpdateNarrationResponse & { reverted?: boolean }) | null
  >(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const nextVoice = narration.voice || 'coral';
    setTextDraft(narration.text);
    setVoiceDraft(nextVoice);
    setStartFrameDraft(narration.startFrame);
    setBaseline({
      text: narration.text,
      voice: nextVoice,
      startFrame: narration.startFrame,
      audioUrl: narration.audioUrl,
    });
    setError(null);
    setSavedResult(null);
    textareaRef.current?.focus();
  }, [narration.id]);

  const trimmedDraft = textDraft.trim();
  const hasChanges =
    trimmedDraft !== baseline.text.trim() ||
    voiceDraft !== baseline.voice ||
    startFrameDraft !== baseline.startFrame;

  const handleSave = async () => {
    if (isSaving || isDeleting || !trimmedDraft || !hasChanges) return;
    setError(null);
    setIsSaving(true);

    const creds = readStoredOpenAiCredentials(storageNamespace);
    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/ai/update-narration`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          compositionId,
          narrationId: narration.id,
          text: trimmedDraft,
          voice: voiceDraft,
          startFrame: Math.max(0, Math.round(startFrameDraft)),
          apiKey: creds.apiKey,
          baseUrl: creds.baseUrl,
        }),
      });

      const data = (await res.json()) as Partial<UpdateNarrationResponse> & { error?: string };
      if (!res.ok || !data.narration) {
        throw new Error(data.error || `Failed to update narration (${res.status})`);
      }

      const applied: UpdateNarrationResponse = {
        narration: data.narration,
        updatedFile: data.updatedFile ?? '',
        regeneratedAudio: Boolean(data.regeneratedAudio),
        snapshotId: data.snapshotId ?? '',
      };

      setTextDraft(applied.narration.text);
      setVoiceDraft(applied.narration.voice);
      setStartFrameDraft(applied.narration.startFrame);
      setBaseline({
        text: applied.narration.text,
        voice: applied.narration.voice,
        startFrame: applied.narration.startFrame,
        audioUrl: applied.narration.audioUrl,
      });
      setSavedResult(applied);
      onUpdated?.(applied);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isSaving || isDeleting) return;
    setError(null);
    setIsDeleting(true);

    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/ai/delete-narration`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          compositionId,
          narrationId: narration.id,
        }),
      });
      const data = (await res.json()) as Partial<DeleteNarrationResponse> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Failed to delete narration (${res.status})`);
      }
      onDeleted?.({
        narrationId: data.narrationId ?? narration.id,
        updatedFile: data.updatedFile ?? '',
        snapshotId: data.snapshotId ?? '',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndo = async () => {
    if (!savedResult?.snapshotId || isUndoing) return;
    setError(null);
    setIsUndoing(true);

    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/ai/revert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshotId: savedResult.snapshotId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Failed to undo (${res.status})`);
      }
      setSavedResult({ ...savedResult, reverted: true });
      onReverted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUndoing(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSave();
    }
  };

  return (
    <div
      className="fm-text-popup fm-narration-popup"
      role="dialog"
      aria-label="Edit Narration"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={handleKeyDown}
    >
      <div className="fm-text-popup-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span className="fm-cat-badge cat-narration">VO</span>
          <span className="fm-tray-card-label" style={{ fontWeight: 600, color: '#f8fafc' }}>
            Edit Narration
          </span>
        </div>
        <button
          type="button"
          className="fm-attach-remove"
          onClick={onClose}
          aria-label="Close narration editor"
          title="Close (Esc)"
        >
          ×
        </button>
      </div>

      <div className="fm-settings-row">
        <label className="fm-kv-label" htmlFor="fm-edit-narration-text">
          Narration Text
        </label>
        <textarea
          ref={textareaRef}
          id="fm-edit-narration-text"
          className="fm-text-popup-textarea"
          aria-label="Narration text"
          rows={3}
          value={textDraft}
          onChange={(e) => setTextDraft(e.target.value)}
          disabled={isSaving || isDeleting}
        />
      </div>

      <div className="fm-narration-popup-row">
        <div className="fm-settings-row" style={{ flex: 1 }}>
          <label className="fm-kv-label" htmlFor="fm-edit-narration-voice">
            Voice
          </label>
          <select
            id="fm-edit-narration-voice"
            className="fm-select"
            aria-label="Narration voice"
            value={voiceDraft}
            onChange={(e) => setVoiceDraft(e.target.value)}
            disabled={isSaving || isDeleting}
          >
            {TTS_VOICES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div className="fm-settings-row" style={{ width: 145 }}>
          <label className="fm-kv-label" htmlFor="fm-edit-narration-frame">
            Start Frame
          </label>
          <div style={{ display: 'flex', gap: 4 }}>
            <input
              id="fm-edit-narration-frame"
              type="number"
              min={0}
              step={1}
              className="fm-search-input"
              aria-label="Narration start frame"
              value={startFrameDraft}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) {
                  setStartFrameDraft(Math.max(0, Math.round(v)));
                }
              }}
              disabled={isSaving || isDeleting}
            />
            <button
              type="button"
              className="fm-btn"
              style={{ padding: '4px 6px', fontSize: 10.5 }}
              title={`Snap to current frame (${currentFrame})`}
              disabled={isSaving || isDeleting}
              onClick={() => setStartFrameDraft(currentFrame)}
            >
              f{currentFrame}
            </button>
          </div>
        </div>
      </div>

      {baseline.audioUrl && (
        <audio controls src={baseline.audioUrl} style={{ width: '100%', height: 28 }} />
      )}

      {error && <div className="fm-error-box">{error}</div>}

      {savedResult && !savedResult.reverted && (
        <div className="fm-text-popup-status">
          <span className="fm-file-pill created">
            {savedResult.regeneratedAudio
              ? `Saved & voiced (${savedResult.narration.voice} @ f${savedResult.narration.startFrame})`
              : `Moved to f${savedResult.narration.startFrame}`}
          </span>
          {savedResult.snapshotId && (
            <button
              type="button"
              className="fm-btn"
              disabled={isUndoing}
              onClick={() => void handleUndo()}
              style={{ padding: '2px 7px', fontSize: 11 }}
            >
              {isUndoing ? 'Undoing...' : 'Undo'}
            </button>
          )}
        </div>
      )}

      {savedResult?.reverted && (
        <div className="fm-text-popup-status">
          <span className="fm-comp-sub">Narration change reverted.</span>
        </div>
      )}

      <div className="fm-text-popup-footer">
        <button
          type="button"
          className="fm-btn-danger"
          style={{ padding: '4px 9px', fontSize: 11.5 }}
          disabled={isSaving || isDeleting}
          onClick={() => void handleDelete()}
        >
          {isDeleting ? 'Deleting...' : 'Delete'}
        </button>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="fm-btn" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="fm-btn-primary"
            disabled={isSaving || isDeleting || !trimmedDraft || !hasChanges}
            onClick={() => void handleSave()}
          >
            {isSaving ? 'Saving...' : 'Save Narration'}
          </button>
        </div>
      </div>
    </div>
  );
}
