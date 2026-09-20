import type { FileNode } from '../types';
import { isMarkdownFile, getFileName, normalizePath, joinPath } from './pathUtils';

/** True when running inside a Tauri WebView */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

let idCounter = 0;
function generateId(): string {
  return `tauri-${Date.now()}-${idCounter++}`;
}

/** Read a text file by absolute path (desktop only). */
export async function readTauriTextFile(path: string): Promise<string> {
  const { readTextFile } = await import('@tauri-apps/plugin-fs');
  return readTextFile(path);
}

/**
 * Recursively scan a folder by absolute path (desktop only) and build a
 * FileNode tree containing only Markdown files, mirroring the FSA scanner.
 */
export async function scanFolderByPath(rootPath: string): Promise<FileNode[]> {
  const { readDir } = await import('@tauri-apps/plugin-fs');
  const root = normalizePath(rootPath);

  async function scan(dirPath: string): Promise<FileNode[]> {
    const entries = await readDir(dirPath);
    const nodes: FileNode[] = [];

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const entryPath = joinPath(dirPath, entry.name);

      if (entry.isDirectory) {
        const children = await scan(entryPath);
        if (children.length > 0) {
          nodes.push({
            id: generateId(),
            name: entry.name,
            path: entryPath,
            type: 'directory',
            children,
          });
        }
      } else if (isMarkdownFile(getFileName(entry.name))) {
        const content = await readTauriTextFile(entryPath);
        nodes.push({
          id: generateId(),
          name: entry.name,
          path: entryPath,
          type: 'file',
          content,
        });
      }
    }

    return sortNodes(nodes);
  }

  return scan(root);
}

function sortNodes(nodes: FileNode[]): FileNode[] {
  return nodes.sort((a, b) => {
    if (a.type === b.type) {
      return a.name.localeCompare(b.name);
    }
    return a.type === 'directory' ? -1 : 1;
  });
}
