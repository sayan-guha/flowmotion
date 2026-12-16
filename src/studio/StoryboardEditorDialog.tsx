import { useEffect, useState } from 'react';
import type { StoryboardScene, VideoStoryboard } from '../renderer/ai/types.js';

export interface StoryboardEditorDialogProps {
  storyboard: VideoStoryboard;
  fps?: number;
  isGenerating?: boolean;
  onClose: () => void;
  onSave: (updated: VideoStoryboard) => void;
  onSaveAndContinue: (updated: VideoStoryboard) => void;
}

function buildNormalizedStoryboard(
  draft: VideoStoryboard,
  scenes: StoryboardScene[],
): VideoStoryboard {
  const normalizedScenes = scenes.map((scene, idx) => {
    const rawDur = Number(scene.durationSeconds);
    const durationSeconds =
      Number.isFinite(rawDur) && rawDur > 0
        ? Number(Math.min(120, Math.max(0.5, rawDur)).toFixed(1))
        : 4;
    return {
      ...scene,
      id: scene.id || `scene-${idx + 1}`,
      sceneNumber: idx + 1,
      title: scene.title.trim() || `Scene ${idx + 1}`,
      durationSeconds,
      visuals: scene.visuals.trim(),
      onScreenText: scene.onScreenText.trim(),
      narration: scene.narration.trim(),
      notes: scene.notes?.trim() || undefined,
    };
  });

  const sumDuration = normalizedScenes.reduce((acc, sc) => acc + sc.durationSeconds, 0);
  return {
    ...draft,
    title: draft.title.trim() || 'Video Storyboard',
    summary: draft.summary.trim() || 'Scene-by-scene visual plan and script.',
    tone: draft.tone.trim() || 'Clear & Engaging',
    targetAudience: draft.targetAudience?.trim() || undefined,
    totalDurationSeconds: Math.max(1, Number(sumDuration.toFixed(1))),
    scenes: normalizedScenes,
  };
}

function fitTextareaHeight(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.max(46, el.scrollHeight)}px`;
}

/**
 * Editable modal wizard for customizing the AI-generated storyboard overview and one scene per page
 * (visuals, on-screen copy, spoken script/narration, duration, and ordering) before video codegen.
 */
export function StoryboardEditorDialog({
  storyboard,
  fps = 30,
  isGenerating = false,
  onClose,
  onSave,
  onSaveAndContinue,
}: StoryboardEditorDialogProps) {
  const [title, setTitle] = useState(storyboard.title);
  const [tone, setTone] = useState(storyboard.tone);
  const [targetAudience, setTargetAudience] = useState(storyboard.targetAudience ?? '');
  const [summary, setSummary] = useState(storyboard.summary);
  const [scenes, setScenes] = useState<StoryboardScene[]>(() =>
    storyboard.scenes.map((sc) => ({ ...sc })),
  );
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    setTitle(storyboard.title);
    setTone(storyboard.tone);
    setTargetAudience(storyboard.targetAudience ?? '');
    setSummary(storyboard.summary);
    setScenes(storyboard.scenes.map((sc) => ({ ...sc })));
    setActiveStep(0);
  }, [storyboard]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isGenerating) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isGenerating, onClose]);

  const totalSteps = scenes.length + 1;
  const clampedStep = Math.min(Math.max(0, activeStep), scenes.length);
  const activeSceneIndex = clampedStep - 1;
  const activeScene = activeSceneIndex >= 0 ? (scenes[activeSceneIndex] ?? null) : null;

  const totalDurationSeconds = Number(
    scenes
      .reduce((acc, s) => {
        const val = Number(s.durationSeconds);
        return acc + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0)
      .toFixed(1),
  );
  const totalFrames = Math.max(1, Math.round(totalDurationSeconds * Math.max(1, fps)));

  const updateScene = (idx: number, patch: Partial<StoryboardScene>) => {
    setScenes((prev) => prev.map((sc, i) => (i === idx ? { ...sc, ...patch } : sc)));
  };

  const moveScene = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= scenes.length) return;
    setScenes((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      if (moved) {
        next.splice(targetIdx, 0, moved);
      }
      return next.map((sc, i) => ({ ...sc, sceneNumber: i + 1 }));
    });
    setActiveStep(targetIdx + 1);
  };

  const removeScene = (idx: number) => {
    if (scenes.length <= 1) return;
    const nextLength = scenes.length - 1;
    setScenes((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((sc, i) => ({ ...sc, sceneNumber: i + 1 })),
    );
    setActiveStep((prevStep) => Math.min(prevStep, nextLength));
  };

  const addScene = () => {
    const nextNumber = scenes.length + 1;
    setScenes((prev) => [
      ...prev,
      {
        id: `scene-${Date.now().toString(36)}-${nextNumber}`,
        sceneNumber: nextNumber,
        title: `Scene ${nextNumber}`,
        durationSeconds: 4,
        visuals: '',
        onScreenText: '',
        narration: '',
        notes: '',
      },
    ]);
    setActiveStep(nextNumber);
  };

  const compileDraft = (): VideoStoryboard =>
    buildNormalizedStoryboard(
      {
        ...storyboard,
        title,
        tone,
        targetAudience,
        summary,
      },
      scenes,
    );

  return (
    <div className="fm-modal-backdrop">
      <div
        className="fm-modal-card fm-storyboard-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Edit Storyboard & Script"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fm-text-popup-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--fm-text)' }}>
              Edit Storyboard &amp; Script
            </span>
            <span className="fm-meta-pill">
              {scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'} · {totalDurationSeconds}s (~{totalFrames}f)
            </span>
          </div>
          <button
            type="button"
            className="fm-attach-remove"
            aria-label="Close storyboard editor"
            disabled={isGenerating}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div
          className="fm-wizard-rail"
          role="tablist"
          aria-label="Storyboard wizard steps"
          onWheel={(e) => {
            if (e.currentTarget.scrollWidth > e.currentTarget.clientWidth && Math.abs(e.deltaY) > 0) {
              e.preventDefault();
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={clampedStep === 0}
            className={clampedStep === 0 ? 'fm-wizard-step active' : 'fm-wizard-step'}
            disabled={isGenerating}
            onClick={() => setActiveStep(0)}
          >
            <span className="fm-wizard-step-num">00</span>
            <span className="fm-wizard-step-label">Overview</span>
          </button>
          {scenes.map((sc, idx) => {
            const stepNum = idx + 1;
            const isSelected = clampedStep === stepNum;
            return (
              <button
                key={sc.id || stepNum}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={isSelected ? 'fm-wizard-step active' : 'fm-wizard-step'}
                disabled={isGenerating}
                onClick={() => setActiveStep(stepNum)}
              >
                <span className="fm-wizard-step-num">{String(stepNum).padStart(2, '0')}</span>
                <span className="fm-wizard-step-label">{sc.title || `Scene ${stepNum}`}</span>
                <span className="fm-comp-sub">{sc.durationSeconds}s</span>
              </button>
            );
          })}
          <button
            type="button"
            className="fm-wizard-add-btn"
            disabled={isGenerating}
            onClick={addScene}
          >
            + Add Scene
          </button>
        </div>

        <div className="fm-storyboard-modal-body">
          {clampedStep === 0 ? (
            <>
              <div className="fm-storyboard-overview-grid">
                <div className="fm-narration-field">
                  <label className="fm-kv-label" htmlFor="fm-sb-title">
                    Video Title
                  </label>
                  <input
                    id="fm-sb-title"
                    type="text"
                    aria-label="Storyboard Title"
                    className="fm-search-input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    disabled={isGenerating}
                  />
                </div>

                <div className="fm-narration-field">
                  <label className="fm-kv-label" htmlFor="fm-sb-tone">
                    Tone / Style
                  </label>
                  <input
                    id="fm-sb-tone"
                    type="text"
                    aria-label="Storyboard Tone"
                    className="fm-search-input"
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    disabled={isGenerating}
                  />
                </div>

                <div className="fm-narration-field">
                  <label className="fm-kv-label" htmlFor="fm-sb-audience">
                    Target Audience
                  </label>
                  <input
                    id="fm-sb-audience"
                    type="text"
                    aria-label="Target Audience"
                    className="fm-search-input"
                    placeholder="Optional audience"
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    disabled={isGenerating}
                  />
                </div>
              </div>

              <div className="fm-narration-field">
                <label className="fm-kv-label" htmlFor="fm-sb-summary">
                  Concept / Summary
                </label>
                <textarea
                  id="fm-sb-summary"
                  ref={fitTextareaHeight}
                  aria-label="Storyboard Summary"
                  className="fm-text-popup-textarea"
                  rows={2}
                  value={summary}
                  onChange={(e) => {
                    setSummary(e.target.value);
                    fitTextareaHeight(e.currentTarget);
                  }}
                  disabled={isGenerating}
                />
              </div>

              <div className="fm-narration-field">
                <span className="fm-kv-label">Scene Outline (click to edit)</span>
                <div className="fm-wizard-overview-scenes">
                  {scenes.map((sc, idx) => (
                    <button
                      key={sc.id || idx}
                      type="button"
                      className="fm-wizard-scene-chip"
                      disabled={isGenerating}
                      onClick={() => setActiveStep(idx + 1)}
                    >
                      <span className="fm-wizard-step-num">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>
                        {sc.title || `Scene ${idx + 1}`} ({sc.durationSeconds}s)
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : activeScene ? (
            <div key={activeScene.id || activeSceneIndex} className="fm-storyboard-scene-editor">
              <div className="fm-storyboard-scene-head">
                <span style={{ fontWeight: 700, fontSize: 12 }}>
                  Scene {clampedStep} of {scenes.length}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="fm-btn"
                    aria-label={`Move scene ${clampedStep} earlier`}
                    disabled={isGenerating || activeSceneIndex === 0}
                    onClick={() => moveScene(activeSceneIndex, -1)}
                    title="Move earlier"
                  >
                    ← Earlier
                  </button>
                  <button
                    type="button"
                    className="fm-btn"
                    aria-label={`Move scene ${clampedStep} later`}
                    disabled={isGenerating || activeSceneIndex === scenes.length - 1}
                    onClick={() => moveScene(activeSceneIndex, 1)}
                    title="Move later"
                  >
                    Later →
                  </button>
                  <button
                    type="button"
                    className="fm-btn"
                    aria-label={`Remove scene ${clampedStep}`}
                    disabled={isGenerating || scenes.length <= 1}
                    onClick={() => removeScene(activeSceneIndex)}
                    title="Remove scene"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <div className="fm-storyboard-scene-top-row">
                <div className="fm-narration-field" style={{ flex: 1 }}>
                  <label className="fm-kv-label">Scene Title</label>
                  <input
                    type="text"
                    aria-label={`Scene ${clampedStep} title`}
                    className="fm-search-input"
                    value={activeScene.title}
                    onChange={(e) => updateScene(activeSceneIndex, { title: e.target.value })}
                    disabled={isGenerating}
                  />
                </div>
                <div className="fm-narration-field" style={{ width: 110 }}>
                  <label className="fm-kv-label">Duration (s)</label>
                  <input
                    type="number"
                    aria-label={`Scene ${clampedStep} duration`}
                    className="fm-search-input"
                    min={0.5}
                    max={120}
                    step={0.5}
                    value={activeScene.durationSeconds}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      updateScene(activeSceneIndex, {
                        durationSeconds: Number.isFinite(val) ? val : 1,
                      });
                    }}
                    disabled={isGenerating}
                  />
                </div>
              </div>

              <div className="fm-narration-field">
                <label className="fm-kv-label">Visuals &amp; Animation</label>
                <textarea
                  ref={fitTextareaHeight}
                  aria-label={`Scene ${clampedStep} visuals`}
                  className="fm-text-popup-textarea"
                  rows={2}
                  value={activeScene.visuals}
                  onChange={(e) => {
                    updateScene(activeSceneIndex, { visuals: e.target.value });
                    fitTextareaHeight(e.currentTarget);
                  }}
                  disabled={isGenerating}
                />
              </div>

              <div className="fm-storyboard-two-col">
                <div className="fm-narration-field">
                  <label className="fm-kv-label">On-Screen Text</label>
                  <textarea
                    ref={fitTextareaHeight}
                    aria-label={`Scene ${clampedStep} on-screen text`}
                    className="fm-text-popup-textarea"
                    rows={2}
                    value={activeScene.onScreenText}
                    onChange={(e) => {
                      updateScene(activeSceneIndex, { onScreenText: e.target.value });
                      fitTextareaHeight(e.currentTarget);
                    }}
                    disabled={isGenerating}
                  />
                </div>
                <div className="fm-narration-field">
                  <label className="fm-kv-label">Script / Narration</label>
                  <textarea
                    ref={fitTextareaHeight}
                    aria-label={`Scene ${clampedStep} narration`}
                    className="fm-text-popup-textarea"
                    rows={2}
                    value={activeScene.narration}
                    onChange={(e) => {
                      updateScene(activeSceneIndex, { narration: e.target.value });
                      fitTextareaHeight(e.currentTarget);
                    }}
                    disabled={isGenerating}
                  />
                </div>
              </div>

              <div className="fm-narration-field">
                <label className="fm-kv-label">Direction / Transition Notes</label>
                <input
                  type="text"
                  aria-label={`Scene ${clampedStep} notes`}
                  className="fm-search-input"
                  placeholder="Optional transitions, accent colors, or camera cues"
                  value={activeScene.notes ?? ''}
                  onChange={(e) => updateScene(activeSceneIndex, { notes: e.target.value })}
                  disabled={isGenerating}
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="fm-wizard-footer">
          <div className="fm-wizard-nav">
            <button
              type="button"
              className="fm-btn"
              disabled={isGenerating || clampedStep === 0}
              onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
            >
              ← Previous
            </button>
            <span className="fm-comp-sub" style={{ fontFamily: 'var(--fm-font-mono)' }}>
              Step {clampedStep + 1} / {totalSteps}
            </span>
            <button
              type="button"
              className="fm-btn"
              disabled={isGenerating || clampedStep >= scenes.length}
              onClick={() => setActiveStep((s) => Math.min(scenes.length, s + 1))}
            >
              Next →
            </button>
          </div>
          <div className="fm-modal-actions" style={{ marginTop: 0 }}>
            <button
              type="button"
              className="fm-btn"
              disabled={isGenerating}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              className="fm-btn"
              disabled={isGenerating}
              onClick={() => onSave(compileDraft())}
            >
              Save Changes
            </button>
            <button
              type="button"
              className="fm-btn-primary"
              disabled={isGenerating}
              onClick={() => onSaveAndContinue(compileDraft())}
            >
              Save &amp; Continue
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
