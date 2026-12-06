import { useCallback } from 'react';
import { useAppStore } from '../state/appState';
import { openFile, openFolder, createNewMarkdownFile, isFileSystemAccessSupported } from '../filesystem/fileSystem';
import { openFileFallback, openFolderFallback } from '../filesystem/fallback';
import { isTauri, readTauriTextFile, scanFolderByPath } from '../filesystem/tauriFs';
import { getFileName, normalizePath } from '../filesystem/pathUtils';

export function useWorkspace() {
  const {
    setWorkspace,
    setFileTree,
    setWorkspaceName,
    setLastWorkspace,
    setRootHandle,
    registerImages,
    openTab,
    addRecentFile,
    showToast,
  } = useAppStore();

  const handleOpenFile = useCallback(async () => {
    if (isTauri()) {
      try {
        const { open } = await import('@tauri-apps/plugin-dialog');
        const selected = await open({
          multiple: false,
          filters: [{ name: 'Markdown', extensions: ['md', 'markdown'] }],
        });
        if (typeof selected !== 'string') return;

        const path = normalizePath(selected);
        const content = await readTauriTextFile(path);
        const name = getFileName(path) || path;
        const id = `tauri-file-${path}`;

        setWorkspace('file');
        setFileTree([{ id, name, path, type: 'file', content }]);
        setWorkspaceName(name);
        setRootHandle(null);
        setLastWorkspace({ type: 'file', name });
        openTab({
          id,
          document: { id, name, path, content },
          scrollPosition: 0,
        });
        addRecentFile({ name, path, lastOpened: Date.now(), content });
        return;
      } catch (error) {
        console.warn('Native file dialog failed, falling back:', error);
      }
    }

    let result;

    if (isFileSystemAccessSupported()) {
      result = await openFile();
    } else {
      result = await openFileFallback();
    }

    if (result.success && result.imageFiles && result.imageFiles.length > 0) {
      registerImages(result.imageFiles.map((file) => ({ file })));
      if (!result.files || result.files.length === 0) {
        showToast(
          `Added ${result.imageFiles.length} image${result.imageFiles.length === 1 ? '' : 's'}`
        );
        return;
      }
    }

    if (result.success && result.files && result.files.length > 0) {
      const file = result.files[0];
      setWorkspace('file');
      setFileTree(result.files);
      setWorkspaceName(file.name);
      setRootHandle(null);
      setLastWorkspace({ type: 'file', name: file.name });

      openTab({
        id: file.id,
        document: {
          id: file.id,
          name: file.name,
          path: file.path,
          content: file.content || '',
          handle: file.handle as any,
        },
        scrollPosition: 0,
      });

      addRecentFile({
        name: file.name,
        path: file.path,
        lastOpened: Date.now(),
        content: file.content,
      });
    }
  }, [
    setWorkspace,
    setFileTree,
    setWorkspaceName,
    setLastWorkspace,
    setRootHandle,
    registerImages,
    openTab,
    addRecentFile,
    showToast,
  ]);

  const handleOpenFolder = useCallback(async () => {
    // Desktop: use the native dialog for an absolute path we can rescan
    // on startup and auto-reload in the watcher.
    if (isTauri()) {
      try {
        const { open } = await import('@tauri-apps/plugin-dialog');
        const selected = await open({ directory: true, multiple: false });
        if (typeof selected === 'string') {
          const files = await scanFolderByPath(selected);
          const name = getFileName(selected) || selected;
          setWorkspace(files.length > 0 ? 'folder' : 'empty');
          setFileTree(files);
          setWorkspaceName(name);
          setRootHandle(null);
          setLastWorkspace({ type: 'folder', name, path: selected });
          return;
        }
        return; // user cancelled
      } catch (error) {
        console.warn('Native folder dialog failed, falling back:', error);
      }
    }

    let result;
    if (isFileSystemAccessSupported()) {
      result = await openFolder();
    } else {
      result = await openFolderFallback();
    }

    if (result.success && result.files && result.files.length > 0) {
      setWorkspace('folder');
      setFileTree(result.files);
      setWorkspaceName(result.files[0]?.name || 'Workspace');
      setRootHandle(result.rootHandle ?? null);
      setLastWorkspace({ type: 'folder', name: result.files[0]?.name || 'Workspace' });
    }
  }, [setWorkspace, setFileTree, setWorkspaceName, setLastWorkspace, setRootHandle]);

  const handleNewFile = useCallback(async () => {
    const result = await createNewMarkdownFile();
    if (result.success && result.files && result.files.length > 0) {
      const file = result.files[0];
      setRootHandle(null);
      openTab({
        id: file.id,
        document: {
          id: file.id,
          name: file.name,
          path: file.path,
          content: '',
          handle: file.handle as any,
        },
        scrollPosition: 0,
      });
      addRecentFile({
        name: file.name,
        path: file.path,
        lastOpened: Date.now(),
        content: '',
      });
      useAppStore.getState().setViewMode('edit');
    } else if (result.error && result.error !== 'User cancelled') {
      showToast(result.error);
    }
  }, [openTab, showToast, addRecentFile, setRootHandle]);

  return {
    handleOpenFile,
    handleOpenFolder,
    handleNewFile,
  };
}
