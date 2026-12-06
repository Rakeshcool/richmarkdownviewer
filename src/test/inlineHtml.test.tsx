import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ChatRenderer } from '../markdown/ChatRenderer';
import { useAppStore } from '../state/appState';

beforeEach(() => {
  useAppStore.setState({ rootHandle: null, mediaOverrides: {} });
});

describe('inline HTML in markdown', () => {
  it('renders a raw html image through the media resolver', async () => {
    useAppStore.setState({ mediaOverrides: { 'logo.webp': 'blob:local-logo' } });
    render(
      <ChatRenderer content={'<p align="center"><img src="docs/logo.webp" alt="Logo" width="300"></p>'} />
    );
    const image = await screen.findByAltText('Logo');
    expect(image.getAttribute('src')).toBe('blob:local-logo');
    expect(image.getAttribute('width')).toBe('300');
    expect(document.querySelector('p')?.getAttribute('align')).toBe('center');
    expect(document.body.textContent).not.toContain('<img');
  });

  it('drops script tags from raw html', () => {
    render(<ChatRenderer content={'<script>window.__pwned = true</script>\n\nvisible text'} />);
    expect(document.querySelector('script')).toBeNull();
    expect(document.body.textContent).toContain('visible text');
  });

  it.each([
    ['iframe', '<iframe src="https://example.com/embed"></iframe>'],
    ['object', '<object data="movie.swf"></object>'],
    ['embed', '<embed src="movie.swf">'],
  ])('drops %s tags', (tag, markup) => {
    render(<ChatRenderer content={`${markup}\n\nvisible text`} />);
    expect(document.querySelector(tag)).toBeNull();
    expect(document.body.textContent).not.toContain(`<${tag}`);
    expect(document.body.textContent).toContain('visible text');
  });
});
