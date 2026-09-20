import { useEffect, useCallback, useRef } from 'react';
import { useAppStore, hydrationComplete } from '../state/appState';
import { isTauri, scanFolderByPath, readTauriTextFile } from '../filesystem/tauriFs';
import { getFileName } from '../filesystem/pathUtils';

/**
 * Startup restore:
 * - Desktop: rescans the last opened folder (by absolute path) so the
 *   workspace is simply there on relaunch, relinks restored tabs to disk
 *   files, and opens .md files passed via file association / argv.
 * - All platforms: waits for persisted state hydration first.
 */
export function useStartupRestore() {
  const started = useRef(false);

  const openTauriFile = useCallback(async (path: string) => {
    const store = useAppStore.getState();
    try {
      const content = await readTauriTextFile(path);
      const name = getFileName(path);
      store.openTab({
        id: `startup-${path}`,
        document: { id: `startup-${path}`, name, path, content },
        scrollPosition: 0,
      });
      store.addRecentFile({ name, path, lastOpened: Date.now(), content });
    } catch (error) {
      console.warn('Failed to open startup file:', path, error);
    }
  }, []);

  const reopenLastFolder = useCallback(async () => {
    const store = useAppStore.getState();
    const ws = store.lastWorkspace;
    if (!ws || ws.type !== 'folder' || !ws.path || !isTauri()) return false;
    try {
      const files = await scanFolderByPath(ws.path);
      store.setFileTree(files);
      store.setWorkspace('folder');
      store.setWorkspaceName(ws.name);
      store.relinkTabs(files);
      return true;
    } catch (error) {
      console.warn('Failed to restore workspace folder:', error);
      return false;
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    (async () => {
      await hydrationComplete;

      // Open file passed via file association (Windows "Open with")
      if (isTauri()) {
        try {
          const { invoke } = await import('@tauri-apps/api/core');
          const startupPath = await invoke<string | null>('get_startup_file');
          if (startupPath) await openTauriFile(startupPath);
        } catch {
          // command not available; ignore
        }
        const { listen } = await import('@tauri-apps/api/event');
        void listen<string>('open-md-file', (event) => {
          void openTauriFile(event.payload);
        });
      }

      // Restore last workspace folder on desktop
      const store = useAppStore.getState();
      if (store.fileTree.length === 0) {
        await reopenLastFolder();
      }
    })();
  }, [openTauriFile, reopenLastFolder]);

  return { reopenLastFolder };
}
