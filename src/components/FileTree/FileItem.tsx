import { memo, useCallback, useState, useRef, useEffect } from 'react';
import { useAppStore } from '../../state/appState';
import {
  renameFileOnDisk,
  deleteFileOnDisk,
  findParentOfPath,
} from '../../filesystem/fileSystem';
import type { FileNode } from '../../types';

interface FileItemProps {
  node: FileNode;
  level: number;
}

export const FileItem = memo(function FileItem({ node, level }: FileItemProps) {
  const tabs = useAppStore((s) => s.tabs);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const openTab = useAppStore((s) => s.openTab);
  const addRecentFile = useAppStore((s) => s.addRecentFile);
  const renameFileInTree = useAppStore((s) => s.renameFileInTree);
  const removeFileFromTree = useAppStore((s) => s.removeFileFromTree);
  const showToast = useAppStore((s) => s.showToast);

  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(node.name);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isActive = tabs.some((t) => t.document.id === node.id && t.id === activeTabId);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (renaming) inputRef.current?.select();
  }, [renaming]);

  const handleClick = useCallback(() => {
    if (menuOpen || renaming) return;
    if (node.content) {
      openTab({
        id: node.id,
        document: {
          id: node.id,
          name: node.name,
          path: node.path,
          content: node.content,
          handle: node.handle as never,
        },
        scrollPosition: 0,
      });
      addRecentFile({
        name: node.name,
        path: node.path,
        lastOpened: Date.now(),
        content: node.content,
      });
    }
  }, [node, openTab, addRecentFile, menuOpen, renaming]);

  const startRename = useCallback(() => {
    setMenuOpen(false);
    setRenameValue(node.name);
    setRenaming(true);
  }, [node.name]);

  const doRename = useCallback(async () => {
    const newName = renameValue.trim();
    setRenaming(false);
    if (!newName || newName === node.name) return;
    if (!/\.(md|markdown)$/i.test(newName)) {
      showToast('File name must end with .md or .markdown');
      return;
    }
    const parent = findParentOfPath(useAppStore.getState().fileTree, node.path);
    const result = await renameFileOnDisk(node, parent, newName);
    if (result.ok && result.newPath) {
      renameFileInTree(node.path, newName, result.newPath);
      showToast(`Renamed to ${newName}`);
    } else {
      showToast(result.error || 'Rename failed');
    }
  }, [renameValue, node, renameFileInTree, showToast]);

  const doDelete = useCallback(async () => {
    setMenuOpen(false);
    const result = await deleteFileOnDisk(node);
    if (result.ok) {
      removeFileFromTree(node.path);
      showToast(`Deleted ${node.name}`);
    } else {
      showToast(result.error || 'Delete failed');
    }
  }, [node, removeFileFromTree, showToast]);

  return (
    <div
      className={`file-item ${isActive ? 'active' : ''}`}
      role="treeitem"
      aria-selected={isActive}
      onClick={handleClick}
      style={{ paddingLeft: `${12 + level * 12}px` }}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
    >
      <svg className="file-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
      </svg>

      {renaming ? (
        <input
          ref={inputRef}
          className="file-rename-input"
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          onBlur={() => void doRename()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void doRename();
            if (e.key === 'Escape') setRenaming(false);
          }}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <span className="file-name">{node.name}</span>
      )}

      <div className="file-item-actions" ref={menuRef} onClick={(e) => e.stopPropagation()}>
        <button
          className="file-action-trigger"
          aria-label={`Actions for ${node.name}`}
          title="File actions"
          onClick={() => setMenuOpen((o) => !o)}
        >
          ⋯
        </button>
        {menuOpen && (
          <div className="file-action-menu">
            <button onClick={startRename}>Rename</button>
            <button className="danger" onClick={() => void doDelete()}>
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
