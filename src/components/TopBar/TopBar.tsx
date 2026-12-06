import { useEffect, useRef, useState, useCallback } from 'react';
import { useAppStore } from '../../state/appState';
import { useTheme } from '../../hooks/useTheme';
import { exportDocumentAsHtml, getRenderedHtml, printCurrentDocument } from '../../utils/exportHtml';
import type { RecentFile, Bookmark } from '../../types';

export function TopBar() {
  const {
    toggleSidebar,
    setShowSearch,
    toggleOutline,
    viewMode,
    setViewMode,
    recentFiles,
    bookmarks,
    tabs,
    activeTabId,
    openTab,
    goBack,
    goForward,
    navIndex,
    navStack,
    zoomIn,
    zoomOut,
    resetZoom,
    fontScale,
    toggleBookmark,
    showToast,
    setShowCommandPalette,
  } = useAppStore();
  const { theme, cycleTheme } = useTheme();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const historyRef = useRef<HTMLDivElement>(null);
  const bookmarksRef = useRef<HTMLDivElement>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const isBookmarked = Boolean(
    activeTab && bookmarks.some((b) => b.path === activeTab.document.path)
  );
  const canGoBack = navIndex > 0;
  const canGoForward = navIndex < navStack.length - 1;

  const themeIcon = theme === 'dark' ? '🌙' : theme === 'light' ? '☀️' : '💻';
  const themeLabel = theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'System';

  // Close dropdowns on outside click or Escape
  useEffect(() => {
    if (!historyOpen && !bookmarksOpen) return;

    const handlePointer = (e: MouseEvent) => {
      if (historyRef.current && !historyRef.current.contains(e.target as Node)) {
        setHistoryOpen(false);
      }
      if (bookmarksRef.current && !bookmarksRef.current.contains(e.target as Node)) {
        setBookmarksOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHistoryOpen(false);
        setBookmarksOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [historyOpen, bookmarksOpen]);

  // Command palette hooks into these UI surfaces via window events
  useEffect(() => {
    const onHistory = () => setHistoryOpen((o) => !o);
    const onBookmarks = () => setBookmarksOpen((o) => !o);
    window.addEventListener('mb:show-history', onHistory);
    window.addEventListener('mb:show-bookmarks', onBookmarks);
    return () => {
      window.removeEventListener('mb:show-history', onHistory);
      window.removeEventListener('mb:show-bookmarks', onBookmarks);
    };
  }, []);

  const openHistoryEntry = useCallback(
    (entry: RecentFile) => {
      if (!entry.content) return;
      openTab({
        id: `history-${entry.path}`,
        document: {
          id: `history-${entry.path}`,
          name: entry.name,
          path: entry.path,
          content: entry.content,
        },
        scrollPosition: 0,
      });
      setViewMode('read');
      setHistoryOpen(false);
    },
    [openTab, setViewMode]
  );

  const openBookmark = useCallback(
    (entry: Bookmark) => {
      setBookmarksOpen(false);
      if (!useAppStore.getState().openByPath(entry.path)) {
        if (entry.content) {
          openTab({
            id: `bookmark-${entry.path}`,
            document: {
              id: `bookmark-${entry.path}`,
              name: entry.name,
              path: entry.path,
              content: entry.content,
            },
            scrollPosition: 0,
          });
        } else {
          showToast('File contents not available for this bookmark');
        }
      }
    },
    [openTab, showToast]
  );

  const handleExport = useCallback(() => {
    if (!activeTab) return;
    const html = getRenderedHtml();
    if (!html) {
      showToast('Open the file in reading mode to export');
      return;
    }
    void exportDocumentAsHtml(activeTab.document.name, html)
      .then(() => showToast('Exported as HTML'))
      .catch(() => showToast('Export failed'));
  }, [activeTab, showToast]);

  const handleBookmarkToggle = useCallback(() => {
    if (!activeTab) return;
    const added = toggleBookmark({
      name: activeTab.document.name,
      path: activeTab.document.path,
      content: activeTab.document.content,
    });
    showToast(added ? 'Bookmarked' : 'Bookmark removed');
  }, [activeTab, toggleBookmark, showToast]);

  const viewable = recentFiles.filter((f) => f.content);
  const cycleViewMode = () => {
    const modes: Array<'read' | 'edit' | 'split'> = ['read', 'edit', 'split'];
    const next = modes[(modes.indexOf(viewMode) + 1) % modes.length];
    setViewMode(next);
  };
  const modeLabel = viewMode === 'read' ? 'Reading' : viewMode === 'edit' ? 'Editing' : 'Split';

  return (
    <div className="topbar">
      <div className="topbar-left">
        <button
          className="topbar-button"
          onClick={toggleSidebar}
          aria-label="Toggle sidebar"
          title="Toggle sidebar (Ctrl+B)"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <line x1="9" y1="3" x2="9" y2="21" />
          </svg>
        </button>
        <span className="topbar-title">Markdown Browser</span>

        <div className="nav-buttons">
          <button
            className="topbar-button"
            onClick={goBack}
            disabled={!canGoBack}
            aria-label="Navigate back"
            title="Back (Alt+←)"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            className="topbar-button"
            onClick={goForward}
            disabled={!canGoForward}
            aria-label="Navigate forward"
            title="Forward (Alt+→)"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>

        <div className="history-container" ref={historyRef}>
          <button
            className="topbar-button"
            onClick={() => setHistoryOpen((o) => !o)}
            aria-label="View history"
            aria-expanded={historyOpen}
            title="Recently viewed files"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </button>

          {historyOpen && (
            <div className="history-dropdown" role="menu">
              <div className="history-header">Recently viewed</div>
              {viewable.length === 0 ? (
                <div className="history-empty">
                  Files you open will appear here.
                </div>
              ) : (
                viewable.map((entry) => (
                  <button
                    key={entry.path}
                    className="history-item"
                    role="menuitem"
                    onClick={() => openHistoryEntry(entry)}
                    title={entry.path}
                  >
                    <svg className="history-item-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                    <span className="history-item-name">{entry.name}</span>
                    <span className="history-item-time">
                      {formatRelativeTime(entry.lastOpened)}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="history-container" ref={bookmarksRef}>
          <button
            className={`topbar-button ${bookmarksOpen ? 'active' : ''}`}
            onClick={() => setBookmarksOpen((o) => !o)}
            aria-label="Bookmarks"
            aria-expanded={bookmarksOpen}
            title="Bookmarks"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill={bookmarksOpen ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          </button>

          {bookmarksOpen && (
            <div className="history-dropdown" role="menu">
              <div className="history-header">Bookmarks</div>
              {bookmarks.length === 0 ? (
                <div className="history-empty">
                  Star the active file to bookmark it.
                </div>
              ) : (
                bookmarks.map((entry) => (
                  <div key={entry.path} className="history-item-row">
                    <button
                      className="history-item"
                      role="menuitem"
                      onClick={() => openBookmark(entry)}
                      title={entry.path}
                    >
                      <svg className="history-item-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.5">
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                      </svg>
                      <span className="history-item-name">{entry.name}</span>
                      <span className="history-item-time">
                        {formatRelativeTime(entry.addedAt)}
                      </span>
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <div className="topbar-right">
        {activeTab && (
          <>
            <button
              className="topbar-button"
              onClick={handleBookmarkToggle}
              aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark this file'}
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark this file'}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill={isBookmarked ? 'var(--primary)' : 'none'} stroke={isBookmarked ? 'var(--primary)' : 'currentColor'} strokeWidth="2">
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
              </svg>
            </button>

            <button
              className="topbar-button"
              onClick={cycleViewMode}
              aria-label={`View mode: ${modeLabel}`}
              title={`View: ${modeLabel} (click to cycle)`}
            >
              {viewMode === 'read' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              ) : viewMode === 'edit' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <line x1="12" y1="3" x2="12" y2="21" />
                </svg>
              )}
            </button>

            <button
              className="topbar-button"
              onClick={handleExport}
              aria-label="Export as HTML"
              title="Export as HTML"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
            </button>

            <button
              className="topbar-button"
              onClick={printCurrentDocument}
              aria-label="Print / PDF"
              title="Print / Save as PDF"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="6 9 6 2 18 2 18 9" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="8" />
              </svg>
            </button>
          </>
        )}

        <div className="zoom-controls" title="Zoom">
          <button className="topbar-button" onClick={zoomOut} aria-label="Zoom out" title="Zoom out (Ctrl+-)">
            <span style={{ fontSize: '14px' }}>A−</span>
          </button>
          <button className="topbar-button zoom-reset" onClick={resetZoom} aria-label="Reset zoom" title="Reset zoom (Ctrl+0)">
            {Math.round(fontScale * 100)}%
          </button>
          <button className="topbar-button" onClick={zoomIn} aria-label="Zoom in" title="Zoom in (Ctrl+=)">
            <span style={{ fontSize: '16px' }}>A+</span>
          </button>
        </div>

        <button
          className="topbar-button"
          onClick={() => useAppStore.getState().setShowQuickSwitcher(true)}
          aria-label="Quick switcher"
          title="Go to file (Ctrl+P)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </button>

        <button
          className="topbar-button"
          onClick={() => setShowSearch(true)}
          aria-label="Search content"
          title="Search in files (Ctrl+Shift+F)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
            <line x1="11" y1="8" x2="11" y2="14" />
            <line x1="8" y1="11" x2="14" y2="11" />
          </svg>
        </button>

        <button
          className="topbar-button"
          onClick={() => setShowCommandPalette(true)}
          aria-label="Command palette"
          title="Command palette (Ctrl+K)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="4 17 10 11 4 5" />
            <line x1="12" y1="19" x2="20" y2="19" />
          </svg>
        </button>

        <button
          className="topbar-button"
          onClick={toggleOutline}
          aria-label="Toggle outline"
          title="Toggle document outline"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="8" y1="6" x2="21" y2="6" />
            <line x1="8" y1="12" x2="21" y2="12" />
            <line x1="8" y1="18" x2="21" y2="18" />
            <line x1="3" y1="6" x2="3.01" y2="6" />
            <line x1="3" y1="12" x2="3.01" y2="12" />
            <line x1="3" y1="18" x2="3.01" y2="18" />
          </svg>
        </button>

        <button
          className="topbar-button"
          onClick={cycleTheme}
          aria-label={`Theme: ${themeLabel}`}
          title={`Theme: ${themeLabel}`}
        >
          <span style={{ fontSize: '16px' }}>{themeIcon}</span>
        </button>
      </div>
    </div>
  );
}

function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}
