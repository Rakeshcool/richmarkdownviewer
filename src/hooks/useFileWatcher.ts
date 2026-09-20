import { useEffect, useRef } from 'react';
import { useAppStore } from '../state/appState';
import { isTauri, readTauriTextFile } from '../filesystem/tauriFs';

const POLL_INTERVAL = 2000;

/**
 * Auto-reload open tabs when their underlying files change on disk.
 * Uses the file handle's lastModified (browser + desktop pickers) and,
 * on desktop, direct reads for handle-less tabs (e.g. dropped or
 * restored-by-path files). Dirty tabs are left untouched.
 */
export function useFileWatcher() {
  const busy = useRef(false);

  useEffect(() => {
    const timer = setInterval(async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const { tabs } = useAppStore.getState();
        for (const tab of tabs) {
          if (tab.dirty) continue;
          try {
            const handle = tab.document.handle as any;
            if (handle && typeof handle.getFile === 'function') {
              const file = await handle.getFile();
              const diskContent = await file.text();
              if (diskContent !== tab.document.content) {
                useAppStore.getState().applyExternalChange(tab.document.path, diskContent);
              }
            } else if (isTauri() && tab.document.path.includes('/') ) {
              // Desktop tabs restored by absolute path have no handle
              const diskContent = await readTauriTextFile(tab.document.path);
              if (diskContent !== tab.document.content) {
                useAppStore.getState().applyExternalChange(tab.document.path, diskContent);
              }
            }
          } catch {
            // File may have been deleted or moved; skip silently
          }
        }
      } finally {
        busy.current = false;
      }
    }, POLL_INTERVAL);
    return () => clearInterval(timer);
  }, []);
}
