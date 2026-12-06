import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useAppStore } from '../../state/appState';
import { fuzzyFilter } from '../../utils/fuzzyMatch';
import {
  exportDocumentAsHtml,
  getRenderedHtml,
  printCurrentDocument,
} from '../../utils/exportHtml';

interface Command {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

/** Command palette (Ctrl+K): run any app action from one place. */
export function CommandPalette() {
  const showCommandPalette = useAppStore((s) => s.showCommandPalette);
  const setShowCommandPalette = useAppStore((s) => s.setShowCommandPalette);

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global shortcut: Ctrl/Cmd+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette(!useAppStore.getState().showCommandPalette);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setShowCommandPalette]);

  useEffect(() => {
    if (showCommandPalette) {
      setQuery('');
      setSelected(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [showCommandPalette]);

  const commands = useMemo<Command[]>(() => {
    const s = useAppStore.getState();
    const activeTab = s.tabs.find((t) => t.id === s.activeTabId);
    const list: Command[] = [
      {
        id: 'quick-switcher',
        label: 'Go to file…',
        hint: 'Ctrl+P',
        run: () => s.setShowQuickSwitcher(true),
      },
      {
        id: 'search',
        label: 'Search in files',
        hint: 'Ctrl+Shift+F',
        run: () => s.setShowSearch(true),
      },
      { id: 'open-file', label: 'Open file…', run: () => window.dispatchEvent(new CustomEvent('mb:open-file')) },
      { id: 'open-folder', label: 'Open folder…', run: () => window.dispatchEvent(new CustomEvent('mb:open-folder')) },
      { id: 'save', label: 'Save current file', hint: 'Ctrl+S', run: () => void s.saveActiveTab() },
      { id: 'new-file', label: 'New Markdown file…', run: () => window.dispatchEvent(new CustomEvent('mb:new-file')) },
      { id: 'mode-read', label: 'View: Reading mode', run: () => s.setViewMode('read') },
      { id: 'mode-edit', label: 'View: Editing mode', run: () => s.setViewMode('edit') },
      { id: 'mode-split', label: 'View: Split editor + preview', run: () => s.setViewMode('split') },
      { id: 'toggle-sidebar', label: 'Toggle sidebar', hint: 'Ctrl+B', run: s.toggleSidebar },
      { id: 'toggle-outline', label: 'Toggle document outline', run: s.toggleOutline },
      { id: 'toggle-autosave', label: `Auto-save: ${s.autoSave ? 'turn off' : 'turn on'}`, run: () => s.setAutoSave(!s.autoSave) },
      { id: 'theme', label: 'Cycle theme (light / dark / system)', run: () => window.dispatchEvent(new CustomEvent('mb:cycle-theme')) },
      { id: 'zoom-in', label: 'Zoom in', hint: 'Ctrl+=', run: s.zoomIn },
      { id: 'zoom-out', label: 'Zoom out', hint: 'Ctrl+-', run: s.zoomOut },
      { id: 'zoom-reset', label: 'Reset zoom', hint: 'Ctrl+0', run: s.resetZoom },
      { id: 'history', label: 'Show view history', run: () => window.dispatchEvent(new CustomEvent('mb:show-history')) },
      { id: 'bookmarks', label: 'Show bookmarks', run: () => window.dispatchEvent(new CustomEvent('mb:show-bookmarks')) },
    ];
    if (activeTab) {
      list.push(
        {
          id: 'export-html',
          label: `Export "${activeTab.document.name}" as HTML`,
          run: () => {
            const html = getRenderedHtml();
            if (!html) {
              s.showToast('Nothing rendered to export');
              return;
            }
            void exportDocumentAsHtml(activeTab.document.name, html)
              .then(() => s.showToast('Exported HTML'))
              .catch(() => s.showToast('Export failed'));
          },
        },
        { id: 'print', label: 'Print / Save as PDF…', hint: 'Ctrl+P in print dialog', run: printCurrentDocument },
        {
          id: 'bookmark',
          label: `${s.bookmarks.some((b) => b.path === activeTab.document.path) ? 'Remove bookmark' : 'Bookmark this file'}`,
          run: () => {
            s.toggleBookmark({
              name: activeTab.document.name,
              path: activeTab.document.path,
              content: activeTab.document.content,
            });
          },
        },
        { id: 'close-tab', label: 'Close current tab', hint: 'click ×', run: () => s.closeTab(activeTab.id) }
      );
    }
    return list;
  }, [showCommandPalette]);

  const results = useMemo(
    () => fuzzyFilter(query, commands, (c) => c.label, 12),
    [query, commands]
  );

  const runCommand = useCallback(
    (cmd: Command) => {
      setShowCommandPalette(false);
      cmd.run();
    },
    [setShowCommandPalette]
  );

  if (!showCommandPalette) return null;

  return (
    <div className="search-overlay" onClick={() => setShowCommandPalette(false)}>
      <div className="search-modal" onClick={(e) => e.stopPropagation()}>
        <div className="search-input-wrapper">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="4 17 10 11 4 5" />
            <line x1="12" y1="19" x2="20" y2="19" />
          </svg>
          <input
            ref={inputRef}
            className="search-input"
            type="text"
            placeholder="Type a command..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setShowCommandPalette(false);
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelected((s) => Math.min(s + 1, results.length - 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelected((s) => Math.max(s - 1, 0));
              }
              if (e.key === 'Enter' && results[selected]) {
                runCommand(results[selected]);
              }
            }}
          />
          <span className="search-shortcut">ESC</span>
        </div>

        <div className="search-results">
          {results.map((cmd, i) => (
            <div
              key={cmd.id}
              className={`search-result palette-command ${i === selected ? 'selected' : ''}`}
              onClick={() => runCommand(cmd)}
              onMouseEnter={() => setSelected(i)}
            >
              <div className="search-result-header">
                <span className="search-result-name">{cmd.label}</span>
                {cmd.hint && <span className="search-result-count">{cmd.hint}</span>}
              </div>
            </div>
          ))}
          {query && results.length === 0 && (
            <div className="search-empty">No commands matching "{query}"</div>
          )}
        </div>
      </div>
    </div>
  );
}
