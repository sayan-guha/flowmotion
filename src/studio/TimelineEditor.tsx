import { useEffect, useMemo, useRef, useState } from 'react';
import {
  appendCompositionClip,
  computeTimelineSchedule,
  cutRangeFromTimeline,
  duplicateClip,
  insertFreezeFrameAtPlayhead,
  removeClip,
  reorderClip,
  setClipAudio,
  setClipFitMode,
  setClipSpeed,
  setClipTransition,
  splitClipAtMasterFrame,
  trimClip,
} from '../core/index.js';
import type {
  ClipFitMode,
  ClipTransitionType,
  CompositionDefinition,
  TimelineClip,
} from '../core/index.js';

export interface TimelineEditorProps {
  activeComposition: CompositionDefinition | null;
  availableCompositions: CompositionDefinition[];
  clips: TimelineClip[];
  masterWidth: number;
  masterHeight: number;
  masterFps: number;
  currentFrame: number;
  markIn: number | null;
  markOut: number | null;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isExistingTimeline: boolean;
  onChangeClips: (nextClips: TimelineClip[]) => void;
  onUndo: () => void;
  onRedo: () => void;
  onResetDraft: () => void;
  onSeek: (frame: number) => void;
  onSetMarkIn: (frame: number) => void;
  onSetMarkOut: (frame: number) => void;
  onClearMarkers: () => void;
  onOpenSaveModal: (mode: 'new' | 'overwrite') => void;
}

const TRANSITION_LABELS: Record<ClipTransitionType, string> = {
  cut: 'Cut',
  fade: 'Fade',
  dissolve: 'Dissolve',
  'slide-left': 'Slide Left',
  'slide-right': 'Slide Right',
  'slide-up': 'Slide Up',
  wipe: 'Wipe',
  scale: 'Scale',
};

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];

/**
 * Unified NLE Timeline docked below the Player supporting both multi-composition
 * stitching (with aspect/FPS adaptation & transitions) and frame-level editing
 * (trimming, splitting, range ripple-cuts, freeze-frames, and speed control).
 */
export function TimelineEditor({
  activeComposition,
  availableCompositions,
  clips,
  masterWidth,
  masterHeight,
  masterFps,
  currentFrame,
  markIn,
  markOut,
  isDirty,
  canUndo,
  canRedo,
  isExistingTimeline,
  onChangeClips,
  onUndo,
  onRedo,
  onResetDraft,
  onSeek,
  onSetMarkIn,
  onSetMarkOut,
  onClearMarkers,
  onOpenSaveModal,
}: TimelineEditorProps) {
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    () => clips[0]?.id ?? null,
  );
  const [freezeHoldFrames, setFreezeHoldFrames] = useState<number>(30);
  const [showAddPicker, setShowAddPicker] = useState(false);

  const pickerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (clips.length === 0) {
      setSelectedClipId(null);
      return;
    }
    if (!selectedClipId || !clips.some((c) => c.id === selectedClipId)) {
      setSelectedClipId(clips[0]!.id);
    }
  }, [clips, selectedClipId]);

  useEffect(() => {
    if (!showAddPicker) return;
    const onDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowAddPicker(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [showAddPicker]);

  const schedule = useMemo(
    () => computeTimelineSchedule(clips, masterFps),
    [clips, masterFps],
  );

  const selectedItem =
    schedule.items.find((it) => it.clip.id === selectedClipId) ?? schedule.items[0] ?? null;

  const hasValidRange =
    markIn !== null && markOut !== null && Math.abs(markOut - markIn) >= 1;

  const handleSplit = () => {
    const res = splitClipAtMasterFrame(clips, currentFrame, masterFps);
    if (res.splitClipId) {
      onChangeClips(res.clips);
      setSelectedClipId(res.splitClipId);
    }
  };

  const handleCutRange = () => {
    if (!hasValidRange || markIn === null || markOut === null) return;
    const a = Math.min(markIn, markOut);
    const b = Math.max(markIn, markOut);
    const next = cutRangeFromTimeline(clips, a, b, masterFps);
    onChangeClips(next);
    onClearMarkers();
    onSeek(Math.max(0, Math.min(a, computeTimelineSchedule(next, masterFps).totalDurationInFrames - 1)));
  };

  const handleFreeze = () => {
    const res = insertFreezeFrameAtPlayhead(clips, currentFrame, freezeHoldFrames, masterFps);
    if (res.freezeClipId) {
      onChangeClips(res.clips);
      setSelectedClipId(res.freezeClipId);
    }
  };

  const handleAppendComposition = (comp: CompositionDefinition) => {
    const res = appendCompositionClip(clips, {
      compositionId: comp.id,
      width: comp.width,
      height: comp.height,
      fps: comp.fps,
      durationInFrames: comp.durationInFrames,
      defaultProps: comp.defaultProps,
      fitMode: 'contain',
      transitionIn: clips.length > 0 ? { type: 'fade', durationInFrames: 12 } : undefined,
    });
    onChangeClips(res.clips);
    setSelectedClipId(res.addedClipId);
    setShowAddPicker(false);
  };

  const totalFrames = Math.max(1, schedule.totalDurationInFrames);
  const playheadPct = Math.min(100, Math.max(0, (currentFrame / Math.max(1, totalFrames - 1)) * 100));
  const rangeStartPct =
    hasValidRange && markIn !== null && markOut !== null
      ? (Math.min(markIn, markOut) / Math.max(1, totalFrames - 1)) * 100
      : null;
  const rangeEndPct =
    hasValidRange && markIn !== null && markOut !== null
      ? (Math.max(markIn, markOut) / Math.max(1, totalFrames - 1)) * 100
      : null;

  return (
    <section className="fm-tl-wrap" aria-label="Unified Timeline Editor">
      {/* Toolbar */}
      <div className="fm-tl-toolbar">
        <div className="fm-tl-toolbar-group">
          <div className="fm-user-menu-anchor" ref={pickerRef}>
            <button
              type="button"
              className="fm-btn"
              onClick={() => setShowAddPicker((v) => !v)}
              title="Append another composition to stitch together"
            >
              + Add Clip
            </button>
            {showAddPicker && (
              <div className="fm-tl-picker-popover" role="menu" aria-label="Add composition clip">
                <div className="fm-kv-label" style={{ padding: '4px 6px' }}>
                  Stitch Composition ({availableCompositions.length})
                </div>
                {availableCompositions.length === 0 ? (
                  <div className="fm-comp-sub" style={{ padding: '4px 6px' }}>
                    No compositions available.
                  </div>
                ) : (
                  availableCompositions.map((comp) => (
                    <button
                      key={comp.id}
                      type="button"
                      role="menuitem"
                      className="fm-user-menu-item"
                      onClick={() => handleAppendComposition(comp)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                        <strong>{comp.id}</strong>
                        <span className="fm-comp-sub">
                          {comp.durationInFrames}f · {comp.fps}fps
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            className="fm-btn"
            onClick={handleSplit}
            title="Split clip at current playhead (S)"
          >
            Split
          </button>

          <button
            type="button"
            className={`fm-btn ${markIn !== null ? 'active' : ''}`}
            onClick={() => onSetMarkIn(currentFrame)}
            title="Mark range In at current frame (I)"
          >
            In{markIn !== null ? ` (${markIn}f)` : ''}
          </button>

          <button
            type="button"
            className={`fm-btn ${markOut !== null ? 'active' : ''}`}
            onClick={() => onSetMarkOut(currentFrame)}
            title="Mark range Out at current frame (O)"
          >
            Out{markOut !== null ? ` (${markOut}f)` : ''}
          </button>

          <button
            type="button"
            className="fm-btn"
            disabled={!hasValidRange}
            onClick={handleCutRange}
            title="Ripple-delete marked [In..Out] range"
          >
            Cut Range
          </button>

          <div className="fm-tl-freeze-ctrl">
            <button
              type="button"
              className="fm-btn"
              onClick={handleFreeze}
              title="Insert freeze-frame hold at playhead"
            >
              Freeze
            </button>
            <input
              type="number"
              aria-label="Freeze hold frames"
              className="fm-tl-mini-input"
              min={1}
              max={600}
              value={freezeHoldFrames}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFreezeHoldFrames(Number.isFinite(v) && v >= 1 ? Math.round(v) : 30);
              }}
              title="Freeze duration in frames"
            />
            <span className="fm-comp-sub">f</span>
          </div>
        </div>

        <div className="fm-tl-toolbar-group">
          <span className="fm-comp-sub" style={{ fontFamily: 'var(--fm-font-mono)' }}>
            {masterWidth}×{masterHeight} · {masterFps}fps · {totalFrames}f (
            {(totalFrames / Math.max(1, masterFps)).toFixed(2)}s)
          </span>
          <button
            type="button"
            className="fm-btn"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo timeline edit"
          >
            Undo
          </button>
          <button
            type="button"
            className="fm-btn"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo timeline edit"
          >
            Redo
          </button>
          {isDirty && (
            <button
              type="button"
              className="fm-btn"
              onClick={onResetDraft}
              title="Discard unsaved timeline edits"
            >
              Reset
            </button>
          )}
          {isExistingTimeline && activeComposition && (
            <button
              type="button"
              className="fm-btn"
              disabled={!isDirty || clips.length === 0}
              onClick={() => onOpenSaveModal('overwrite')}
              title={`Save updates directly to ${activeComposition.id}`}
            >
              Save Changes
            </button>
          )}
          <button
            type="button"
            className="fm-btn-primary"
            disabled={clips.length === 0}
            onClick={() => onOpenSaveModal('new')}
            title="Save timeline as a new composition TSX file"
          >
            Save as New
          </button>
        </div>
      </div>

      {/* Horizontal Proportional Clip Track */}
      <div
        ref={trackRef}
        className="fm-tl-track"
        onWheel={(e) => {
          if (e.currentTarget.scrollWidth > e.currentTarget.clientWidth && Math.abs(e.deltaY) > 0) {
            e.preventDefault();
            e.currentTarget.scrollLeft += e.deltaY;
          }
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            onSeek(Math.round(ratio * Math.max(0, totalFrames - 1)));
          }
        }}
      >
        {rangeStartPct !== null && rangeEndPct !== null && (
          <div
            className="fm-tl-range"
            aria-hidden="true"
            style={{
              left: `${rangeStartPct}%`,
              width: `${Math.max(0.5, rangeEndPct - rangeStartPct)}%`,
            }}
          />
        )}

        <div
          className="fm-tl-playhead"
          aria-hidden="true"
          style={{ left: `${playheadPct}%` }}
        />

        {schedule.items.map((item) => {
          const { clip } = item;
          const isSelected = selectedItem?.clip.id === clip.id;
          const pct = (item.outputDurationInFrames / totalFrames) * 100;
          const tr = clip.transitionIn;
          const hasTransition = item.index > 0 && tr && tr.type !== 'cut' && tr.durationInFrames > 0;

          return (
            <button
              key={clip.id}
              type="button"
              className={`fm-tl-clip ${clip.kind === 'freeze' ? 'freeze' : ''} ${
                isSelected ? 'selected' : ''
              }`}
              style={{
                width: `${pct.toFixed(3)}%`,
                minWidth: 108,
              }}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedClipId(clip.id);
                onSeek(item.masterStartFrame);
              }}
              title={`${clip.compositionId} · ${item.masterStartFrame}..${item.masterEndFrame - 1}f (${item.outputDurationInFrames}f)`}
            >
              {hasTransition && (
                <span className="fm-tl-transition-pill">
                  {TRANSITION_LABELS[tr!.type]} {tr!.durationInFrames}f
                </span>
              )}
              <div className="fm-tl-clip-head">
                <span className="fm-tl-clip-title">
                  {clip.kind === 'freeze' ? `HOLD · ${clip.compositionId}` : clip.compositionId}
                </span>
                <span className="fm-comp-sub">{item.outputDurationInFrames}f</span>
              </div>
              <div className="fm-tl-clip-meta">
                {clip.kind === 'freeze' ? (
                  <span>f{clip.trimStart} frozen</span>
                ) : (
                  <span>
                    {clip.trimStart}–{clip.trimEnd}f
                  </span>
                )}
                {clip.kind === 'composition' && clip.speed !== 1 && (
                  <span className="fm-tl-badge">{clip.speed}×</span>
                )}
                {clip.fitMode === 'cover' && <span className="fm-tl-badge">cover</span>}
                {clip.muted && clip.kind === 'composition' && (
                  <span className="fm-tl-badge">muted</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Compact Single-Row Clip Inspector */}
      {selectedItem && (
        <div className="fm-tl-inspector" aria-label="Selected clip controls">
          <div className="fm-tl-inspector-item">
            <strong style={{ fontSize: 11.5, color: 'var(--fm-text)' }}>
              {selectedItem.clip.kind === 'freeze'
                ? `Freeze: ${selectedItem.clip.compositionId}`
                : selectedItem.clip.compositionId}
            </strong>
            <span className="fm-comp-sub">
              ({selectedItem.masterStartFrame}–{Math.max(0, selectedItem.masterEndFrame - 1)}f)
            </span>
          </div>

          {selectedItem.clip.kind === 'composition' ? (
            <>
              <div className="fm-tl-inspector-item">
                <label className="fm-kv-label" htmlFor="fm-tl-trim-in">
                  Trim In
                </label>
                <input
                  id="fm-tl-trim-in"
                  type="number"
                  aria-label="Clip trim in frame"
                  className="fm-tl-mini-input"
                  min={0}
                  max={Math.max(0, selectedItem.clip.trimEnd - 1)}
                  value={selectedItem.clip.trimStart}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      onChangeClips(trimClip(clips, selectedItem.clip.id, { trimStart: v }));
                    }
                  }}
                />
              </div>

              <div className="fm-tl-inspector-item">
                <label className="fm-kv-label" htmlFor="fm-tl-trim-out">
                  Trim Out
                </label>
                <input
                  id="fm-tl-trim-out"
                  type="number"
                  aria-label="Clip trim out frame"
                  className="fm-tl-mini-input"
                  min={selectedItem.clip.trimStart + 1}
                  max={selectedItem.clip.sourceDurationInFrames}
                  value={selectedItem.clip.trimEnd}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      onChangeClips(trimClip(clips, selectedItem.clip.id, { trimEnd: v }));
                    }
                  }}
                />
              </div>

              <div className="fm-tl-inspector-item">
                <label className="fm-kv-label" htmlFor="fm-tl-speed">
                  Speed
                </label>
                <select
                  id="fm-tl-speed"
                  aria-label="Clip playback speed"
                  className="fm-select"
                  value={String(selectedItem.clip.speed)}
                  onChange={(e) =>
                    onChangeClips(setClipSpeed(clips, selectedItem.clip.id, Number(e.target.value)))
                  }
                >
                  {SPEED_OPTIONS.map((sp) => (
                    <option key={sp} value={String(sp)}>
                      {sp}×
                    </option>
                  ))}
                </select>
              </div>

              <div className="fm-tl-inspector-item">
                <label className="fm-kv-label" htmlFor="fm-tl-fit">
                  Fit
                </label>
                <select
                  id="fm-tl-fit"
                  aria-label="Clip fit mode"
                  className="fm-select"
                  value={selectedItem.clip.fitMode}
                  onChange={(e) =>
                    onChangeClips(
                      setClipFitMode(clips, selectedItem.clip.id, e.target.value as ClipFitMode),
                    )
                  }
                >
                  <option value="contain">Contain</option>
                  <option value="cover">Cover</option>
                </select>
              </div>
            </>
          ) : (
            <>
              <div className="fm-tl-inspector-item">
                <label className="fm-kv-label" htmlFor="fm-tl-freeze-src">
                  Hold Frame
                </label>
                <input
                  id="fm-tl-freeze-src"
                  type="number"
                  aria-label="Freeze source frame"
                  className="fm-tl-mini-input"
                  min={0}
                  max={Math.max(0, selectedItem.clip.sourceDurationInFrames - 1)}
                  value={selectedItem.clip.trimStart}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      onChangeClips(trimClip(clips, selectedItem.clip.id, { trimStart: v }));
                    }
                  }}
                />
              </div>
              <div className="fm-tl-inspector-item">
                <label className="fm-kv-label" htmlFor="fm-tl-freeze-dur">
                  Hold Dur (f)
                </label>
                <input
                  id="fm-tl-freeze-dur"
                  type="number"
                  aria-label="Freeze duration frames"
                  className="fm-tl-mini-input"
                  min={1}
                  max={1200}
                  value={selectedItem.clip.freezeDurationInFrames ?? 30}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      onChangeClips(
                        trimClip(clips, selectedItem.clip.id, { freezeDurationInFrames: v }),
                      );
                    }
                  }}
                />
              </div>
            </>
          )}

          {selectedItem.index > 0 && (
            <div className="fm-tl-inspector-item">
              <label className="fm-kv-label" htmlFor="fm-tl-transition">
                Transition
              </label>
              <select
                id="fm-tl-transition"
                aria-label="Clip transition type"
                className="fm-select"
                value={selectedItem.clip.transitionIn?.type ?? 'cut'}
                onChange={(e) => {
                  const type = e.target.value as ClipTransitionType;
                  const dur =
                    type === 'cut'
                      ? 0
                      : Math.max(6, selectedItem.clip.transitionIn?.durationInFrames || 12);
                  onChangeClips(setClipTransition(clips, selectedItem.clip.id, { type, durationInFrames: dur }));
                }}
              >
                {(Object.keys(TRANSITION_LABELS) as ClipTransitionType[]).map((t) => (
                  <option key={t} value={t}>
                    {TRANSITION_LABELS[t]}
                  </option>
                ))}
              </select>
              {(selectedItem.clip.transitionIn?.type ?? 'cut') !== 'cut' && (
                <input
                  type="number"
                  aria-label="Transition duration frames"
                  className="fm-tl-mini-input"
                  min={1}
                  max={90}
                  value={selectedItem.clip.transitionIn?.durationInFrames ?? 12}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      onChangeClips(
                        setClipTransition(clips, selectedItem.clip.id, {
                          type: selectedItem.clip.transitionIn?.type ?? 'fade',
                          durationInFrames: Math.max(1, Math.round(v)),
                        }),
                      );
                    }
                  }}
                />
              )}
            </div>
          )}

          <div className="fm-tl-inspector-item" style={{ marginLeft: 'auto' }}>
            {selectedItem.clip.kind === 'composition' && (
              <button
                type="button"
                className={`fm-btn ${selectedItem.clip.muted ? 'active' : ''}`}
                onClick={() =>
                  onChangeClips(
                    setClipAudio(clips, selectedItem.clip.id, { muted: !selectedItem.clip.muted }),
                  )
                }
              >
                {selectedItem.clip.muted ? 'Unmute' : 'Mute'}
              </button>
            )}
            <button
              type="button"
              className="fm-btn"
              disabled={selectedItem.index === 0}
              onClick={() => onChangeClips(reorderClip(clips, selectedItem.clip.id, -1))}
              title="Move clip earlier"
            >
              ←
            </button>
            <button
              type="button"
              className="fm-btn"
              disabled={selectedItem.index >= clips.length - 1}
              onClick={() => onChangeClips(reorderClip(clips, selectedItem.clip.id, 1))}
              title="Move clip later"
            >
              →
            </button>
            <button
              type="button"
              className="fm-btn"
              onClick={() => {
                const res = duplicateClip(clips, selectedItem.clip.id);
                onChangeClips(res.clips);
                if (res.duplicatedId) setSelectedClipId(res.duplicatedId);
              }}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="fm-btn-danger"
              disabled={clips.length <= 1}
              onClick={() => onChangeClips(removeClip(clips, selectedItem.clip.id))}
            >
              Remove
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
