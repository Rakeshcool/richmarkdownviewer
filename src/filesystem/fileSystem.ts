import type { FileNode, FileSystemAccessResult } from '../types';
import { isMarkdownFile, isMediaFile, joinPath, normalizePath } from './pathUtils';

let idCounter = 0;
function generateId(): string {
  return `file-${Date.now()}-${idCounter++}`;
}

/**
 * Ask for read/write permission on a handle we already hold.
 * Returns true if the handle is writable.
 */
export async function ensureWritePermission(handle: any): Promise<boolean> {
  if (!handle) return false;
  try {
    if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') {
      return true;
    }
    return (
      (await handle.requestPermission({ mode: 'readwrite' })) === 'granted'
    );
  } catch {
    return false;
  }
}

export function isFileSystemAccessSupported(): boolean {
  return 'showOpenFilePicker' in window || 'showDirectoryPicker' in window;
}

export async function openFile(): Promise<FileSystemAccessResult> {
  try {
    const handles = await (window as any).showOpenFilePicker({
      types: [
        {
          description: 'Markdown files',
          accept: {
            'text/markdown': ['.md', '.markdown'],
            'text/plain': ['.md', '.markdown'],
          },
        },
        {
          description: 'Images and videos',
          accept: {
            'image/*': ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico', '.avif'],
            'video/*': ['.mp4', '.m4v', '.webm', '.ogv', '.ogg', '.mov', '.mkv'],
          },
        },
      ],
      multiple: true,
    });

    const files: FileNode[] = [];
    const imageFiles: File[] = [];

    for (const handle of handles) {
      if (isMarkdownFile(handle.name)) {
        // Request readwrite up front so saving later doesn't need another prompt
        await ensureWritePermission(handle);
        const file = await handle.getFile();
        files.push({
          id: generateId(),
          name: file.name,
          path: file.name,
          type: 'file',
          content: await file.text(),
          handle,
        });
      } else if (isMediaFile(handle.name)) {
        imageFiles.push(await handle.getFile());
      }
    }

    if (files.length === 0 && imageFiles.length === 0) {
      return { success: false, error: 'No Markdown or image files selected' };
    }

    return { success: true, files, imageFiles };
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return { success: false, error: 'User cancelled' };
    }
    return {
      success: false,
      error: `Failed to open file: ${(error as Error).message}`,
    };
  }
}

export async function openFolder(): Promise<FileSystemAccessResult> {
  try {
    const dirHandle = await (window as any).showDirectoryPicker({
      mode: 'readwrite',
    });

    const files = await scanDirectory(dirHandle, '');
    const markdownFiles = files.filter((f) => f.type === 'file' && isMarkdownFile(f.name));

    return {
      success: true,
      files: markdownFiles.length > 0 ? files : [],
      rootHandle: dirHandle,
    };
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return { success: false, error: 'User cancelled' };
    }
    return {
      success: false,
      error: `Failed to open folder: ${(error as Error).message}`,
    };
  }
}

async function scanDirectory(
  dirHandle: any,
  parentPath: string
): Promise<FileNode[]> {
  const nodes: FileNode[] = [];

  for await (const [name, handle] of dirHandle.entries()) {
    if (name.startsWith('.')) continue;

    const path = joinPath(parentPath, name);

    if (handle.kind === 'file') {
      if (isMarkdownFile(name)) {
        const file = await handle.getFile();
        const content = await file.text();

        nodes.push({
          id: generateId(),
          name,
          path: normalizePath(path),
          type: 'file',
          content,
          handle,
        });
      }
    } else if (handle.kind === 'directory') {
      const children = await scanDirectory(handle, path);
      if (children.length > 0) {
        nodes.push({
          id: generateId(),
          name,
          path: normalizePath(path),
          type: 'directory',
          children,
          handle,
        });
      }
    }
  }

  return sortNodes(nodes);
}

function sortNodes(nodes: FileNode[]): FileNode[] {
  return nodes.sort((a, b) => {
    if (a.type === b.type) {
      return a.name.localeCompare(b.name);
    }
    return a.type === 'directory' ? -1 : 1;
  });
}

export async function readFileContent(fileHandle: any): Promise<string> {
  try {
    const file = await fileHandle.getFile();
    return await file.text();
  } catch (error) {
    throw new Error(`Failed to read file: ${(error as Error).message}`);
  }
}

export function flattenFileTree(tree: FileNode[]): FileNode[] {
  const result: FileNode[] = [];

  function traverse(nodes: FileNode[]) {
    for (const node of nodes) {
      if (node.type === 'file') {
        result.push(node);
      }
      if (node.children) {
        traverse(node.children);
      }
    }
  }

  traverse(tree);
  return result;
}

export function findFileByPath(tree: FileNode[], path: string): FileNode | undefined {
  for (const node of tree) {
    if (node.path === path) return node;
    if (node.children) {
      const found = findFileByPath(node.children, path);
      if (found) return found;
    }
  }
  return undefined;
}

/** Find the directory node that directly contains the given file path. */
export function findParentOfPath(tree: FileNode[], path: string): FileNode | undefined {
  for (const node of tree) {
    if (node.type === 'directory' && node.children) {
      if (node.children.some((c) => c.path === path)) return node;
      const found = findParentOfPath(node.children, path);
      if (found) return found;
    }
  }
  return undefined;
}

/** Create a new empty Markdown file on disk via a save dialog. */
export async function createNewMarkdownFile(): Promise<FileSystemAccessResult> {
  if (!('showSaveFilePicker' in window)) {
    return { success: false, error: 'Not supported in this environment' };
  }
  try {
    const handle = await (window as any).showSaveFilePicker({
      types: [
        {
          description: 'Markdown files',
          accept: { 'text/markdown': ['.md', '.markdown'] },
        },
      ],
      suggestedName: 'untitled.md',
    });
    const writable = await handle.createWritable();
    await writable.write('');
    await writable.close();

    return {
      success: true,
      files: [
        {
          id: generateId(),
          name: handle.name,
          path: handle.name,
          type: 'file',
          content: '',
          handle,
        },
      ],
    };
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return { success: false, error: 'User cancelled' };
    }
    return {
      success: false,
      error: `Failed to create file: ${(error as Error).message}`,
    };
  }
}

/**
 * Rename a file on disk using its parent directory handle.
 * Copies content to the new name and removes the old file.
 */
export async function renameFileOnDisk(
  node: FileNode,
  parent: FileNode | undefined,
  newName: string
): Promise<{ ok: boolean; newPath?: string; error?: string }> {
  const dirHandle = parent?.handle as any;
  const fileHandle = node.handle as any;
  if (!dirHandle || typeof dirHandle.getFileHandle !== 'function' || !fileHandle) {
    return { ok: false, error: 'Rename needs a folder workspace (no directory handle)' };
  }
  try {
    const content = node.content ?? '';
    const newHandle = await dirHandle.getFileHandle(newName, { create: true });
    const writable = await newHandle.createWritable();
    await writable.write(content);
    await writable.close();
    if (typeof fileHandle.remove === 'function') {
      await fileHandle.remove();
    }
    return { ok: true, newPath: joinPath2(parent!.path, newName) };
  } catch (error) {
    return { ok: false, error: `Rename failed: ${(error as Error).message}` };
  }
}

/** Delete a file on disk via its handle. */
export async function deleteFileOnDisk(node: FileNode): Promise<{ ok: boolean; error?: string }> {
  const fileHandle = node.handle as any;
  if (!fileHandle || typeof fileHandle.remove !== 'function') {
    return { ok: false, error: 'This file cannot be deleted (no disk handle)' };
  }
  try {
    await fileHandle.remove();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: `Delete failed: ${(error as Error).message}` };
  }
}

function joinPath2(parent: string, name: string): string {
  return `${parent.replace(/\/+$/, '')}/${name}`;
}
