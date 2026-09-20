interface DropOverlayProps {
  /** True while files are being dragged over the window */
  visible: boolean;
  /** Transient feedback message (e.g. unsupported file type) */
  notice: string | null;
}

export function DropOverlay({ visible, notice }: DropOverlayProps) {
  if (!visible && !notice) return null;
  return (
    <div className="drop-overlay" aria-hidden={!visible || undefined}>
      {visible && (
        <div className="drop-overlay-box">
          <div className="drop-overlay-icon">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </div>
          <div className="drop-overlay-title">Drop to open</div>
          <div className="drop-overlay-text">
            Markdown files (.md, .markdown) open as new tabs
          </div>
        </div>
      )}
      {notice && <div className="drop-overlay-notice">{notice}</div>}
    </div>
  );
}
