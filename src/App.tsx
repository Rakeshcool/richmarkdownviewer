import { useEffect, useCallback } from 'react';
import { useAppStore } from './state/appState';
import { TopBar } from './components/TopBar/TopBar';
import { Sidebar } from './components/Sidebar/Sidebar';
import { TabBar } from './components/TabBar/TabBar';
import { Breadcrumbs } from './components/Breadcrumbs/Breadcrumbs';
import { StatusBar } from './components/StatusBar/StatusBar';
import { Search } from './components/Search/Search';
import { DocumentOutline } from './components/DocumentOutline/DocumentOutline';
import { QuickSwitcher } from './components/QuickSwitcher/QuickSwitcher';
import { CommandPalette } from './components/CommandPalette/CommandPalette';
import { ChatRenderer } from './markdown/ChatRenderer';
import { MarkdownEditor } from './components/MarkdownEditor/MarkdownEditor';
import { DropOverlay } from './components/DropOverlay/DropOverlay';
import { useWorkspace } from './hooks/useWorkspace';
import { useTheme } from './hooks/useTheme';
import { useSearch } from './hooks/useSearch';
import { useFileDrop } from './hooks/useFileDrop';
import { useFileWatcher } from './hooks/useFileWatcher';
import { useStartupRestore } from './hooks/useStartupRestore';
import './styles/global.css';
import './styles/layout.css';

function App() {
  const {
    tabs,
    activeTabId,
    sidebarExpanded,
    showOutline,
    showMobileSidebar,
    setShowMobileSidebar,
    toggleSidebar,
    viewMode,
    fontScale,
    toast,
    goBack,
    goForward,
    zoomIn,
    zoomOut,
    resetZoom,
    setTheme,
  } = useAppStore();

  const { handleOpenFile, handleOpenFolder, handleNewFile } = useWorkspace();
  const { isDragging, notice } = useFileDrop();
  useTheme();
  useSearch();
  useFileWatcher();
  useStartupRestore();

  const activeTab = tabs.find((t) => t.id === activeTabId);

  // Palette/sidebar event wiring
  useEffect(() => {
    const onOpenFile = () => void handleOpenFile();
    const onOpenFolder = () => void handleOpenFolder();
    const onNewFile = () => void handleNewFile();
    const onCycleTheme = () => {
      const modes: Array<'light' | 'dark' | 'system'> = ['light', 'dark', 'system'];
      const current = useAppStore.getState().theme.mode;
      const next = modes[(modes.indexOf(current) + 1) % modes.length];
      setTheme({ mode: next });
    };
    window.addEventListener('mb:open-file', onOpenFile);
    window.addEventListener('mb:open-folder', onOpenFolder);
    window.addEventListener('mb:new-file', onNewFile);
    window.addEventListener('mb:cycle-theme', onCycleTheme);
    return () => {
      window.removeEventListener('mb:open-file', onOpenFile);
      window.removeEventListener('mb:open-folder', onOpenFolder);
      window.removeEventListener('mb:new-file', onNewFile);
      window.removeEventListener('mb:cycle-theme', onCycleTheme);
    };
  }, [handleOpenFile, handleOpenFolder, handleNewFile, setTheme]);

  // Keyboard shortcuts
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      // Ctrl/Cmd + O - Open file
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenFile();
      }
      // Ctrl/Cmd + Shift + O - Open folder
      if (mod && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenFolder();
      }
      // Ctrl/Cmd + B - Toggle sidebar
      if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
      }
      // Ctrl/Cmd + S - Save current file
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void useAppStore.getState().saveActiveTab().then((ok) => {
          if (ok) useAppStore.getState().showToast('Saved');
        });
      }
      // Ctrl/Cmd + N - New file
      if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void handleNewFile();
      }
      // Ctrl/Cmd + = / + - Zoom in
      if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        zoomIn();
      }
      // Ctrl/Cmd + - Zoom out
      if (mod && e.key === '-') {
        e.preventDefault();
        zoomOut();
      }
      // Ctrl/Cmd + 0 - Reset zoom
      if (mod && e.key === '0') {
        e.preventDefault();
        resetZoom();
      }
      // Alt + Left/Right - Back/Forward
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      }
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goForward();
      }
      // Escape - Close dialogs
      if (e.key === 'Escape') {
        setShowMobileSidebar(false);
      }
    },
    [
      handleOpenFile,
      handleOpenFolder,
      handleNewFile,
      toggleSidebar,
      setShowMobileSidebar,
      goBack,
      goForward,
      zoomIn,
      zoomOut,
      resetZoom,
    ]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const renderDocument = () => {
    if (!activeTab) {
      return (
        <div className="empty-state">
          <div className="empty-state-icon">📄</div>
          <div className="empty-state-title">No file open</div>
          <div className="empty-state-text">
            Open a Markdown file or folder, or drop .md files anywhere in this window
          </div>
          <div className="empty-state-actions">
            <button className="empty-state-button primary" onClick={handleOpenFile}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="12" y1="18" x2="12" y2="12" />
                <line x1="9" y1="15" x2="15" y2="15" />
              </svg>
              Open File
            </button>
            <button className="empty-state-button" onClick={handleOpenFolder}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                <line x1="12" y1="11" x2="12" y2="17" />
                <line x1="9" y1="14" x2="15" y2="14" />
              </svg>
              Open Folder
            </button>
          </div>
        </div>
      );
    }

    if (viewMode === 'edit') {
      return (
        <MarkdownEditor
          tabId={activeTab.id}
          content={activeTab.document.content}
          name={activeTab.document.name}
        />
      );
    }

    if (viewMode === 'split') {
      return (
        <div className="split-view">
          <div className="split-pane editor-pane">
            <MarkdownEditor
              tabId={activeTab.id}
              content={activeTab.document.content}
              name={activeTab.document.name}
            />
          </div>
          <div className="split-divider" />
          <div className="split-pane preview-pane">
            <div className="markdown-content-inner">
              <ChatRenderer content={activeTab.document.content} />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="markdown-content-inner">
        <ChatRenderer content={activeTab.document.content} />
      </div>
    );
  };

  return (
    <div className="app-layout">
      <TopBar />

      <div className="main-layout">
        {sidebarExpanded && (
          <>
            <Sidebar />
            {showMobileSidebar && (
              <div
                className="sidebar-overlay"
                onClick={() => setShowMobileSidebar(false)}
              />
            )}
          </>
        )}

        <div className="content-area">
          <TabBar />
          <Breadcrumbs />

          <div className="markdown-content" style={{ zoom: fontScale }}>
            {renderDocument()}
          </div>
        </div>

        {showOutline && activeTab && <DocumentOutline />}
      </div>

      <StatusBar />
      <Search />
      <QuickSwitcher />
      <CommandPalette />
      <DropOverlay visible={isDragging} notice={notice} />
      {toast && <div className="toast-notification">{toast}</div>}
    </div>
  );
}

export default App;
