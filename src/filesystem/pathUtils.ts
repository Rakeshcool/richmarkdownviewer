export function getFileName(path: string): string {
  const parts = path.replace(/\\/g, '/').split('/');
  return parts[parts.length - 1] || '';
}

export function getFileExtension(name: string): string {
  const lastDot = name.lastIndexOf('.');
  if (lastDot === -1) return '';
  return name.slice(lastDot + 1).toLowerCase();
}

export function isMarkdownFile(name: string): boolean {
  const ext = getFileExtension(name);
  return ext === 'md' || ext === 'markdown';
}

export function getImageMime(name: string): string {
  const mimes: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    bmp: 'image/bmp',
    ico: 'image/x-icon',
    avif: 'image/avif',
  };
  return mimes[getFileExtension(name)] ?? '';
}

export function isImageFile(name: string): boolean {
  return getImageMime(name) !== '';
}

export function getVideoMime(name: string): string {
  const mimes: Record<string, string> = {
    mp4: 'video/mp4',
    m4v: 'video/mp4',
    webm: 'video/webm',
    ogv: 'video/ogg',
    ogg: 'video/ogg',
    mov: 'video/quicktime',
    mkv: 'video/x-matroska',
  };
  return mimes[getFileExtension(name)] ?? '';
}

export function isVideoFile(name: string): boolean {
  return getVideoMime(name) !== '';
}

export function isMediaFile(name: string): boolean {
  return isImageFile(name) || isVideoFile(name);
}

export function getMediaMime(name: string): string {
  return getImageMime(name) || getVideoMime(name);
}

export function joinPath(...parts: string[]): string {
  return parts
    .join('/')
    .replace(/\/+/g, '/')
    .replace(/\/$/, '') || '/';
}

export function getRelativePath(from: string, to: string): string {
  const fromParts = from.replace(/\\/g, '/').split('/').filter(Boolean);
  const toParts = to.replace(/\\/g, '/').split('/').filter(Boolean);

  let commonLength = 0;
  while (
    commonLength < fromParts.length &&
    commonLength < toParts.length &&
    fromParts[commonLength] === toParts[commonLength]
  ) {
    commonLength++;
  }

  const upCount = fromParts.length - commonLength;
  const up = Array(upCount).fill('..');
  const down = toParts.slice(commonLength);

  return [...up, ...down].join('/') || '.';
}

export function getParentPath(path: string): string {
  const parts = path.replace(/\\/g, '/').split('/');
  parts.pop();
  return parts.join('/') || '/';
}

export function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+/g, '/');
}

export function getDisplayPath(path: string): string {
  return normalizePath(path);
}

/**
 * Resolve a relative Markdown link (`./sub/other.md`, `../x.md`, `other.md`)
 * against the path of the document containing the link.
 * Returns null for non-relative links (http, anchors, mailto).
 */
export function resolveRelativePath(currentPath: string, href: string): string | null {
  if (!href) return null;
  const lower = href.toLowerCase();
  if (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('mailto:') ||
    href.startsWith('#')
  ) {
    return null;
  }
  // Strip anchor/query from the target
  const clean = href.split('#')[0].split('?')[0];
  if (!clean) return null;

  const dirParts = normalizePath(currentPath).split('/').slice(0, -1);
  const segments = normalizePath(clean).split('/');

  for (const seg of segments) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (dirParts.length > 0) dirParts.pop();
      continue;
    }
    dirParts.push(seg);
  }
  const resolved = dirParts.join('/');
  return resolved || null;
}
