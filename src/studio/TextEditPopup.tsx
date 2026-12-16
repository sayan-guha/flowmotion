import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { DirectTextEditResponse } from '../renderer/ai/types.js';
import type { ScannedSceneElement } from './scene-scanner.js';

export interface TextEditPopupProps {
  element: ScannedSceneElement;
  compositionId: string;
  apiBase?: string;
  onClose: () => void;
  onApplied?: (res: DirectTextEditResponse) => void;
  onReverted?: (res: DirectTextEditResponse) => void;
}

/**
 * Floating WYSIWYG popup opened automatically when a Text or Speech Bubble
 * element is selected in Studio, letting the user edit its text directly without AI.
 */
export function TextEditPopup({
  element,
  compositionId,
  apiBase = '',
  onClose,
  onApplied,
  onReverted,
}: TextEditPopupProps) {
  const initialText = element.textPreview ?? element.label;
  const [draft, setDraft] = useState(initialText);
  const [baselineText, setBaselineText] = useState(initialText);
  const [isSaving, setIsSaving] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<(DirectTextEditResponse & { reverted?: boolean }) | null>(
    null,
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const nextInitial = element.textPreview ?? element.label;
    setDraft(nextInitial);
    setBaselineText(nextInitial);
    setError(null);
    setSavedResult(null);
    textareaRef.current?.focus();
    textareaRef.current?.select();
  }, [element.id]);

  const handleSave = async () => {
    if (isSaving || draft === baselineText) return;
    setError(null);
    setIsSaving(true);

    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/ai/edit-text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          compositionId,
          oldText: baselineText,
          newText: draft,
          tagName: element.tagName,
          elementLabel: element.label,
        }),
      });

      const data = (await res.json()) as Partial<DirectTextEditResponse> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Failed to save text (${res.status})`);
      }

      const applied: DirectTextEditResponse = {
        updatedFile: data.updatedFile ?? '',
        oldText: data.oldText ?? baselineText,
        newText: data.newText ?? draft,
        updatedPropKey: data.updatedPropKey,
        snapshotId: data.snapshotId ?? '',
      };

      setBaselineText(applied.newText);
      setSavedResult(applied);
      onApplied?.(applied);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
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

      setDraft(savedResult.oldText);
      setBaselineText(savedResult.oldText);
      setSavedResult({ ...savedResult, reverted: true });
      onReverted?.(savedResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUndoing(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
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
      className="fm-text-popup"
      role="dialog"
      aria-label="Edit Text Content"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="fm-text-popup-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span className={`fm-cat-badge cat-${element.category}`}>
            {element.category === 'speech-bubble' ? 'SPEECH' : 'TEXT'}
          </span>
          <span className="fm-tray-card-label" style={{ fontWeight: 600, color: '#f8fafc' }}>
            Edit Text
          </span>
        </div>
        <button
          type="button"
          className="fm-attach-remove"
          onClick={onClose}
          aria-label="Close text editor"
          title="Close (Esc)"
        >
          ×
        </button>
      </div>

      <textarea
        ref={textareaRef}
        className="fm-text-popup-textarea"
        aria-label="Text content"
        rows={3}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={isSaving}
      />

      {error && <div className="fm-error-box">{error}</div>}

      {savedResult && !savedResult.reverted && (
        <div className="fm-text-popup-status">
          <span className="fm-file-pill created">Saved to {savedResult.updatedFile}</span>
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
          <span className="fm-comp-sub">Reverted to &ldquo;{savedResult.oldText}&rdquo;</span>
        </div>
      )}

      <div className="fm-text-popup-footer">
        <span className="fm-comp-sub">Direct TSX edit · Ctrl+Enter</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="fm-btn" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="fm-btn-primary"
            disabled={isSaving || draft === baselineText}
            onClick={() => void handleSave()}
          >
            {isSaving ? 'Saving...' : 'Save Text'}
          </button>
        </div>
      </div>
    </div>
  );
}
