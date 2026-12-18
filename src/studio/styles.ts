export const STUDIO_STYLES = `
.fm-studio-root {
  --fm-bg-void: #090908;
  --fm-bg-panel: #121210;
  --fm-bg-surface: #171714;
  --fm-bg-elevated: #1e1d19;
  --fm-bg-control: #24231e;
  --fm-bg-control-hover: #2d2b25;
  --fm-border: #282722;
  --fm-border-strong: #38362f;
  --fm-ink: #eeeae2;
  --fm-ink-secondary: #b5afa4;
  --fm-ink-muted: #8a857b;
  --fm-ink-subtle: #635f56;
  --fm-accent: #e05638;
  --fm-accent-hover: #eb6446;
  --fm-accent-soft: rgba(224, 86, 56, 0.14);
  --fm-accent-border: rgba(224, 86, 56, 0.48);
  --fm-brass: #d49b3d;
  --fm-brass-soft: rgba(212, 155, 61, 0.15);
  --fm-sage: #5ca87c;
  --fm-sage-soft: rgba(92, 168, 124, 0.15);
  --fm-danger: #d64545;
  --fm-font-sans: "Segoe UI Variable Text", "Avenir Next", "Helvetica Neue", "Segoe UI", sans-serif;
  --fm-font-mono: "Cascadia Mono", "JetBrains Mono", "SF Mono", Consolas, ui-monospace, monospace;

  display: flex;
  flex-direction: column;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background: var(--fm-bg-void);
  color: var(--fm-ink);
  font-family: var(--fm-font-sans);
  font-size: 12.5px;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
}

.fm-studio-root * {
  box-sizing: border-box;
}

/* Unified ultra-slim scrollbars ONLY on primary scroll owners */
.fm-comp-list,
.fm-chat-messages,
.fm-source-code-block,
.fm-library-grid,
.fm-admin-list,
.fm-audit-list {
  scrollbar-width: thin;
  scrollbar-color: #35332c transparent;
}

.fm-comp-list::-webkit-scrollbar,
.fm-chat-messages::-webkit-scrollbar,
.fm-source-code-block::-webkit-scrollbar,
.fm-library-grid::-webkit-scrollbar,
.fm-admin-list::-webkit-scrollbar,
.fm-audit-list::-webkit-scrollbar {
  width: 5px;
  height: 5px;
}

.fm-comp-list::-webkit-scrollbar-track,
.fm-chat-messages::-webkit-scrollbar-track,
.fm-source-code-block::-webkit-scrollbar-track,
.fm-library-grid::-webkit-scrollbar-track,
.fm-admin-list::-webkit-scrollbar-track,
.fm-audit-list::-webkit-scrollbar-track {
  background: transparent;
}

.fm-comp-list::-webkit-scrollbar-thumb,
.fm-chat-messages::-webkit-scrollbar-thumb,
.fm-source-code-block::-webkit-scrollbar-thumb,
.fm-library-grid::-webkit-scrollbar-thumb,
.fm-admin-list::-webkit-scrollbar-thumb,
.fm-audit-list::-webkit-scrollbar-thumb {
  background: #35332c;
  border-radius: 3px;
}

/* Top Precision Header */
.fm-header {
  height: 44px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  background: var(--fm-bg-panel);
  border-bottom: 1px solid var(--fm-border);
  gap: 12px;
}

.fm-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  font-weight: 700;
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--fm-ink);
}

.fm-brand-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 2px;
  background: var(--fm-accent);
  color: #0b0a09;
  font-family: var(--fm-font-mono);
  font-weight: 800;
  font-size: 11px;
  letter-spacing: 0;
  flex-shrink: 0;
}

.fm-meta-pill {
  font-family: var(--fm-font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
  color: var(--fm-ink-muted);
  background: transparent;
  border-left: 1px solid var(--fm-border-strong);
  padding: 2px 0 2px 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fm-meta-pill strong {
  color: var(--fm-ink);
  font-weight: 600;
}

.fm-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.fm-toolbar-cluster {
  display: inline-flex;
  align-items: center;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
  border-radius: 4px;
  padding: 1px;
  gap: 1px;
}

.fm-toolbar-cluster .fm-btn,
.fm-toolbar-cluster .fm-select {
  border: none;
  border-radius: 3px;
  background: transparent;
  box-shadow: none;
  padding: 4px 8px;
  height: 26px;
}

.fm-toolbar-cluster .fm-btn:hover,
.fm-toolbar-cluster .fm-select:hover {
  background: var(--fm-bg-control);
}

.fm-toolbar-cluster .fm-btn.active {
  background: var(--fm-bg-control-hover);
  color: var(--fm-ink);
  box-shadow: inset 0 -2px 0 var(--fm-accent);
}

.fm-toolbar-sep {
  width: 1px;
  height: 18px;
  background: var(--fm-border);
  margin: 0 2px;
}

/* Tactile Keycap Controls */
.fm-btn {
  background: var(--fm-bg-control);
  color: var(--fm-ink-secondary);
  border: 1px solid var(--fm-border-strong);
  border-radius: 4px;
  padding: 4px 10px;
  font-family: var(--fm-font-sans);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03);
  transition: background 0.1s ease, color 0.1s ease, border-color 0.1s ease;
  white-space: nowrap;
}

.fm-btn:hover:not(:disabled) {
  background: var(--fm-bg-control-hover);
  color: var(--fm-ink);
}

.fm-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.fm-btn.active {
  background: var(--fm-accent-soft);
  color: var(--fm-ink);
  border-color: var(--fm-accent-border);
}

.fm-btn-primary {
  background: var(--fm-accent);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 4px;
  padding: 5px 12px;
  font-family: var(--fm-font-sans);
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.01em;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
  transition: background 0.1s ease;
  white-space: nowrap;
}

.fm-btn-primary:hover:not(:disabled) {
  background: var(--fm-accent-hover);
}

.fm-btn-primary:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.fm-btn-danger {
  background: var(--fm-danger);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
  padding: 5px 12px;
  font-family: var(--fm-font-sans);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.fm-btn-danger:hover:not(:disabled) {
  background: #c13838;
}

.fm-btn-danger:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.fm-select {
  background: var(--fm-bg-surface);
  color: var(--fm-ink);
  border: 1px solid var(--fm-border-strong);
  border-radius: 4px;
  padding: 4px 7px;
  font-family: var(--fm-font-sans);
  font-size: 11.5px;
  cursor: pointer;
  outline: none;
}

.fm-select:focus {
  border-color: var(--fm-accent);
}

/* 3-Zone Edge-to-Edge Workspace */
.fm-workspace {
  flex: 1;
  min-height: 0;
  display: flex;
}

/* Left Clips Bin */
.fm-sidebar {
  width: 224px;
  flex-shrink: 0;
  background: var(--fm-bg-panel);
  border-right: 1px solid var(--fm-border);
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.fm-panel-title {
  padding: 8px 10px;
  font-family: var(--fm-font-mono);
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--fm-ink-subtle);
  border-bottom: 1px solid var(--fm-border);
}

.fm-search-wrap {
  padding: 8px 10px;
  border-bottom: 1px solid var(--fm-border);
}

.fm-search-input {
  width: 100%;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border-strong);
  border-radius: 4px;
  padding: 5px 8px;
  color: var(--fm-ink);
  font-family: var(--fm-font-sans);
  font-size: 12px;
  outline: none;
  transition: border-color 0.12s ease;
}

.fm-search-input::placeholder {
  color: var(--fm-ink-subtle);
}

.fm-search-input:focus {
  border-color: var(--fm-accent);
}

.fm-comp-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 6px;
}

.fm-folder-label {
  font-family: var(--fm-font-mono);
  font-size: 9.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--fm-ink-subtle);
  padding: 8px 8px 3px;
}

.fm-comp-row {
  position: relative;
  display: flex;
  align-items: center;
  margin-bottom: 1px;
}

.fm-comp-item {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
  width: 100%;
  text-align: left;
  background: transparent;
  border: none;
  border-left: 2px solid transparent;
  border-radius: 0 3px 3px 0;
  padding: 6px 26px 6px 8px;
  color: var(--fm-ink-secondary);
  cursor: pointer;
  transition: background 0.1s ease, color 0.1s ease;
}

.fm-comp-item:hover {
  background: var(--fm-bg-surface);
  color: var(--fm-ink);
}

.fm-comp-item.selected {
  background: var(--fm-bg-elevated);
  border-left-color: var(--fm-accent);
  color: var(--fm-ink);
}

.fm-comp-item-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.fm-comp-item-title {
  font-weight: 600;
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fm-activity-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--fm-brass);
  flex-shrink: 0;
}

.fm-comp-item.generating {
  background: rgba(245, 158, 11, 0.08);
  border-left-color: var(--fm-brass);
}

.fm-clip-spinner {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 2px solid rgba(245, 158, 11, 0.28);
  border-top-color: var(--fm-brass);
  animation: fm-spin 0.75s linear infinite;
  flex-shrink: 0;
}

.fm-comp-sub-loading {
  color: var(--fm-brass);
}

@keyframes fm-spin {
  to {
    transform: rotate(360deg);
  }
}

.fm-comp-delete-btn {
  position: absolute;
  right: 4px;
  top: 50%;
  transform: translateY(-50%);
  background: transparent;
  border: none;
  border-radius: 3px;
  color: var(--fm-ink-subtle);
  font-size: 13px;
  line-height: 1;
  padding: 3px 5px;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.1s ease, color 0.1s ease;
}

.fm-comp-row:hover .fm-comp-delete-btn,
.fm-comp-row:focus-within .fm-comp-delete-btn {
  opacity: 1;
}

.fm-comp-delete-btn:hover {
  color: #f39c9c;
  background: rgba(214, 69, 69, 0.16);
}

.fm-comp-sub {
  font-family: var(--fm-font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 10.5px;
  color: var(--fm-ink-subtle);
}

/* Center Cinema Stage */
.fm-stage-pane {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--fm-bg-void);
}

.fm-player-wrap {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}

/* Right Dock & Code Inspector (Single Scroll Owner: .fm-source-code-block) */
.fm-right-panel {
  width: 372px;
  flex-shrink: 0;
  background: var(--fm-bg-panel);
  border-left: 1px solid var(--fm-border);
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.fm-inspector {
  width: 320px;
  flex-shrink: 0;
  background: var(--fm-bg-panel);
  border-left: 1px solid var(--fm-border);
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.fm-inspector-body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.fm-spec-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 9px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
  border-radius: 4px;
  font-family: var(--fm-font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  color: var(--fm-ink-secondary);
  flex-shrink: 0;
}

.fm-kv-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
  border-radius: 4px;
  padding: 8px 10px;
  flex-shrink: 0;
}

.fm-kv-label {
  font-family: var(--fm-font-mono);
  font-size: 9.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--fm-ink-muted);
}

.fm-kv-val {
  font-family: var(--fm-font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 11.5px;
  color: var(--fm-ink);
  margin-top: 2px;
}

.fm-props-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.fm-source-code-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  min-height: 0;
}

.fm-source-code-wrap {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  border: 1px solid var(--fm-border);
  border-radius: 4px;
  background: var(--fm-bg-void);
  overflow: hidden;
}

.fm-source-code-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 9px;
  background: var(--fm-bg-surface);
  border-bottom: 1px solid var(--fm-border);
  flex-shrink: 0;
}

.fm-source-code-block {
  margin: 0;
  padding: 10px 12px;
  flex: 1;
  min-height: 0;
  overflow: auto;
  font-family: var(--fm-font-mono);
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--fm-ink);
  white-space: pre;
  tab-size: 2;
}

.fm-props-textarea {
  width: 100%;
  min-height: 180px;
  background: var(--fm-bg-surface);
  color: var(--fm-ink);
  border: 1px solid var(--fm-border-strong);
  border-radius: 4px;
  padding: 8px;
  font-family: var(--fm-font-mono);
  font-size: 11.5px;
  line-height: 1.45;
  outline: none;
}

.fm-error-box {
  background: rgba(214, 69, 69, 0.11);
  border: 1px solid rgba(214, 69, 69, 0.42);
  color: #f5b4b4;
  border-radius: 4px;
  padding: 7px 9px;
  font-size: 11.5px;
  font-family: var(--fm-font-mono);
  white-space: pre-wrap;
}

.fm-empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--fm-ink-muted);
  padding: 24px;
  text-align: center;
}

/* Right Dock Tabs */
.fm-tabs {
  display: flex;
  border-bottom: 1px solid var(--fm-border);
  background: var(--fm-bg-panel);
  flex-shrink: 0;
}

.fm-tab {
  flex: 1;
  padding: 9px 12px;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: var(--fm-ink-muted);
  font-family: var(--fm-font-mono);
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  cursor: pointer;
  transition: color 0.1s ease;
}

.fm-tab:hover {
  color: var(--fm-ink);
}

.fm-tab.active {
  color: var(--fm-ink);
  border-bottom-color: var(--fm-accent);
  background: var(--fm-bg-surface);
}

/* AI Chat Pane (Single Vertical Scroll Owner: .fm-chat-messages) */
.fm-chat-root {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.fm-chat-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--fm-border);
  background: var(--fm-bg-surface);
  flex-shrink: 0;
}

.fm-chat-provider-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--fm-font-mono);
  font-size: 10.5px;
  color: var(--fm-ink-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fm-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.fm-status-dot.ready {
  background: var(--fm-sage);
}

.fm-status-dot.missing {
  background: var(--fm-brass);
}

/* Compact 2-Column Non-Scrolling Settings Instrument Panel */
.fm-settings-box {
  padding: 9px 10px;
  background: var(--fm-bg-surface);
  border-bottom: 1px solid var(--fm-border-strong);
  display: flex;
  flex-direction: column;
  gap: 7px;
  flex-shrink: 0;
  overflow: visible;
}

.fm-settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.fm-settings-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.fm-settings-switches {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 5px;
  border-top: 1px solid var(--fm-border);
}

.fm-chat-messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.fm-chat-empty {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 2px;
}

.fm-prompt-chips {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.fm-prompt-chip {
  text-align: left;
  background: transparent;
  color: var(--fm-ink-secondary);
  border: 1px solid var(--fm-border);
  border-left: 2px solid var(--fm-border-strong);
  border-radius: 3px;
  padding: 6px 9px;
  font-family: var(--fm-font-sans);
  font-size: 11.5px;
  line-height: 1.35;
  cursor: pointer;
  transition: border-color 0.1s ease, background 0.1s ease, color 0.1s ease;
}

.fm-prompt-chip:hover:not(:disabled) {
  background: var(--fm-bg-surface);
  border-left-color: var(--fm-accent);
  color: var(--fm-ink);
}

/* Editorial Chat Log — No Bubble-Inside-Box Clutter */
.fm-chat-msg {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 2px 0 10px;
  border-bottom: 1px solid var(--fm-border);
}

.fm-chat-msg:last-child {
  border-bottom: none;
}

.fm-chat-msg.user {
  padding-left: 10px;
  border-left: 2px solid var(--fm-accent);
  border-bottom: none;
  padding-bottom: 2px;
}

.fm-chat-msg.assistant {
  background: transparent;
}

.fm-chat-msg-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--fm-font-mono);
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--fm-ink-subtle);
}

.fm-chat-msg-body {
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--fm-ink);
  white-space: pre-wrap;
}

.fm-chat-artifacts {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-top: 2px;
}

.fm-file-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.fm-file-pill {
  font-family: var(--fm-font-mono);
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 3px;
  background: var(--fm-bg-surface);
  color: var(--fm-ink-secondary);
  border: 1px solid var(--fm-border-strong);
}

.fm-file-pill.created {
  color: #8fd1a8;
  border-color: rgba(92, 168, 124, 0.4);
}

.fm-chat-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* Inline Code Preview — No Vertical Inner Scrollbar */
.fm-code-wrap {
  border: 1px solid var(--fm-border);
  border-radius: 4px;
  overflow: hidden;
  background: var(--fm-bg-void);
}

.fm-code-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px;
  background: var(--fm-bg-surface);
  font-family: var(--fm-font-mono);
  font-size: 10.5px;
  color: var(--fm-ink-muted);
  border-bottom: 1px solid var(--fm-border);
}

.fm-code-block {
  margin: 0;
  padding: 8px 10px;
  overflow-x: auto;
  overflow-y: hidden;
  font-family: var(--fm-font-mono);
  font-size: 11px;
  line-height: 1.45;
  color: var(--fm-ink-secondary);
}

.fm-disclosure-btn {
  width: 100%;
  background: var(--fm-bg-surface);
  color: var(--fm-ink-muted);
  border: none;
  border-top: 1px solid var(--fm-border);
  padding: 5px 8px;
  font-family: var(--fm-font-mono);
  font-size: 10.5px;
  cursor: pointer;
  text-align: center;
}

.fm-disclosure-btn:hover {
  color: var(--fm-ink);
  background: var(--fm-bg-elevated);
}

/* Unified Auto-Growing Composer */
.fm-chat-composer {
  padding: 9px 10px;
  border-top: 1px solid var(--fm-border);
  background: var(--fm-bg-panel);
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
}

.fm-chat-composer.dragging {
  background: var(--fm-accent-soft);
  border-top-color: var(--fm-accent);
}

.fm-attach-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.fm-attach-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border-strong);
  border-radius: 3px;
  padding: 2px 6px;
  font-size: 11px;
  color: var(--fm-ink);
}

.fm-attach-thumb {
  width: 18px;
  height: 18px;
  object-fit: cover;
  border-radius: 2px;
  flex-shrink: 0;
}

.fm-attach-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 1px 4px;
  border-radius: 2px;
  background: var(--fm-bg-control);
  color: var(--fm-brass);
  font-family: var(--fm-font-mono);
  font-size: 9px;
  font-weight: 700;
  flex-shrink: 0;
}

.fm-attach-name {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fm-attach-remove {
  background: transparent;
  border: none;
  color: var(--fm-ink-muted);
  cursor: pointer;
  padding: 0 3px;
  font-size: 14px;
  line-height: 1;
}

.fm-attach-remove:hover {
  color: #f5b4b4;
}

.fm-context-pill {
  font-family: var(--fm-font-mono);
  font-size: 10.5px;
  color: var(--fm-ink-subtle);
}

.fm-chat-input {
  width: 100%;
  resize: none;
  overflow-y: hidden;
  min-height: 52px;
  max-height: 140px;
  background: var(--fm-bg-surface);
  color: var(--fm-ink);
  border: 1px solid var(--fm-border-strong);
  border-radius: 4px;
  padding: 7px 9px;
  font-family: var(--fm-font-sans);
  font-size: 12.5px;
  line-height: 1.42;
  outline: none;
}

.fm-chat-input::placeholder {
  color: var(--fm-ink-subtle);
}

.fm-chat-input:focus {
  border-color: var(--fm-accent);
}

.fm-chat-submit-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* Bottom Scene Elements Signal Rail — Zero Vertical Scrollbars */
.fm-tray-root {
  flex-shrink: 0;
  background: var(--fm-bg-panel);
  border-top: 1px solid var(--fm-border);
  display: flex;
  flex-direction: column;
}

.fm-tray-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 12px;
  min-height: 36px;
  background: var(--fm-bg-surface);
  border-bottom: 1px solid var(--fm-border);
}

.fm-tray-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
  overflow: hidden;
}

.fm-tray-title {
  font-family: var(--fm-font-mono);
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--fm-ink-muted);
  white-space: nowrap;
}

.fm-tray-filters {
  display: flex;
  align-items: center;
  gap: 3px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.fm-tray-filters::-webkit-scrollbar {
  display: none;
}

.fm-filter-pill {
  background: transparent;
  color: var(--fm-ink-muted);
  border: 1px solid transparent;
  border-radius: 3px;
  padding: 2px 7px;
  font-family: var(--fm-font-mono);
  font-size: 10.5px;
  cursor: pointer;
  white-space: nowrap;
}

.fm-filter-pill:hover {
  color: var(--fm-ink);
  background: var(--fm-bg-control);
}

.fm-filter-pill.active {
  background: var(--fm-bg-control);
  color: var(--fm-ink);
  border-color: var(--fm-border-strong);
}

.fm-tray-search-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.fm-tray-search-input {
  width: 150px;
  background: var(--fm-bg-panel);
  color: var(--fm-ink);
  border: 1px solid var(--fm-border);
  border-radius: 4px;
  padding: 3px 22px 3px 7px;
  font-size: 11px;
  outline: none;
}

.fm-tray-search-input:focus {
  border-color: var(--fm-accent);
}

.fm-tray-search-clear {
  position: absolute;
  right: 4px;
  background: transparent;
  border: none;
  color: var(--fm-ink-muted);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  padding: 0 3px;
}

.fm-tray-search-clear:hover {
  color: var(--fm-ink);
}

/* Horizontal Filmstrip Track */
.fm-tray-list {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.fm-tray-list::-webkit-scrollbar {
  display: none;
}

.fm-tray-card {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border-strong);
  border-radius: 3px;
  padding: 4px 8px;
  color: var(--fm-ink-secondary);
  font-family: var(--fm-font-sans);
  font-size: 11.5px;
  cursor: pointer;
  max-width: 240px;
  transition: border-color 0.1s ease, background 0.1s ease, color 0.1s ease;
}

.fm-tray-card:hover,
.fm-tray-card.hovered {
  border-color: var(--fm-brass);
  background: var(--fm-bg-elevated);
  color: var(--fm-ink);
}

.fm-tray-card.selected {
  border-color: var(--fm-accent);
  background: var(--fm-accent-soft);
  color: var(--fm-ink);
}

.fm-cat-badge {
  font-family: var(--fm-font-mono);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.04em;
  padding: 1px 4px;
  border-radius: 2px;
  flex-shrink: 0;
}

.fm-cat-badge.cat-background { background: #22211d; color: #9c9689; }
.fm-cat-badge.cat-text { background: rgba(212, 155, 61, 0.18); color: #e8b966; }
.fm-cat-badge.cat-speech-bubble { background: rgba(224, 86, 56, 0.18); color: #f28f79; }
.fm-cat-badge.cat-character { background: rgba(92, 168, 124, 0.18); color: #84cfa3; }
.fm-cat-badge.cat-image { background: rgba(186, 148, 92, 0.2); color: #dec08f; }
.fm-cat-badge.cat-object { background: rgba(160, 152, 138, 0.2); color: #d1cbc0; }
.fm-cat-badge.cat-narration { background: rgba(212, 155, 61, 0.24); color: #f0c36d; }

.fm-color-dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  flex-shrink: 0;
}

.fm-tray-card-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.fm-tray-card-size {
  font-family: var(--fm-font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 10px;
  color: var(--fm-ink-muted);
  flex-shrink: 0;
}

.fm-tray-prompt-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  background: var(--fm-bg-surface);
  border-top: 1px solid var(--fm-border);
}

.fm-target-pill {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 3px;
  background: var(--fm-accent-soft);
  border: 1px solid var(--fm-accent-border);
  color: var(--fm-ink);
  font-size: 11px;
  max-width: 100%;
}

.fm-wy-handle {
  position: absolute;
  width: 8px;
  height: 8px;
  background: var(--fm-ink);
  border: 2px solid var(--fm-accent);
  border-radius: 1px;
  pointer-events: none;
}

.fm-wy-handle.tl { top: -4px; left: -4px; }
.fm-wy-handle.tr { top: -4px; right: -4px; }
.fm-wy-handle.bl { bottom: -4px; left: -4px; }
.fm-wy-handle.br { bottom: -4px; right: -4px; }

.fm-narration-panel {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 8px 12px;
  background: var(--fm-bg-surface);
  border-top: 1px solid var(--fm-border);
  overflow: visible;
}

.fm-narration-grid {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.fm-narration-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.fm-narration-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.fm-narration-result {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

/* Floating Stage Inspector Popovers */
.fm-text-popup {
  position: absolute;
  top: 12px;
  right: 14px;
  width: 316px;
  max-width: calc(100% - 28px);
  z-index: 10020;
  background: var(--fm-bg-panel);
  border: 1px solid var(--fm-border-strong);
  border-top: 2px solid var(--fm-accent);
  border-radius: 5px;
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.72);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.fm-narration-popup {
  width: 356px;
  border-top-color: var(--fm-brass);
}

.fm-narration-popup-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.fm-text-popup-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.fm-text-popup-textarea {
  width: 100%;
  resize: none;
  overflow-y: hidden;
  min-height: 54px;
  background: var(--fm-bg-surface);
  color: var(--fm-ink);
  border: 1px solid var(--fm-border-strong);
  border-radius: 4px;
  padding: 7px 8px;
  font-family: var(--fm-font-sans);
  font-size: 12.5px;
  line-height: 1.42;
  outline: none;
}

.fm-text-popup-textarea:focus {
  border-color: var(--fm-accent);
}

.fm-text-popup-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.fm-text-popup-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.fm-reset-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 4px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border-strong);
  border-left: 2px solid var(--fm-brass);
  font-size: 11.5px;
}

/* Modals */
.fm-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10050;
  background: rgba(6, 6, 5, 0.78);
  backdrop-filter: blur(3px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.fm-modal-card {
  width: 100%;
  max-width: 430px;
  background: var(--fm-bg-panel);
  border: 1px solid var(--fm-border-strong);
  border-radius: 6px;
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.82);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.fm-modal-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}

.fm-delete-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  margin-bottom: 6px;
  border-radius: 3px;
  background: rgba(214, 69, 69, 0.12);
  border: 1px solid rgba(214, 69, 69, 0.36);
  font-size: 11px;
  color: #f5c2c2;
}

.fm-progress-track {
  width: 100%;
  height: 5px;
  border-radius: 2px;
  background: var(--fm-bg-control);
  overflow: hidden;
}

.fm-progress-fill {
  height: 100%;
  border-radius: 2px;
  background: var(--fm-accent);
  transition: width 0.2s ease;
}

.fm-export-preview {
  width: 100%;
  max-height: 220px;
  border-radius: 4px;
  background: #000000;
  border: 1px solid var(--fm-border);
}

.fm-more-btn {
  width: 100%;
  margin-top: 6px;
  padding: 6px 8px;
  border-radius: 3px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
  color: var(--fm-ink-secondary);
  font-family: var(--fm-font-mono);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.fm-more-btn:hover {
  background: var(--fm-bg-elevated);
  border-color: var(--fm-border-strong);
  color: var(--fm-ink);
}

.fm-persisted-files {
  padding: 6px 10px;
  border-top: 1px solid var(--fm-border);
  background: var(--fm-bg-surface);
  flex-shrink: 0;
}

.fm-library-modal {
  max-width: 780px;
  max-height: 86vh;
}

.fm-library-filters {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.fm-library-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
  max-height: 46vh;
  padding-right: 4px;
}

.fm-library-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 11px;
  border-radius: 4px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
}

.fm-library-card.selected {
  border-color: var(--fm-accent);
  background: var(--fm-bg-elevated);
}

.fm-theme-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--fm-border);
  background: var(--fm-bg-surface);
}

.fm-theme-strict-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 500;
  color: var(--fm-ink-secondary);
  cursor: pointer;
  white-space: nowrap;
}

.fm-theme-strict-label input[type="checkbox"] {
  accent-color: var(--fm-accent);
}

.fm-theme-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: 3px;
  font-family: var(--fm-font-mono);
  font-size: 10px;
  font-weight: 600;
}

.fm-theme-pill.ok {
  background: var(--fm-sage-soft);
  border: 1px solid rgba(92, 168, 124, 0.38);
  color: #8fd1a8;
}

.fm-theme-pill.warn {
  background: var(--fm-brass-soft);
  border: 1px solid rgba(212, 155, 61, 0.42);
  color: #ecc478;
}

.fm-voice-picker-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.fm-voice-sample-audio {
  width: 100%;
  height: 30px;
  margin-top: 4px;
}

/* Clarifying Questions & Storyboard Cards — Inline, Zero Inner Scrollbar */
.fm-questions-card,
.fm-storyboard-card {
  margin-top: 4px;
  padding: 10px;
  border-radius: 4px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border-strong);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.fm-questions-head,
.fm-storyboard-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.fm-question-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 7px 8px;
  border-radius: 3px;
  background: var(--fm-bg-panel);
  border: 1px solid var(--fm-border);
}

.fm-question-text {
  font-size: 12px;
  font-weight: 600;
  color: var(--fm-ink);
  line-height: 1.35;
}

.fm-suggestion-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.fm-suggestion-chip {
  background: var(--fm-bg-elevated);
  color: var(--fm-ink-secondary);
  border: 1px solid var(--fm-border-strong);
  border-radius: 3px;
  padding: 2px 7px;
  font-size: 11px;
  cursor: pointer;
}

.fm-suggestion-chip:hover:not(:disabled) {
  background: var(--fm-bg-control);
  color: var(--fm-ink);
}

.fm-suggestion-chip.active {
  background: var(--fm-accent);
  border-color: var(--fm-accent);
  color: #ffffff;
}

.fm-storyboard-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--fm-ink);
}

.fm-storyboard-meta {
  font-family: var(--fm-font-mono);
  font-size: 10.5px;
  color: var(--fm-ink-muted);
}

.fm-storyboard-summary {
  font-size: 12px;
  color: var(--fm-ink-secondary);
  line-height: 1.42;
}

.fm-storyboard-scenes {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow: visible;
}

.fm-storyboard-scene {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 7px 9px;
  border-radius: 3px;
  background: var(--fm-bg-panel);
  border: 1px solid var(--fm-border);
  border-left: 2px solid var(--fm-brass);
}

.fm-storyboard-scene-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--fm-ink);
}

.fm-storyboard-field {
  font-size: 11.5px;
  color: var(--fm-ink-secondary);
  line-height: 1.38;
}

.fm-storyboard-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 2px;
}

.fm-storyboard-modal {
  max-width: 780px;
  max-height: 92vh;
  overflow-y: auto;
}

.fm-storyboard-modal-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: visible;
}

.fm-wizard-rail {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
  border-radius: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.fm-wizard-rail::-webkit-scrollbar {
  display: none;
}

.fm-wizard-step {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 9px;
  border-radius: 3px;
  border: 1px solid var(--fm-border);
  background: var(--fm-bg-panel);
  color: var(--fm-text-dim);
  font-size: 11.5px;
  cursor: pointer;
  transition: border-color 120ms, background 120ms, color 120ms;
}

.fm-wizard-step:hover:not(:disabled) {
  color: var(--fm-text);
  border-color: var(--fm-border-strong);
}

.fm-wizard-step.active {
  border-color: var(--fm-vermilion);
  background: var(--fm-vermilion-soft);
  color: var(--fm-text);
}

.fm-wizard-step:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.fm-wizard-step-num {
  font-family: var(--fm-font-mono);
  font-size: 10.5px;
  color: var(--fm-brass);
  font-weight: 600;
}

.fm-wizard-step.active .fm-wizard-step-num {
  color: var(--fm-vermilion);
}

.fm-wizard-step-label {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.fm-wizard-add-btn {
  flex-shrink: 0;
  border: 1px dashed var(--fm-border-strong);
  background: transparent;
  color: var(--fm-text-dim);
  padding: 5px 10px;
  border-radius: 3px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 120ms, color 120ms;
}

.fm-wizard-add-btn:hover:not(:disabled) {
  border-color: var(--fm-brass);
  color: var(--fm-brass);
}

.fm-wizard-add-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.fm-wizard-overview-scenes {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.fm-wizard-scene-chip {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 9px;
  border-radius: 3px;
  border: 1px solid var(--fm-border);
  background: var(--fm-bg-panel);
  color: var(--fm-text-dim);
  font-size: 11.5px;
  cursor: pointer;
  transition: border-color 120ms, color 120ms;
}

.fm-wizard-scene-chip:hover:not(:disabled) {
  color: var(--fm-text);
  border-color: var(--fm-border-strong);
}

.fm-wizard-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 8px;
  border-top: 1px solid var(--fm-border);
}

.fm-wizard-nav {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fm-storyboard-overview-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.fm-storyboard-scene-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 4px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
  border-left: 2px solid var(--fm-brass);
}

.fm-storyboard-scene-top-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.fm-storyboard-two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

/* User Management & Auth Gate (Warm Anodized Studio) */
.fm-auth-shell {
  width: 100%;
  height: 100%;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: radial-gradient(circle at 50% 25%, #171714 0%, var(--fm-bg-base) 70%);
}

.fm-auth-card {
  width: 100%;
  max-width: 420px;
  background: var(--fm-bg-panel);
  border: 1px solid var(--fm-border-strong);
  border-radius: 4px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
}

.fm-auth-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--fm-border);
}

.fm-auth-hint {
  font-size: 12px;
  line-height: 1.45;
  color: var(--fm-text-dim);
}

.fm-auth-tabs {
  display: flex;
  gap: 4px;
  padding: 3px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
  border-radius: 4px;
}

.fm-tab-btn {
  flex: 1;
  padding: 6px 10px;
  border-radius: 3px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--fm-text-dim);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.fm-tab-btn.active {
  background: var(--fm-bg-elevated);
  border-color: var(--fm-border-strong);
  color: var(--fm-text);
}

.fm-user-menu-anchor {
  position: relative;
}

.fm-user-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 8px 0 4px;
  border-radius: 3px;
  border: 1px solid var(--fm-border);
  background: var(--fm-bg-surface);
  color: var(--fm-text);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.fm-user-pill:hover {
  border-color: var(--fm-border-strong);
}

.fm-user-avatar {
  width: 20px;
  height: 20px;
  border-radius: 3px;
  background: var(--fm-vermilion-soft);
  border: 1px solid var(--fm-vermilion);
  color: var(--fm-text);
  font-family: var(--fm-font-mono);
  font-size: 10px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.fm-user-pill-name {
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fm-user-admin-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--fm-brass);
}

.fm-user-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  min-width: 200px;
  background: var(--fm-bg-panel);
  border: 1px solid var(--fm-border-strong);
  border-radius: 4px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  z-index: 60;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55);
}

.fm-user-menu-header {
  display: flex;
  flex-direction: column;
  padding: 6px 8px;
  border-bottom: 1px solid var(--fm-border);
  margin-bottom: 4px;
}

.fm-user-menu-item {
  text-align: left;
  background: transparent;
  border: 1px solid transparent;
  color: var(--fm-text);
  padding: 6px 8px;
  border-radius: 3px;
  font-size: 12px;
  cursor: pointer;
}

.fm-user-menu-item:hover {
  background: var(--fm-bg-elevated);
}

.fm-user-menu-item.danger {
  color: #fca5a5;
}

.fm-user-menu-sep {
  height: 1px;
  background: var(--fm-border);
  margin: 4px 0;
}

.fm-admin-modal {
  max-width: 560px;
  max-height: 88vh;
  overflow: hidden;
}

.fm-admin-modal-wide {
  max-width: 780px;
}

.fm-admin-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.fm-admin-signup-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--fm-text-dim);
  cursor: pointer;
}

.fm-admin-list,
.fm-audit-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 44vh;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 4px;
}

.fm-admin-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
}

.fm-audit-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 4px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
}

.fm-audit-action {
  font-family: var(--fm-font-mono);
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 3px;
  background: var(--fm-bg-elevated);
  border: 1px solid var(--fm-border-strong);
  color: var(--fm-brass);
  flex-shrink: 0;
}

.fm-role-badge,
.fm-status-badge {
  font-family: var(--fm-font-mono);
  font-size: 10.5px;
  text-transform: uppercase;
  padding: 1px 6px;
  border-radius: 3px;
  border: 1px solid var(--fm-border-strong);
}

.fm-role-badge.admin {
  color: var(--fm-brass);
  border-color: rgba(212, 155, 61, 0.45);
  background: rgba(212, 155, 61, 0.12);
}

.fm-role-badge.member {
  color: var(--fm-text-dim);
  background: var(--fm-bg-elevated);
}

.fm-status-badge.active {
  color: var(--fm-sage);
  border-color: rgba(92, 168, 124, 0.45);
  background: rgba(92, 168, 124, 0.12);
}

.fm-status-badge.disabled {
  color: #fca5a5;
  border-color: rgba(239, 68, 68, 0.4);
  background: rgba(239, 68, 68, 0.12);
}

.fm-inline-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-brass);
}

.fm-notice-ok {
  font-size: 12px;
  padding: 7px 10px;
  border-radius: 4px;
  color: var(--fm-sage);
  background: rgba(92, 168, 124, 0.1);
  border: 1px solid rgba(92, 168, 124, 0.35);
}

/* Bottom Dock Switcher + Unified Timeline Editor */
.fm-dock-tabs {
  flex-shrink: 0;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 10px;
  background: var(--fm-bg-base);
  border-top: 1px solid var(--fm-border);
  gap: 8px;
}

.fm-tl-wrap {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px 10px 8px;
  background: var(--fm-bg-panel);
  border-top: 1px solid var(--fm-border);
}

.fm-tl-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.fm-tl-toolbar-group {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.fm-tl-freeze-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding-left: 2px;
}

.fm-tl-mini-input {
  width: 54px;
  background: var(--fm-bg-surface);
  color: var(--fm-text);
  border: 1px solid var(--fm-border);
  border-radius: 3px;
  padding: 2px 5px;
  font-family: var(--fm-font-mono);
  font-size: 11px;
  text-align: right;
}

.fm-tl-picker-popover {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 0;
  min-width: 240px;
  max-height: 240px;
  overflow-y: auto;
  background: var(--fm-bg-panel);
  border: 1px solid var(--fm-border-strong);
  border-radius: 4px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  z-index: 60;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55);
}

.fm-tl-track {
  position: relative;
  display: flex;
  align-items: stretch;
  gap: 3px;
  min-height: 54px;
  padding: 6px 4px;
  background: var(--fm-bg-base);
  border: 1px solid var(--fm-border);
  border-radius: 4px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
  scrollbar-color: #35332c transparent;
  cursor: pointer;
}

.fm-tl-track::-webkit-scrollbar {
  height: 5px;
}

.fm-tl-track::-webkit-scrollbar-thumb {
  background: #35332c;
  border-radius: 3px;
}

.fm-tl-range {
  position: absolute;
  top: 0;
  bottom: 0;
  background: rgba(212, 155, 61, 0.16);
  border-left: 2px solid var(--fm-brass);
  border-right: 2px solid var(--fm-brass);
  pointer-events: none;
  z-index: 2;
}

.fm-tl-playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--fm-vermilion);
  pointer-events: none;
  z-index: 3;
}

.fm-tl-clip {
  position: relative;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 3px;
  padding: 5px 8px;
  border-radius: 3px;
  border: 1px solid var(--fm-border-strong);
  background: var(--fm-bg-surface);
  color: var(--fm-text);
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  z-index: 1;
}

.fm-tl-clip.freeze {
  border-style: dashed;
  border-color: var(--fm-brass);
  background: rgba(212, 155, 61, 0.08);
}

.fm-tl-clip.selected {
  border-color: var(--fm-vermilion);
  background: var(--fm-vermilion-soft);
}

.fm-tl-clip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.fm-tl-clip-title {
  font-size: 11px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fm-tl-clip-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  font-family: var(--fm-font-mono);
  font-size: 10px;
  color: var(--fm-text-dim);
}

/* Background Task Toast Notifications */
.fm-toast-stack {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 1200;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 360px;
  pointer-events: none;
}

.fm-toast {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--fm-bg-elevated);
  border: 1px solid var(--fm-border-strong);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  color: var(--fm-ink);
  font-size: 12px;
}

.fm-toast-success {
  border-left: 3px solid #10b981;
}

.fm-toast-error {
  border-left: 3px solid var(--fm-danger);
}

.fm-toast-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.fm-toast-success .fm-toast-dot {
  background: #10b981;
}

.fm-toast-error .fm-toast-dot {
  background: var(--fm-danger);
}

.fm-toast-body {
  flex: 1;
  min-width: 0;
}

.fm-toast-title {
  font-weight: 700;
  font-size: 12px;
  line-height: 1.3;
}

.fm-toast-detail {
  color: var(--fm-ink-muted);
  font-size: 11px;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fm-toast-action {
  padding: 3px 8px;
  font-size: 11px;
  flex-shrink: 0;
}

.fm-toast-close {
  background: transparent;
  border: none;
  color: var(--fm-ink-muted);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  padding: 2px 4px;
  flex-shrink: 0;
}

.fm-toast-close:hover {
  color: var(--fm-ink);
}

/* Header Help Button & Help Manual Modal */
.fm-help-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 999px;
  font-weight: 700;
  font-size: 13px;
}

.fm-help-modal-card {
  width: min(1040px, 94vw);
  height: min(86vh, 860px);
  max-width: 1040px;
  padding: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.fm-help-modal-header {
  padding: 12px 16px;
  border-bottom: 1px solid var(--fm-border);
  background: var(--fm-bg-surface);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
}

.fm-help-modal-body {
  flex: 1;
  min-height: 0;
  background: #ffffff;
  display: flex;
}

.fm-help-iframe {
  width: 100%;
  height: 100%;
  border: none;
  display: block;
}

.fm-admin-managed-note {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 8px 10px;
  border-radius: 5px;
  border: 1px solid var(--fm-border-strong);
  background: var(--fm-bg-panel);
  font-size: 11.5px;
  color: var(--fm-text);
}

.fm-admin-save-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 4px;
}

.fm-tl-badge {
  padding: 0 4px;
  border-radius: 2px;
  background: var(--fm-bg-elevated);
  border: 1px solid var(--fm-border);
  color: var(--fm-brass);
}

.fm-tl-transition-pill {
  align-self: flex-start;
  font-family: var(--fm-font-mono);
  font-size: 9.5px;
  padding: 0 4px;
  border-radius: 2px;
  background: rgba(212, 155, 61, 0.16);
  color: var(--fm-brass);
}

.fm-tl-inspector {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 5px 8px;
  background: var(--fm-bg-surface);
  border: 1px solid var(--fm-border);
  border-radius: 4px;
}

.fm-tl-inspector-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
`;
