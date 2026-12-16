import { useEffect, useRef, useState } from 'react';
import type { ResolvedCompositionMetadata } from '../core/index.js';
import type { StudioExportJobInfo } from '../renderer/export-jobs.js';
import type { RenderCodec } from '../renderer/render.js';

export interface ExportModalProps {
  composition: ResolvedCompositionMetadata;
  inputProps: Record<string, unknown>;
  apiBase?: string;
  onClose: () => void;
}

function formatBytes(bytes: number | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function swapFileExtension(current: string, codec: RenderCodec): string {
  const ext = codec === 'gif' ? '.gif' : '.mp4';
  const trimmed = current.trim();
  if (!trimmed) return `video${ext}`;
  if (/\.(mp4|gif)$/i.test(trimmed)) {
    return trimmed.replace(/\.(mp4|gif)$/i, ext);
  }
  return `${trimmed}${ext}`;
}

/**
 * Dialog for exporting the active Studio composition to MP4 (H.264 + AAC) or animated GIF.
 */
export function ExportModal({
  composition,
  inputProps,
  apiBase = '',
  onClose,
}: ExportModalProps) {
  const maxFrame = Math.max(0, composition.durationInFrames - 1);
  const [codec, setCodec] = useState<RenderCodec>('h264');
  const [fileName, setFileName] = useState(`${composition.id}.mp4`);
  const [crf, setCrf] = useState<number>(18);
  const [scale, setScale] = useState<number>(1);
  const [startFrame, setStartFrame] = useState<string>('0');
  const [endFrame, setEndFrame] = useState<string>(String(maxFrame));

  const [job, setJob] = useState<StudioExportJobInfo | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const pollTimerRef = useRef<number | null>(null);

  const isRunning = Boolean(
    job && (job.status === 'bundling' || job.status === 'rendering' || job.status === 'muxing'),
  );

  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRunning && !isStarting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isRunning, isStarting, onClose]);

  useEffect(() => {
    if (!job || !isRunning) {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      return;
    }

    const pollStatus = async () => {
      try {
        const res = await fetch(`${apiBase}/__flowmotion/api/export/status/${job.jobId}`);
        if (!res.ok) return;
        const next = (await res.json()) as StudioExportJobInfo;
        setJob(next);
      } catch {
        // Ignore transient polling failures
      }
    };

    pollTimerRef.current = window.setInterval(() => {
      void pollStatus();
    }, 300);

    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [apiBase, isRunning, job?.jobId]);

  const handleCodecChange = (nextCodec: RenderCodec) => {
    setCodec(nextCodec);
    setFileName((prev) => swapFileExtension(prev, nextCodec));
  };

  const handleStartExport = async () => {
    if (isStarting || isRunning) return;
    setRequestError(null);
    setIsStarting(true);

    const parsedStart = Number(startFrame);
    const parsedEnd = Number(endFrame);
    const safeStart = Number.isFinite(parsedStart)
      ? Math.min(maxFrame, Math.max(0, Math.round(parsedStart)))
      : 0;
    const safeEnd = Number.isFinite(parsedEnd)
      ? Math.min(maxFrame, Math.max(safeStart, Math.round(parsedEnd)))
      : maxFrame;

    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/export/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          compositionId: composition.id,
          inputProps,
          codec,
          crf: codec === 'h264' ? crf : undefined,
          scale,
          frameRange: [safeStart, safeEnd],
          fileName: fileName.trim() || `${composition.id}.${codec === 'gif' ? 'gif' : 'mp4'}`,
        }),
      });
      const data = (await res.json()) as Partial<StudioExportJobInfo> & { error?: string };
      if (!res.ok || !data.jobId) {
        throw new Error(data.error || `Failed to start export (${res.status})`);
      }
      setJob(data as StudioExportJobInfo);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsStarting(false);
    }
  };

  const handleCancelExport = async () => {
    if (!job || !isRunning || isCancelling) return;
    setIsCancelling(true);
    try {
      const res = await fetch(`${apiBase}/__flowmotion/api/export/cancel/${job.jobId}`, {
        method: 'POST',
      });
      if (res.ok) {
        setJob((prev) =>
          prev
            ? {
                ...prev,
                status: 'cancelled',
                stage: 'cancelled',
              }
            : null,
        );
      }
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCancelling(false);
    }
  };

  const pct = job ? Math.min(100, Math.max(0, Math.round(job.progress * 100))) : 0;
  const stageText = !job
    ? ''
    : job.status === 'bundling'
      ? 'Bundling composition with Vite...'
      : job.status === 'rendering'
        ? `Rendering frames (${job.renderedFrames} / ${job.totalFrames || composition.durationInFrames})...`
        : job.status === 'muxing'
          ? 'Muxing audio & finalizing MP4...'
          : job.status === 'done'
            ? `Export complete · ${job.outputPath}`
            : job.status === 'cancelled'
              ? 'Export cancelled.'
              : job.error || 'Export failed.';

  const resolvedDownloadUrl = job?.downloadUrl ? `${apiBase}${job.downloadUrl}` : '';

  return (
    <div className="fm-modal-backdrop">
      <div
        className="fm-modal-card"
        style={{ maxWidth: 460 }}
        role="dialog"
        aria-modal="true"
        aria-label="Export Video"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fm-text-popup-header">
          <span style={{ fontWeight: 700, fontSize: 15, color: '#f8fafc' }}>
            Export Video · {composition.id}
          </span>
          <button
            type="button"
            className="fm-attach-remove"
            aria-label="Close export dialog"
            disabled={isStarting}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="fm-meta-pill" style={{ alignSelf: 'flex-start' }}>
          {Math.round(composition.width * scale)}×{Math.round(composition.height * scale)} ·{' '}
          {composition.fps}fps · {composition.durationInFrames} frames (
          {(composition.durationInFrames / Math.max(1, composition.fps)).toFixed(2)}s)
        </div>

        <div className="fm-settings-row">
          <label className="fm-kv-label" htmlFor="fm-export-filename">
            File Name (saved in out/)
          </label>
          <input
            id="fm-export-filename"
            type="text"
            className="fm-search-input"
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            disabled={isRunning || isStarting}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-export-format">
              Format
            </label>
            <select
              id="fm-export-format"
              className="fm-select"
              value={codec}
              onChange={(e) => handleCodecChange(e.target.value as RenderCodec)}
              disabled={isRunning || isStarting}
            >
              <option value="h264">MP4 (H.264 + AAC)</option>
              <option value="gif">Animated GIF</option>
            </select>
          </div>

          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-export-scale">
              Resolution Scale
            </label>
            <select
              id="fm-export-scale"
              className="fm-select"
              value={String(scale)}
              onChange={(e) => setScale(Number(e.target.value))}
              disabled={isRunning || isStarting}
            >
              <option value="0.5">0.5x (Draft)</option>
              <option value="1">1x (Native)</option>
              <option value="2">2x (Retina)</option>
            </select>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: codec === 'h264' ? '1fr 1fr 1fr' : '1fr 1fr',
            gap: 10,
          }}
        >
          {codec === 'h264' && (
            <div className="fm-settings-row">
              <label className="fm-kv-label" htmlFor="fm-export-crf">
                Quality (CRF)
              </label>
              <select
                id="fm-export-crf"
                className="fm-select"
                value={String(crf)}
                onChange={(e) => setCrf(Number(e.target.value))}
                disabled={isRunning || isStarting}
              >
                <option value="16">High (CRF 16)</option>
                <option value="18">Balanced (CRF 18)</option>
                <option value="23">Compact (CRF 23)</option>
              </select>
            </div>
          )}

          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-export-start">
              Start Frame
            </label>
            <input
              id="fm-export-start"
              type="number"
              min={0}
              max={maxFrame}
              className="fm-search-input"
              value={startFrame}
              onChange={(e) => setStartFrame(e.target.value)}
              disabled={isRunning || isStarting}
            />
          </div>

          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-export-end">
              End Frame
            </label>
            <input
              id="fm-export-end"
              type="number"
              min={0}
              max={maxFrame}
              className="fm-search-input"
              value={endFrame}
              onChange={(e) => setEndFrame(e.target.value)}
              disabled={isRunning || isStarting}
            />
          </div>
        </div>

        {job && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              padding: 10,
              borderRadius: 4,
              background: 'var(--fm-bg-surface)',
              border: '1px solid var(--fm-border)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span style={{ color: job.status === 'error' ? '#f5b4b4' : 'var(--fm-ink)' }}>
                {stageText}
              </span>
              {job.status !== 'error' && (
                <span className="fm-comp-sub">
                  {job.status === 'done' && job.fileSizeBytes
                    ? formatBytes(job.fileSizeBytes)
                    : `${pct}%`}
                </span>
              )}
            </div>

            <div className="fm-progress-track">
              <div
                className="fm-progress-fill"
                style={{
                  width: `${pct}%`,
                  background:
                    job.status === 'done'
                      ? 'var(--fm-sage)'
                      : job.status === 'error' || job.status === 'cancelled'
                        ? 'var(--fm-danger)'
                        : 'var(--fm-accent)',
                }}
              />
            </div>

            {job.status === 'done' && resolvedDownloadUrl && (
              <>
                {job.codec === 'h264' && (
                  <video
                    controls
                    src={`${resolvedDownloadUrl}?inline=1`}
                    className="fm-export-preview"
                  />
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <a
                    href={resolvedDownloadUrl}
                    download={job.fileName}
                    className="fm-btn-primary"
                    style={{ textDecoration: 'none' }}
                  >
                    Download {job.codec === 'gif' ? 'GIF' : 'MP4'}
                  </a>
                </div>
              </>
            )}
          </div>
        )}

        {requestError && <div className="fm-error-box">{requestError}</div>}

        <div className="fm-modal-actions">
          {isRunning ? (
            <button
              type="button"
              className="fm-btn-danger"
              disabled={isCancelling}
              onClick={() => void handleCancelExport()}
            >
              {isCancelling ? 'Cancelling...' : 'Cancel Export'}
            </button>
          ) : (
            <>
              <button type="button" className="fm-btn" disabled={isStarting} onClick={onClose}>
                Close
              </button>
              <button
                type="button"
                className="fm-btn-primary"
                disabled={isStarting}
                onClick={() => void handleStartExport()}
              >
                {isStarting
                  ? 'Starting...'
                  : codec === 'gif'
                    ? 'Export GIF'
                    : 'Export MP4'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
