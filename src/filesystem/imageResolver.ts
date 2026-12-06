import { normalizePath, resolveRelativePath } from './pathUtils';

const folderCache = new WeakMap<FileSystemDirectoryHandle, Map<string, string>>();
const pathCache = new Map<string, string>();
const EXTERNAL_SRC = /^(https?:|data:|blob:)/i;

export interface ImageResolution {
  url: string | null;
  attempted: string | null;
}

export function isExternalImageSrc(src: string): boolean {
  return EXTERNAL_SRC.test(src.trim());
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function releaseFolderImages(root: FileSystemDirectoryHandle | null): void {
  if (!root) return;
  const urls = folderCache.get(root);
  if (!urls) return;
  folderCache.delete(root);
  for (const url of urls.values()) {
    URL.revokeObjectURL(url);
  }
}

function cachedUrl(
  root: FileSystemDirectoryHandle | null,
  path: string
): string | undefined {
  if (isTauriRuntime()) return pathCache.get(path);
  if (!root) return undefined;
  return folderCache.get(root)?.get(path);
}

function rememberUrl(
  root: FileSystemDirectoryHandle | null,
  path: string,
  url: string
): void {
  if (isTauriRuntime()) {
    pathCache.set(path, url);
    return;
  }
  if (!root) return;
  const existing = folderCache.get(root);
  if (existing) {
    existing.set(path, url);
    return;
  }
  folderCache.set(root, new Map([[path, url]]));
}

export function cleanImageSrc(src: string): string {
  const withoutFragment = src.trim().split('#')[0].split('?')[0];
  try {
    return decodeURIComponent(withoutFragment);
  } catch {
    return withoutFragment;
  }
}

export function resolveImagePath(documentPath: string, src: string): string | null {
  const value = cleanImageSrc(src);
  if (!value) return null;
  if (/^file:\/\//i.test(value)) {
    return normalizePath(value.replace(/^file:\/\/(\/)?/i, ''));
  }
  if (/^[a-zA-Z]:[\\/]/.test(value)) {
    return normalizePath(value);
  }
  if (value.startsWith('/')) {
    return isTauriRuntime()
      ? normalizePath(value)
      : normalizePath(value.replace(/^\/+/, ''));
  }
  return resolveRelativePath(documentPath, value);
}

function entriesOf(dir: FileSystemDirectoryHandle) {
  return (dir as any).entries() as AsyncIterableIterator<[string, FileSystemHandle]>;
}

async function childDirectory(
  dir: FileSystemDirectoryHandle,
  name: string
): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await dir.getDirectoryHandle(name);
  } catch {
    const lower = name.toLowerCase();
    for await (const [entryName, handle] of entriesOf(dir)) {
      if (handle.kind === 'directory' && entryName.toLowerCase() === lower) {
        return handle as FileSystemDirectoryHandle;
      }
    }
    return null;
  }
}

async function childFile(
  dir: FileSystemDirectoryHandle,
  name: string
): Promise<FileSystemFileHandle | null> {
  try {
    return await dir.getFileHandle(name);
  } catch {
    const lower = name.toLowerCase();
    for await (const [entryName, handle] of entriesOf(dir)) {
      if (handle.kind === 'file' && entryName.toLowerCase() === lower) {
        return handle as FileSystemFileHandle;
      }
    }
    return null;
  }
}

async function readByPath(
  root: FileSystemDirectoryHandle,
  path: string
): Promise<File | null> {
  const parts = path.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) return null;
  try {
    let dir = root;
    for (const part of parts) {
      const next = await childDirectory(dir, part);
      if (!next) return null;
      dir = next;
    }
    const handle = await childFile(dir, name);
    return handle ? await handle.getFile() : null;
  } catch {
    return null;
  }
}

export async function resolveImageSrc(
  src: string,
  documentPath: string,
  rootHandle: FileSystemDirectoryHandle | null
): Promise<ImageResolution> {
  if (!src) return { url: null, attempted: null };
  if (isExternalImageSrc(src)) return { url: src, attempted: null };

  const path = resolveImagePath(documentPath, src);
  if (!path) return { url: null, attempted: null };

  const cached = cachedUrl(rootHandle, path);
  if (cached) return { url: cached, attempted: path };

  if (isTauriRuntime()) {
    const { convertFileSrc } = await import('@tauri-apps/api/core');
    const url = convertFileSrc(normalizePath(path));
    rememberUrl(rootHandle, path, url);
    return { url, attempted: path };
  }

  if (!rootHandle) return { url: null, attempted: path };

  const file = await readByPath(rootHandle, path);
  if (!file) return { url: null, attempted: path };

  const url = URL.createObjectURL(file);
  rememberUrl(rootHandle, path, url);
  return { url, attempted: path };
}
