import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { inlineMediaSources } from '../utils/exportHtml';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('inlineMediaSources', () => {
  it('rewrites a blob image source to a data url', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['abc'], { type: 'image/png' }),
    });

    const html = await inlineMediaSources('<p><img src="blob:http://localhost/1" alt="Logo"></p>');

    expect(html).toContain('src="data:image/png;base64,YWJj"');
    expect(html).toContain('alt="Logo"');
    expect(fetchMock).toHaveBeenCalledWith('blob:http://localhost/1');
  });

  it('rewrites video sources and posters from the desktop asset protocol', async () => {
    fetchMock.mockImplementation(async () => ({
      ok: true,
      blob: async () => new Blob(['vid'], { type: 'video/mp4' }),
    }));

    const html = await inlineMediaSources(
      '<video src="http://asset.localhost/a.mp4" poster="asset://localhost/p.png"></video>'
    );

    expect(html).toContain('data:video/mp4;base64,dmlk');
    expect(html).not.toContain('asset.localhost');
    expect(html).not.toContain('asset://');
  });

  it('leaves remote and relative sources alone', async () => {
    const html = await inlineMediaSources(
      '<img src="https://example.com/a.png"><img src="images/b.png">'
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(html).toContain('https://example.com/a.png');
    expect(html).toContain('images/b.png');
  });

  it('keeps the original source when fetching fails', async () => {
    fetchMock.mockRejectedValue(new Error('unavailable'));

    const html = await inlineMediaSources('<img src="blob:http://localhost/broken">');

    expect(html).toContain('src="blob:http://localhost/broken"');
  });
});
