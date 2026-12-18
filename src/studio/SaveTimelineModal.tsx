import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { computeTimelineSchedule } from '../core/index.js';
import type { TimelineClip, TimelineConfig } from '../core/index.js';
import type { SaveTimelineResponse } from '../renderer/ai/types.js';

export interface SaveTimelineModalProps {
  mode: 'new' | 'overwrite';
  defaultTargetId: string;
  initialWidth: number;
  initialHeight: number;
  initialFps: number;
  clips: TimelineClip[];
  onSaved: (res: SaveTimelineResponse) => void;
  onClose: () => void;
}

type MasterResolutionPreset = 'match' | '16:9' | '9:16' | '1:1';

const RESOLUTION_PRESETS: Record<
  Exclude<MasterResolutionPreset, 'match'>,
  { label: string; width: number; height: number }
> = {
  '16:9': { label: '16:9 Landscape (1280×720)', width: 1280, height: 720 },
  '9:16': { label: '9:16 Vertical (1080×1920)', width: 1080, height: 1920 },
  '1:1': { label: '1:1 Square (1080×1080)', width: 1080, height: 1080 },
};

/**
 * Persistent modal dialog for saving a stitched / frame-edited timeline to a TSX composition
 * via `/__flowmotion/api/ai/save-timeline`.
 */
export function SaveTimelineModal({
  mode,
  defaultTargetId,
  initialWidth,
  initialHeight,
  initialFps,
  clips,
  onSaved,
  onClose,
}: SaveTimelineModalProps) {
  const [targetName, setTargetName] = useState(
    mode === 'overwrite' ? defaultTargetId : `${defaultTargetId}Edit`,
  );
  const [resPreset, setResPreset] = useState<MasterResolutionPreset>('match');
  const [fps, setFps] = useState<number>(initialFps);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const masterWidth =
    resPreset === 'match' ? initialWidth : RESOLUTION_PRESETS[resPreset].width;
  const masterHeight =
    resPreset === 'match' ? initialHeight : RESOLUTION_PRESETS[resPreset].height;

  const schedule = computeTimelineSchedule(clips, fps);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saving, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || clips.length === 0) return;
    setSaving(true);
    setError(null);

    const config: TimelineConfig = {
      version: 1,
      masterWidth,
      masterHeight,
      masterFps: fps,
      clips,
    };

    try {
      const res = await fetch('/__flowmotion/api/ai/save-timeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetCompositionId: targetName.trim() || defaultTargetId,
          overwrite: mode === 'overwrite',
          config,
        }),
      });
      const data = (await res.json()) as Partial<SaveTimelineResponse> & { error?: string };
      if (!res.ok || !data.compositionId) {
        throw new Error(data.error || `Failed to save timeline (${res.status})`);
      }
      onSaved(data as SaveTimelineResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fm-modal-backdrop">
      <div
        className="fm-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Save Timeline Composition"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fm-text-popup-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--fm-text)' }}>
              {mode === 'overwrite' ? 'Save Timeline Changes' : 'Save Stitched Timeline'}
            </span>
            <span className="fm-meta-pill">
              {clips.length} {clips.length === 1 ? 'clip' : 'clips'} · {schedule.totalDurationInFrames}f (
              {(schedule.totalDurationInFrames / Math.max(1, fps)).toFixed(2)}s)
            </span>
          </div>
          <button
            type="button"
            className="fm-attach-remove"
            aria-label="Close save timeline dialog"
            disabled={saving}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-save-tl-name">
              Composition Name
            </label>
            <input
              id="fm-save-tl-name"
              type="text"
              className="fm-search-input"
              value={targetName}
              onChange={(e) => setTargetName(e.target.value)}
              disabled={saving || mode === 'overwrite'}
              required
            />
          </div>

          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-save-tl-res">
              Master Resolution
            </label>
            <select
              id="fm-save-tl-res"
              className="fm-select"
              value={resPreset}
              onChange={(e) => setResPreset(e.target.value as MasterResolutionPreset)}
              disabled={saving}
            >
              <option value="match">
                Current Canvas ({initialWidth}×{initialHeight})
              </option>
              <option value="16:9">{RESOLUTION_PRESETS['16:9'].label}</option>
              <option value="9:16">{RESOLUTION_PRESETS['9:16'].label}</option>
              <option value="1:1">{RESOLUTION_PRESETS['1:1'].label}</option>
            </select>
          </div>

          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-save-tl-fps">
              Master Frame Rate
            </label>
            <select
              id="fm-save-tl-fps"
              className="fm-select"
              value={String(fps)}
              onChange={(e) => setFps(Number(e.target.value))}
              disabled={saving}
            >
              <option value="24">24 fps</option>
              <option value="30">30 fps</option>
              <option value="60">60 fps</option>
            </select>
          </div>

          {error && <div className="fm-error-box">{error}</div>}

          <div className="fm-modal-actions">
            <button type="button" className="fm-btn" disabled={saving} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="fm-btn-primary" disabled={saving}>
              {saving ? 'Saving...' : mode === 'overwrite' ? 'Save Changes' : 'Save Timeline'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
