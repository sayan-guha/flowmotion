import { useEffect, useRef } from 'react';

export interface HelpManualModalProps {
  apiBase?: string;
  onClose: () => void;
}

/**
 * Persistent modal dialog presenting the Flowmotion HTML Help Manual with
 * annotated screenshots, printable layout support, and new-tab opening.
 */
export function HelpManualModal({ apiBase = '', onClose }: HelpManualModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const manualUrl = `${apiBase}/__flowmotion/docs/Flowmotion_Help_Manual.html`;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handlePrint = () => {
    try {
      iframeRef.current?.contentWindow?.focus();
      iframeRef.current?.contentWindow?.print();
    } catch {
      window.open(manualUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="fm-modal-backdrop">
      <div
        className="fm-modal-card fm-help-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Flowmotion Help Manual"
      >
        <div className="fm-modal-header fm-help-modal-header">
          <div>
            <h2 className="fm-modal-title">Flowmotion Help Manual</h2>
            <span className="fm-comp-sub">
              Complete guide to Studio tools, AI generation, narration, timeline editing &amp; export
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="fm-btn"
              onClick={handlePrint}
              title="Print or save the manual as PDF"
            >
              Print / PDF
            </button>
            <a
              className="fm-btn"
              href={manualUrl}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
              title="Open help manual in a dedicated browser tab"
            >
              Open in New Tab
            </a>
            <button
              type="button"
              className="fm-btn"
              aria-label="Close help manual"
              onClick={onClose}
              title="Close help manual (Escape)"
            >
              ×
            </button>
          </div>
        </div>

        <div className="fm-help-modal-body">
          <iframe
            ref={iframeRef}
            src={manualUrl}
            title="Flowmotion Help Manual"
            className="fm-help-iframe"
          />
        </div>
      </div>
    </div>
  );
}
