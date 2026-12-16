import { useEffect, useMemo, useState } from 'react';
import type { CompositionDefinition } from '../core/index.js';
import type { NewVideoThemeId, VideoLibraryItem } from '../renderer/ai/types.js';

export interface VideoLibraryItemView {
  composition: CompositionDefinition;
  meta?: VideoLibraryItem;
}

export interface VideoLibraryModalProps {
  items: VideoLibraryItemView[];
  activeCompositionId?: string;
  onSelect: (compositionId: string) => void;
  onDelete: (compositionId: string) => void;
  onClose: () => void;
}

type AspectFilter = 'all' | '16:9' | '9:16' | '1:1' | 'other';
type DurationFilter = 'all' | 'short' | 'medium' | 'long';
type ChatFilter = 'all' | 'with-chat' | 'no-chat';
type SortOrder = 'updated-desc' | 'created-desc' | 'oldest' | 'name-asc' | 'duration-desc' | 'messages-desc';

function classifyAspect(width: number, height: number): AspectFilter {
  const ratio = width / Math.max(1, height);
  if (Math.abs(ratio - 16 / 9) < 0.08) return '16:9';
  if (Math.abs(ratio - 9 / 16) < 0.08) return '9:16';
  if (Math.abs(ratio - 1) < 0.08) return '1:1';
  return 'other';
}

function formatDurationSeconds(frames: number, fps: number): string {
  const secs = frames / Math.max(1, fps);
  return `${secs.toFixed(1)}s`;
}

/**
 * Searchable and filterable modal displaying all project video compositions,
 * their conversation counts, uploaded material, themes, and quick actions.
 */
export function VideoLibraryModal({
  items,
  activeCompositionId,
  onSelect,
  onDelete,
  onClose,
}: VideoLibraryModalProps) {
  const [query, setQuery] = useState('');
  const [aspectFilter, setAspectFilter] = useState<AspectFilter>('all');
  const [themeFilter, setThemeFilter] = useState<'all' | NewVideoThemeId>('all');
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [chatFilter, setChatFilter] = useState<ChatFilter>('all');
  const [hasUploadsOnly, setHasUploadsOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOrder>('updated-desc');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const folderOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const f =
        item.composition.folderPath.length > 0
          ? item.composition.folderPath.join(' / ')
          : 'Compositions';
      set.add(f);
    }
    return Array.from(set).sort();
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matches = items.filter(({ composition, meta }) => {
      const folder =
        composition.folderPath.length > 0
          ? composition.folderPath.join(' / ')
          : 'Compositions';
      const durationSec = composition.durationInFrames / Math.max(1, composition.fps);
      const aspect = classifyAspect(composition.width, composition.height);
      const messageCount = meta?.messageCount ?? 0;
      const uploadCount = meta?.uploadCount ?? 0;
      const theme = meta?.theme;

      if (q) {
        const haystack = [
          composition.id,
          folder,
          theme ?? '',
          meta?.lastPrompt ?? '',
          ...(meta?.uploadedFiles.map((f) => f.name) ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (aspectFilter !== 'all' && aspect !== aspectFilter) return false;
      if (themeFilter !== 'all' && theme !== themeFilter) return false;
      if (folderFilter !== 'all' && folder !== folderFilter) return false;

      if (durationFilter === 'short' && durationSec >= 5) return false;
      if (durationFilter === 'medium' && (durationSec < 5 || durationSec > 15)) return false;
      if (durationFilter === 'long' && durationSec <= 15) return false;

      if (chatFilter === 'with-chat' && messageCount === 0) return false;
      if (chatFilter === 'no-chat' && messageCount > 0) return false;

      if (hasUploadsOnly && uploadCount === 0) return false;

      return true;
    });

    const sorted = [...matches];
    sorted.sort((a, b) => {
      if (sortBy === 'name-asc') {
        return a.composition.id.localeCompare(b.composition.id);
      }
      if (sortBy === 'duration-desc') {
        const da = a.composition.durationInFrames / Math.max(1, a.composition.fps);
        const db = b.composition.durationInFrames / Math.max(1, b.composition.fps);
        return db - da;
      }
      if (sortBy === 'messages-desc') {
        return (b.meta?.messageCount ?? 0) - (a.meta?.messageCount ?? 0);
      }
      if (sortBy === 'created-desc') {
        return (b.meta?.createdAt ?? 0) - (a.meta?.createdAt ?? 0);
      }
      if (sortBy === 'oldest') {
        return (a.meta?.updatedAt ?? 0) - (b.meta?.updatedAt ?? 0);
      }
      // updated-desc (default)
      return (b.meta?.updatedAt ?? 0) - (a.meta?.updatedAt ?? 0);
    });

    return sorted;
  }, [
    items,
    query,
    aspectFilter,
    themeFilter,
    durationFilter,
    folderFilter,
    chatFilter,
    hasUploadsOnly,
    sortBy,
  ]);

  const resetFilters = () => {
    setQuery('');
    setAspectFilter('all');
    setThemeFilter('all');
    setDurationFilter('all');
    setFolderFilter('all');
    setChatFilter('all');
    setHasUploadsOnly(false);
    setSortBy('updated-desc');
  };

  return (
    <div className="fm-modal-backdrop">
      <div
        className="fm-modal-card fm-library-modal"
        role="dialog"
        aria-modal="true"
        aria-label="All Videos"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fm-text-popup-header">
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--fm-ink)' }}>
              All Videos ({items.length})
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--fm-ink-muted)' }}>
              Search and filter all generated and project compositions
            </div>
          </div>
          <button
            type="button"
            className="fm-attach-remove"
            aria-label="Close all videos dialog"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <input
          type="text"
          className="fm-search-input"
          aria-label="Search videos"
          placeholder="Search videos by name, prompt, folder, theme, or uploaded file..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />

        <div className="fm-library-filters">
          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-lib-aspect">
              Aspect Ratio
            </label>
            <select
              id="fm-lib-aspect"
              className="fm-select"
              value={aspectFilter}
              onChange={(e) => setAspectFilter(e.target.value as AspectFilter)}
            >
              <option value="all">All Aspects</option>
              <option value="16:9">16:9 Landscape</option>
              <option value="9:16">9:16 Vertical</option>
              <option value="1:1">1:1 Square</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-lib-theme">
              Theme
            </label>
            <select
              id="fm-lib-theme"
              className="fm-select"
              value={themeFilter}
              onChange={(e) => setThemeFilter(e.target.value as 'all' | NewVideoThemeId)}
            >
              <option value="all">All Themes</option>
              <option value="blank">Blank Canvas</option>
              <option value="stick">Stick Animation</option>
              <option value="conversation">Conversation</option>
              <option value="text-image">Text & Image</option>
              <option value="charts">Data & Charts</option>
            </select>
          </div>

          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-lib-duration">
              Duration
            </label>
            <select
              id="fm-lib-duration"
              className="fm-select"
              value={durationFilter}
              onChange={(e) => setDurationFilter(e.target.value as DurationFilter)}
            >
              <option value="all">Any Length</option>
              <option value="short">Short (&lt; 5s)</option>
              <option value="medium">Medium (5s - 15s)</option>
              <option value="long">Long (&gt; 15s)</option>
            </select>
          </div>

          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-lib-folder">
              Folder
            </label>
            <select
              id="fm-lib-folder"
              className="fm-select"
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
            >
              <option value="all">All Folders</option>
              {folderOptions.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-lib-chat">
              Conversation
            </label>
            <select
              id="fm-lib-chat"
              className="fm-select"
              value={chatFilter}
              onChange={(e) => setChatFilter(e.target.value as ChatFilter)}
            >
              <option value="all">All Videos</option>
              <option value="with-chat">With AI Chat</option>
              <option value="no-chat">No AI Chat Yet</option>
            </select>
          </div>

          <div className="fm-settings-row">
            <label className="fm-kv-label" htmlFor="fm-lib-sort">
              Sort By
            </label>
            <select
              id="fm-lib-sort"
              className="fm-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOrder)}
            >
              <option value="updated-desc">Recently Updated</option>
              <option value="created-desc">Newest Created</option>
              <option value="oldest">Oldest First</option>
              <option value="name-asc">Name (A-Z)</option>
              <option value="duration-desc">Longest Duration</option>
              <option value="messages-desc">Most Chat Messages</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              color: '#cbd5e1',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={hasUploadsOnly}
              onChange={(e) => setHasUploadsOnly(e.target.checked)}
            />
            Has uploaded files
          </label>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="fm-comp-sub">
              Showing {filteredItems.length} of {items.length} videos
            </span>
            <button type="button" className="fm-btn" onClick={resetFilters}>
              Reset Filters
            </button>
          </div>
        </div>

        <div className="fm-library-grid">
          {filteredItems.length === 0 ? (
            <div className="fm-empty-state" style={{ minHeight: 140 }}>
              <div>No videos match your search or filter criteria.</div>
            </div>
          ) : (
            filteredItems.map(({ composition, meta }) => {
              const folder =
                composition.folderPath.length > 0
                  ? composition.folderPath.join(' / ')
                  : 'Compositions';
              const isActive = composition.id === activeCompositionId;
              const aspect = classifyAspect(composition.width, composition.height);
              return (
                <div
                  key={composition.id}
                  className={`fm-library-card ${isActive ? 'selected' : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong style={{ color: '#f8fafc', fontSize: 13.5 }}>{composition.id}</strong>
                        {isActive && <span className="fm-file-pill created">Active</span>}
                        {meta?.theme && <span className="fm-file-pill">{meta.theme}</span>}
                        <span className="fm-comp-sub">{folder}</span>
                      </div>
                      <div className="fm-comp-sub">
                        {composition.width}×{composition.height} ({aspect}) · {composition.fps}fps ·{' '}
                        {formatDurationSeconds(composition.durationInFrames, composition.fps)}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="fm-btn-primary"
                        onClick={() => {
                          onSelect(composition.id);
                          onClose();
                        }}
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        className="fm-btn"
                        aria-label={`Delete ${composition.id} from library`}
                        onClick={() => {
                          onClose();
                          onDelete(composition.id);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {meta?.lastPrompt && (
                    <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.35 }}>
                      Last prompt: &ldquo;{meta.lastPrompt.slice(0, 120)}
                      {meta.lastPrompt.length > 120 ? '…' : ''}&rdquo;
                    </div>
                  )}

                  <div className="fm-file-pills">
                    <span className="fm-comp-sub">
                      {meta?.messageCount ?? 0} msg(s) · {meta?.uploadCount ?? 0} file(s)
                    </span>
                    {meta?.uploadedFiles.map((f) => (
                      <span key={f.id} className="fm-file-pill">
                        [{f.kind.toUpperCase()}] {f.name}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
