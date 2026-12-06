/**
 * Export the rendered document as a standalone HTML file, and printing
 * support (PDF via the browser print dialog).
 */

const EXPORT_CSS = `
  body { font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
         max-width: 860px; margin: 0 auto; padding: 48px 24px; color: #1f2328; line-height: 1.7; }
  h1, h2, h3, h4 { line-height: 1.3; margin-top: 1.6em; }
  pre { background: #f6f8fa; padding: 12px 16px; border-radius: 8px; overflow-x: auto; font-size: 13.6px; }
  code { font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; }
  :not(pre) > code { background: #f0f1f3; padding: 2px 5px; border-radius: 4px; font-size: 0.9em; }
  blockquote { border-left: 4px solid #d0d7de; margin: 0; padding: 0 1em; color: #57606a; }
  table { border-collapse: collapse; } th, td { border: 1px solid #d0d7de; padding: 6px 13px; }
  img, video { max-width: 100%; border-radius: 8px; }
  video { background: #000; }
  a { color: #0969da; }
`;

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function isLocalMediaUrl(url: string): boolean {
  return (
    url.startsWith('blob:') ||
    url.startsWith('asset:') ||
    url.includes('asset.localhost')
  );
}

async function toDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return await readAsDataUrl(await response.blob());
  } catch {
    return null;
  }
}

export async function inlineMediaSources(html: string): Promise<string> {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const elements = Array.from(doc.body.querySelectorAll('img, video, source'));

  await Promise.all(
    elements.map(async (element) => {
      for (const attribute of ['src', 'poster']) {
        const value = element.getAttribute(attribute);
        if (!value || !isLocalMediaUrl(value)) continue;
        const dataUrl = await toDataUrl(value);
        if (dataUrl) element.setAttribute(attribute, dataUrl);
      }
    })
  );

  return doc.body.innerHTML;
}

export async function exportDocumentAsHtml(title: string, contentHtml: string): Promise<void> {
  const inlinedHtml = await inlineMediaSources(contentHtml);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<style>${EXPORT_CSS}</style>
</head>
<body>
<article>
${inlinedHtml}
</article>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.replace(/\.md$/i, '')}.html`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Rendered HTML lives in the preview pane; grab it for export. */
export function getRenderedHtml(): string | null {
  const el = document.querySelector('.markdown-content-inner');
  return el ? el.innerHTML : null;
}

export function printCurrentDocument(): void {
  window.print();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
