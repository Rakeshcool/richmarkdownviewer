import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../state/appState';
import { cleanMediaSrc, resolveMediaSrc } from '../../filesystem/mediaResolver';

interface ImageProps {
  src?: string;
  alt?: string;
  title?: string;
  width?: string | number;
  height?: string | number;
}

export function Image({ src, alt, title, width, height }: ImageProps) {
  const documentPath = useAppStore(
    (s) => s.tabs.find((t) => t.id === s.activeTabId)?.document.path ?? ''
  );
  const rootHandle = useAppStore((s) => s.rootHandle);
  const mediaOverrides = useAppStore((s) => s.mediaOverrides);
  const registerMedia = useAppStore((s) => s.registerMedia);

  const inputRef = useRef<HTMLInputElement>(null);
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);
  const [attempted, setAttempted] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const baseName = (cleanMediaSrc(src ?? '').split('/').pop() ?? '').toLowerCase();
  const override = baseName ? mediaOverrides[baseName] : undefined;

  useEffect(() => {
    if (override) {
      setResolvedSrc(override);
      setFailed(false);
      return;
    }

    let cancelled = false;
    setResolvedSrc(null);
    setAttempted(null);
    setFailed(false);

    if (!src) {
      setFailed(true);
      return;
    }

    resolveMediaSrc(src, documentPath, rootHandle)
      .then((result) => {
        if (cancelled) return;
        setAttempted(result.attempted);
        if (result.url) setResolvedSrc(result.url);
        else {
          setFailed(true);
          console.warn('Image not found', { src, documentPath, tried: result.attempted, folder: rootHandle ? rootHandle.name : null });
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [src, documentPath, rootHandle, override]);

  const handlePick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const names =
      baseName && baseName !== file.name.toLowerCase()
        ? [file.name, baseName]
        : [file.name];
    registerMedia([{ file, names }]);
  };

  if (failed) {
    return (
      <span
        style={{
          display: 'inline-block',
          padding: '12px 16px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '8px',
          color: 'var(--text-muted)',
          fontSize: '14px',
        }}
      >
        ⚠️ Unable to load image: {alt || src}
        <span style={{ display: 'block', marginTop: '6px', fontSize: '12px' }}>
          {rootHandle
            ? `Looked for: ${attempted || src} in “${rootHandle.name}” and its subfolders`
            : 'Pick the image file here, or drag image files onto the window. Opening a folder is optional.'}
        </span>
        <span style={{ display: 'block', marginTop: '8px' }}>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            style={{
              padding: '4px 10px',
              fontSize: '12px',
              color: 'var(--text)',
              background: 'var(--background)',
              border: '1px solid var(--border-strong)',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Choose image file…
          </button>
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handlePick}
        />
      </span>
    );
  }

  if (!resolvedSrc) {
    return (
      <span
        style={{
          display: 'inline-block',
          width: '100%',
          height: '80px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '8px',
        }}
        aria-label={alt || 'Loading image'}
      />
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt || ''}
      title={title}
      width={width}
      height={height}
      onError={() => setFailed(true)}
      style={{
        maxWidth: '100%',
        height: 'auto',
        borderRadius: '8px',
      }}
    />
  );
}
