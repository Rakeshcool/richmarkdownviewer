import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  cleanMediaSrc,
  releaseFolderImages,
  resolveMediaPath,
  resolveMediaSrc,
} from '../filesystem/mediaResolver';
import { useAppStore } from '../state/appState';

type FakeEntry =
  | { kind: 'file'; name: string; content: string }
  | { kind: 'dir'; name: string; children: FakeEntry[] };

function file(name: string, content = 'x'): FakeEntry {
  return { kind: 'file', name, content };
}

function directory(name: string, children: FakeEntry[]): FakeEntry {
  return { kind: 'dir', name, children };
}

function makeHandle(entry: FakeEntry): any {
  if (entry.kind === 'file') {
    return {
      kind: 'file',
      name: entry.name,
      async getFile() {
        return { name: entry.name, text: async () => entry.content };
      },
    };
  }

  const find = (name: string, kind: 'dir' | 'file') =>
    entry.children.find((c) => c.kind === kind && c.name === name);

  return {
    kind: 'directory',
    name: entry.name,
    async getDirectoryHandle(name: string) {
      const hit = find(name, 'dir');
      if (!hit) throw new Error('NotFoundError');
      return makeHandle(hit);
    },
    async getFileHandle(name: string) {
      const hit = find(name, 'file');
      if (!hit) throw new Error('NotFoundError');
      return makeHandle(hit);
    },
    entries() {
      return (async function* () {
        for (const child of entry.children) {
          yield [child.name, makeHandle(child)];
        }
      })();
    },
  };
}

const root = makeHandle(
  directory('workspace', [
    file('notes.md'),
    directory('images', [
      file('logo.svg'),
      directory('nested', [file('badge.svg')]),
    ]),
  ])
);

let createdCount = 0;
let revoked: string[] = [];

beforeEach(() => {
  releaseFolderImages(root);
  createdCount = 0;
  revoked = [];
  useAppStore.setState({ rootHandle: null });
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: () => {
      createdCount++;
      return 'blob:local-image';
    },
    revokeObjectURL: (url: string) => {
      revoked.push(url);
    },
  });
});

describe('cleanMediaSrc', () => {
  it('strips query and fragment and decodes escapes', () => {
    expect(cleanMediaSrc('./my%20pic.png?v=2#top')).toBe('./my pic.png');
  });

  it('returns the input when decoding fails', () => {
    expect(cleanMediaSrc('bad%2')).toBe('bad%2');
  });
});

describe('resolveMediaPath', () => {
  it('resolves relative paths against the document directory', () => {
    expect(resolveMediaPath('notes/a.md', 'images/logo.svg')).toBe('notes/images/logo.svg');
    expect(resolveMediaPath('notes/a.md', '../images/logo.svg')).toBe('images/logo.svg');
    expect(resolveMediaPath('a.md', 'images/logo.svg')).toBe('images/logo.svg');
  });

  it('treats root-relative paths as workspace relative in the browser', () => {
    expect(resolveMediaPath('notes/a.md', '/images/logo.svg')).toBe('images/logo.svg');
  });

  it('returns null for anchors and empty values', () => {
    expect(resolveMediaPath('a.md', '')).toBeNull();
    expect(resolveMediaPath('a.md', '#section')).toBeNull();
  });
});

describe('resolveMediaSrc', () => {
  it('passes external sources through untouched', async () => {
    expect(await resolveMediaSrc('https://example.com/a.png', 'a.md', root)).toEqual({
      url: 'https://example.com/a.png',
      attempted: null,
    });
  });

  it('reads an image from the opened folder', async () => {
    const result = await resolveMediaSrc('images/logo.svg', 'notes.md', root);
    expect(result.url).toBe('blob:local-image');
    expect(result.attempted).toBe('images/logo.svg');
  });

  it('reads an image from a nested folder', async () => {
    const result = await resolveMediaSrc('images/nested/badge.svg', 'notes.md', root);
    expect(result.url).toBe('blob:local-image');
  });

  it('matches file names regardless of case', async () => {
    const result = await resolveMediaSrc('IMAGES/LOGO.SVG', 'notes.md', root);
    expect(result.url).toBe('blob:local-image');
  });

  it('does not search other folders for a matching file name', async () => {
    const result = await resolveMediaSrc('missing/dir/badge.svg', 'notes.md', root);
    expect(result).toEqual({ url: null, attempted: 'missing/dir/badge.svg' });
  });

  it('keeps same-named images in different folders distinct', async () => {
    const a = await resolveMediaSrc('images/logo.svg', 'notes.md', root);
    const b = await resolveMediaSrc('images/nested/logo.svg', 'notes.md', root);
    expect(a.url).toBe('blob:local-image');
    expect(b.url).toBeNull();
    expect(b.attempted).toBe('images/nested/logo.svg');
  });

  it('reports the attempted path when no folder is open', async () => {
    expect(await resolveMediaSrc('images/logo.svg', 'notes.md', null)).toEqual({
      url: null,
      attempted: 'images/logo.svg',
    });
  });

  it('reports the attempted path when the image does not exist', async () => {
    expect(await resolveMediaSrc('images/nope.png', 'notes.md', root)).toEqual({
      url: null,
      attempted: 'images/nope.png',
    });
  });
});

describe('releaseFolderImages', () => {
  it('revokes the urls cached for a folder and drops the cache', async () => {
    await resolveMediaSrc('images/logo.svg', 'notes.md', root);
    expect(createdCount).toBe(1);

    releaseFolderImages(root);
    expect(revoked).toEqual(['blob:local-image']);

    await resolveMediaSrc('images/logo.svg', 'notes.md', root);
    expect(createdCount).toBe(2);
  });

  it('ignores a null handle and an unknown handle', () => {
    releaseFolderImages(null);
    releaseFolderImages(makeHandle(directory('other', [file('x.md')])));
    expect(revoked).toEqual([]);
  });
});

describe('store root handle', () => {
  it('revokes the previous folder images when the folder changes', async () => {
    const other = makeHandle(directory('other', [file('x.md')]));
    useAppStore.setState({ rootHandle: root });
    await resolveMediaSrc('images/logo.svg', 'notes.md', root);

    useAppStore.getState().setRootHandle(other);

    expect(useAppStore.getState().rootHandle).toBe(other);
    expect(revoked).toEqual(['blob:local-image']);
  });

  it('revokes the folder images when the folder closes', async () => {
    useAppStore.setState({ rootHandle: root });
    await resolveMediaSrc('images/logo.svg', 'notes.md', root);

    useAppStore.getState().setRootHandle(null);

    expect(useAppStore.getState().rootHandle).toBeNull();
    expect(revoked).toEqual(['blob:local-image']);
  });
});
