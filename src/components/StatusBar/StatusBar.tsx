import { memo, useMemo } from 'react';
import { useAppStore } from '../../state/appState';

export const StatusBar = memo(function StatusBar() {
  const tabs = useAppStore((s) => s.tabs);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const workspace = useAppStore((s) => s.workspace);
  const workspaceName = useAppStore((s) => s.workspaceName);
  const viewMode = useAppStore((s) => s.viewMode);
  const fontScale = useAppStore((s) => s.fontScale);
  const autoSave = useAppStore((s) => s.autoSave);

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const isDirty = Boolean(activeTab?.dirty);

  const { words, readMinutes } = useMemo(() => {
    if (!activeTab) return { words: 0, readMinutes: 0 };
    const text = activeTab.document.content;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const readMinutes = Math.max(1, Math.round(words / 200));
    return { words, readMinutes };
  }, [activeTab?.document.content]);

  return (
    <div className="statusbar">
      <div className="statusbar-left">
        {workspaceName && (
          <span className="statusbar-item">
            {workspace === 'folder' ? '📁' : '📄'} {workspaceName}
          </span>
        )}
        {activeTab && (
          <span className="statusbar-item" title={viewMode === 'edit' ? 'Editing' : viewMode === 'split' ? 'Split view' : 'Reading'}>
            {viewMode === 'edit' ? '✏️ editing' : viewMode === 'split' ? '◫ split' : '👁 reading'}
          </span>
        )}
        {autoSave && activeTab && (
          <span className="statusbar-item" title="Auto-save is on">
            ⚡ auto-save
          </span>
        )}
      </div>
      <div className="statusbar-right">
        {activeTab && (
          <>
            <span className="statusbar-item" title="Word count and reading time">
              {words} words · {readMinutes} min read
            </span>
            <span className="statusbar-item">
              {activeTab.document.name}
              {isDirty && (
                <span className="statusbar-dirty" title="Unsaved changes — Ctrl+S to save">
                  ● unsaved
                </span>
              )}
            </span>
            <span className="statusbar-item" title="Zoom level">
              {Math.round(fontScale * 100)}%
            </span>
          </>
        )}
        <span className="statusbar-item">
          {tabs.length} tab{tabs.length !== 1 ? 's' : ''}
        </span>
      </div>
    </div>
  );
});
