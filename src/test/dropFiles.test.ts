import { describe, it, expect } from 'vitest';
import { filterMarkdownPaths, filterMarkdownFiles } from '../utils/dropFiles';

describe('filterMarkdownPaths (desktop drop)', () => {
  it('keeps only .md files from mixed paths', () => {
    const paths = [
      'C:\\notes\\readme.md',
      'C:\\notes\\photo.png',
      '/home/user/docs/info.md',
    ];
    expect(filterMarkdownPaths(paths)).toEqual([
      'C:\\notes\\readme.md',
      '/home/user/docs/info.md',
    ]);
  });

  it('accepts .markdown extension', () => {
    expect(filterMarkdownPaths(['/tmp/notes.markdown'])).toEqual([
      '/tmp/notes.markdown',
    ]);
  });

  it('is case-insensitive', () => {
    expect(filterMarkdownPaths(['C:\\a\\FILE.MD'])).toEqual(['C:\\a\\FILE.MD']);
  });

  it('rejects files whose directory names contain dots', () => {
    // The extension must come from the file name, not the path
    expect(filterMarkdownPaths(['D:\\my.notes\\diagram'])).toEqual([]);
    expect(filterMarkdownPaths(['D:\\my.notes\\doc.md'])).toEqual([
      'D:\\my.notes\\doc.md',
    ]);
  });

  it('returns empty for non-markdown-only drops', () => {
    expect(filterMarkdownPaths(['a.txt', 'b.pdf', 'c'])).toEqual([]);
  });

  it('handles empty input', () => {
    expect(filterMarkdownPaths([])).toEqual([]);
  });
});

describe('filterMarkdownFiles (browser drop)', () => {
  it('keeps only markdown File objects', () => {
    const files = [
      { name: 'guide.md', size: 10 },
      { name: 'image.png', size: 20 },
      { name: 'SETUP.Markdown', size: 30 },
    ];
    expect(filterMarkdownFiles(files)).toEqual([files[0], files[2]]);
  });

  it('returns empty for empty input', () => {
    expect(filterMarkdownFiles([])).toEqual([]);
  });
});
