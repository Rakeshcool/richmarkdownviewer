import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useAppStore } from '../../state/appState';
import { flattenFileTree } from '../../filesystem/fileSystem';
import { fuzzyFilter } from '../../utils/fuzzyMatch';

interface SwitcherItem {
  name: string;
  path: string;
  source: 'workspace' | 'history';
}

/**
 * Fuzzy file switcher (Ctrl+P): jump between workspace files and
 * recently viewed files without touching the mouse.
 */
export function QuickSwitcher() {
  const showQuickSwitcher = useAppStore((s) => s.showQuickSwitcher);
  const setShowQuickSwitcher = useAppStore((s) => s.setShowQuickSwitcher);
  const openByPath = useAppStore((s) => s.openByPath);
  const fileTree = useAppStore((s) => s.fileTree);
  const recentFiles = useAppStore((s) => s.recentFiles);

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global shortcut: Ctrl/Cmd+P
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setShowQuickSwitcher(!useAppStore.getState().showQuickSwitcher);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setShowQuickSwitcher]);

  useEffect(() => {
    if (showQuickSwitcher) {
      setQuery('');
      setSelected(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [showQuickSwitcher]);

  const allItems = useMemo<SwitcherItem[]>(() => {
    const seen = new Set<string>();
    const items: SwitcherItem[] = [];
    for (const f of flattenFileTree(fileTree)) {
      if (!seen.has(f.path)) {
        seen.add(f.path);
        items.push({ name: f.name, path: f.path, source: 'workspace' });
      }
    }
    for (const r of recentFiles) {
      if (r.content && !seen.has(r.path)) {
        seen.add(r.path);
        items.push({ name: r.name, path: r.path, source: 'history' });
      }
    }
    return items;
  }, [fileTree, recentFiles]);

  const results = useMemo(
    () => fuzzyFilter(query, allItems, (i) => `${i.name} ${i.path}`, 12),
    [query, allItems]
  );

  const choose = useCallback(
    (item: SwitcherItem) => {
      setShowQuickSwitcher(false);
      if (!openByPath(item.path)) {
        useAppStore.getState().showToast(`Could not open ${item.name}`);
      }
    },
    [openByPath, setShowQuickSwitcher]
  );

  if (!showQuickSwitcher) return null;

  return (
    <div className="search-overlay" onClick={() => setShowQuickSwitcher(false)}>
      <div className="search-modal" onClick={(e) => e.stopPropagation()}>
        <div className="search-input-wrapper">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
          <input
            ref={inputRef}
            className="search-input"
            type="text"
            placeholder="Jump to file..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setShowQuickSwitcher(false);
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelected((s) => Math.min(s + 1, results.length - 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelected((s) => Math.max(s - 1, 0));
              }
              if (e.key === 'Enter' && results[selected]) {
                choose(results[selected]);
              }
            }}
          />
          <span className="search-shortcut">ESC</span>
        </div>

        <div className="search-results">
          {results.map((item, i) => (
            <div
              key={item.path}
              className={`search-result ${i === selected ? 'selected' : ''}`}
              onClick={() => choose(item)}
              onMouseEnter={() => setSelected(i)}
            >
              <div className="search-result-header">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                <span className="search-result-name">{item.name}</span>
                <span className="search-result-path">{item.path}</span>
                {item.source === 'history' && (
                  <span className="search-result-count">history</span>
                )}
              </div>
            </div>
          ))}
          {query && results.length === 0 && (
            <div className="search-empty">No files matching "{query}"</div>
          )}
        </div>
      </div>
    </div>
  );
}
