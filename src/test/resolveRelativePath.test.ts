import { describe, it, expect } from 'vitest';
import { resolveRelativePath } from '../filesystem/pathUtils';

describe('resolveRelativePath', () => {
  it('resolves a sibling file', () => {
    expect(resolveRelativePath('docs/intro.md', 'setup.md')).toBe('docs/setup.md');
  });

  it('resolves a subdirectory file', () => {
    expect(resolveRelativePath('docs/intro.md', 'advanced/deep.md')).toBe(
      'docs/advanced/deep.md'
    );
  });

  it('resolves parent-directory links', () => {
    expect(resolveRelativePath('docs/guide/intro.md', '../overview.md')).toBe(
      'docs/overview.md'
    );
  });

  it('resolves explicit ./ links', () => {
    expect(resolveRelativePath('intro.md', './other.md')).toBe('other.md');
  });

  it('strips anchors and queries', () => {
    expect(resolveRelativePath('docs/intro.md', 'other.md#section')).toBe(
      'docs/other.md'
    );
    expect(resolveRelativePath('docs/intro.md', 'other.md?a=b')).toBe(
      'docs/other.md'
    );
  });

  it('rejects external and anchor-only links', () => {
    expect(resolveRelativePath('a.md', 'https://example.com/x.md')).toBeNull();
    expect(resolveRelativePath('a.md', 'http://example.com')).toBeNull();
    expect(resolveRelativePath('a.md', 'mailto:x@y.z')).toBeNull();
    expect(resolveRelativePath('a.md', '#heading')).toBeNull();
    expect(resolveRelativePath('a.md', '')).toBeNull();
  });

  it('does not escape above the root', () => {
    expect(resolveRelativePath('intro.md', '../../outside.md')).toBe('outside.md');
  });

  it('normalizes windows separators', () => {
    expect(resolveRelativePath('docs\\intro.md', 'sub\\page.md')).toBe(
      'docs/sub/page.md'
    );
  });
});
