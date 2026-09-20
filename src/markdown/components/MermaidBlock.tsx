import { useEffect, useRef, useState } from 'react';

/**
 * Renders fenced ```mermaid blocks as SVG diagrams.
 * Lazily loads mermaid on first use and handles render failures
 * by showing the raw source instead.
 */
export function MermaidBlock({ code }: { code: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: document.documentElement.getAttribute('data-theme')?.includes('dark')
            ? 'dark'
            : 'default',
        });
        const id = `mermaid-${Math.random().toString(36).slice(2)}`;
        const result = await mermaid.render(id, code);
        if (!cancelled) {
          setSvg(result.svg);
          setFailed(false);
        }
      } catch (error) {
        console.warn('Mermaid render failed:', error);
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code]);

  if (failed) {
    return (
      <div className="mermaid-fallback">
        <div className="code-block-wrapper">
          <div className="code-block-header">
            <span className="code-block-language">mermaid</span>
          </div>
          <div className="code-block-content">
            <pre><code>{code}</code></pre>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="mermaid-block"
      dangerouslySetInnerHTML={{ __html: svg ?? '<div class="mermaid-loading">Loading diagram…</div>' }}
    />
  );
}
