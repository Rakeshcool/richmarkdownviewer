import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppStore } from '../state/appState';
import { getFileName, getMediaMime, isMarkdownFile, isMediaFile } from '../filesystem/pathUtils';
import type { ImageAttachment } from '../types';
import { filterMarkdownPaths, type DroppedDoc } from '../utils/dropFiles';

/** True when running inside a Tauri WebView */
function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

let dropIdCounter = 0;

interface BrowserEntry {
  handlePromise: Promise<unknown> | null;
  file: File | null;
}

/**
 * Drag-and-drop support for Markdown files.
 *
 * - Desktop (Tauri): the WebView intercepts OS drags, so we listen to the
 *   native drag-drop events and read the dropped paths via tauri-plugin-fs.
 * - Browser: standard HTML5 drag events; uses the File System Access API
 *   when available so saved edits write back to the dropped file.
 */
export function useFileDrop() {
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { openTab, addRecentFile, registerImages } = useAppStore();

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, []);

  /** Open dropped documents as tabs and record them in history. */
  const openDroppedDocs = useCallback(
    (docs: DroppedDoc[]) => {
      docs.forEach((doc) => {
        const id = `drop-${Date.now()}-${dropIdCounter++}`;
        openTab({
          id,
          document: {
            id,
            name: doc.name,
            path: doc.path,
            content: doc.content,
            handle: doc.handle as never,
          },
          scrollPosition: 0,
        });
        addRecentFile({
          name: doc.name,
          path: doc.path,
          lastOpened: Date.now(),
          content: doc.content,
        });
      });
    },
    [openTab, addRecentFile]
  );

  /** Tauri path: read dropped absolute paths from disk via the fs plugin. */
  const openDroppedPaths = useCallback(
    async (paths: string[]) => {
      const mdPaths = filterMarkdownPaths(paths);
      const imagePaths = paths.filter((p) => isMediaFile(getFileName(p)));
      if (mdPaths.length === 0 && imagePaths.length === 0) {
        showNotice('Only Markdown, image and video files can be opened');
        return;
      }

      if (imagePaths.length > 0) {
        try {
          const { readFile } = await import('@tauri-apps/plugin-fs');
          const attachments: ImageAttachment[] = [];
          for (const path of imagePaths) {
            const bytes = await readFile(path);
            const name = getFileName(path);
            attachments.push({
              file: new File([bytes], name, { type: getMediaMime(name) }),
            });
          }
          registerImages(attachments);
          showNotice(`Added ${imagePaths.length} file${imagePaths.length === 1 ? '' : 's'}`);
        } catch (error) {
          console.warn('Failed to read dropped images:', error);
          showNotice('Could not read the dropped images');
        }
      }

      if (mdPaths.length === 0) return;

      try {
        const { readTextFile } = await import('@tauri-apps/plugin-fs');
        const docs: DroppedDoc[] = [];
        for (const path of mdPaths) {
          try {
            const content = await readTextFile(path);
            docs.push({ name: getFileName(path), path, content });
          } catch (error) {
            console.warn('Failed to read dropped file:', path, error);
          }
        }
        if (docs.length === 0) {
          showNotice('Could not read the dropped files');
          return;
        }
        openDroppedDocs(docs);
      } catch (error) {
        console.warn('Failed to load fs plugin for drag-drop:', error);
        showNotice('Could not open the dropped files');
      }
    },
    [openDroppedDocs, showNotice, registerImages]
  );

  /** Browser path: resolve entries collected synchronously during the drop event. */
  const openBrowserEntries = useCallback(
    async (entries: BrowserEntry[]) => {
      const withFile = entries.filter(
        (e): e is BrowserEntry & { file: File } => e.file !== null
      );
      const mdEntries = withFile.filter((e) => isMarkdownFile(e.file.name));
      const imageEntries = withFile.filter((e) => isMediaFile(e.file.name));
      if (mdEntries.length === 0 && imageEntries.length === 0) {
        showNotice('Only Markdown, image and video files can be opened');
        return;
      }
      if (imageEntries.length > 0) {
        registerImages(imageEntries.map((entry) => ({ file: entry.file })));
        showNotice(`Added ${imageEntries.length} file${imageEntries.length === 1 ? '' : 's'}`);
      }
      if (mdEntries.length === 0) return;
      const docs = await Promise.all(
        mdEntries.map(async (entry): Promise<DroppedDoc | null> => {
          const file = entry.file!;
          try {
            const content = await file.text();
            let handle: unknown;
            if (entry.handlePromise) {
              try {
                const h = (await entry.handlePromise) as any;
                if (h && h.kind === 'file') handle = h;
              } catch {
                // handle unavailable; file content still works
              }
            }
            return { name: file.name, path: file.name, content, handle };
          } catch (error) {
            console.warn('Failed to read dropped file:', file.name, error);
            return null;
          }
        })
      );
      const usable = docs.filter((d): d is DroppedDoc => d !== null);
      if (usable.length === 0) {
        showNotice('Could not read the dropped files');
        return;
      }
      openDroppedDocs(usable);
    },
    [openDroppedDocs, showNotice, registerImages]
  );

  useEffect(() => {
    if (isTauri()) {
      // Desktop: native drag-drop events (HTML5 events never fire here)
      let unlisten: (() => void) | undefined;
      let cancelled = false;
      (async () => {
        const { getCurrentWebview } = await import('@tauri-apps/api/webview');
        if (cancelled) return;
        unlisten = await getCurrentWebview().onDragDropEvent((event) => {
          const payload = event.payload;
          if (payload.type === 'drop') {
            setIsDragging(false);
            void openDroppedPaths(payload.paths);
          } else if (payload.type === 'enter' || payload.type === 'over') {
            setIsDragging(true);
          } else {
            setIsDragging(false);
          }
        });
      })().catch((error) => console.warn('Drag-drop init failed:', error));
      return () => {
        cancelled = true;
        unlisten?.();
      };
    }

    // Browser: HTML5 drag events
    let dragDepth = 0;
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth++;
      setIsDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // required for drop to fire
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) setIsDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = 0;
      setIsDragging(false);
      const dt = e.dataTransfer;
      if (!dt) return;
      // Collect items synchronously: DataTransfer is neutered after dispatch
      const entries: BrowserEntry[] = Array.from(dt.items ?? []).map((item) => {
        if (item.kind !== 'file') return { handlePromise: null, file: null };
        const getHandle = (item as any).getAsFileSystemHandle;
        return {
          handlePromise: typeof getHandle === 'function' ? getHandle.call(item) : null,
          file: item.getAsFile(),
        };
      });
      void openBrowserEntries(entries);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [openDroppedPaths, openBrowserEntries]);

  return { isDragging, notice };
}
