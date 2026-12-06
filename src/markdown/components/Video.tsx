import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../state/appState';
import { cleanImageSrc, resolveImageSrc } from '../../filesystem/imageResolver';

interface VideoProps {
  src?: string;
  alt?: string;
  title?: string;
}

export function Video({ src, alt, title }: VideoProps) {
  const documentPath = useAppStore(
    (s) => s.tabs.find((t) => t.id === s.activeTabId)?.document.path ?? ''
  );
  const rootHandle = useAppStore((s) => s.rootHandle);
  const overrides = useAppStore((s) => s.imageOverrides);
  const registerImages = useAppStore((s) => s.registerImages);

  const inputRef = useRef<HTMLInputElement>(null);
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);
  const [attempted, setAttempted] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const baseName = (cleanImageSrc(src ?? '').split('/').pop() ?? '').toLowerCase();
  const override = baseName ? overrides[baseName] : undefined;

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

    resolveImageSrc(src, documentPath, rootHandle)
      .then((result) => {
        if (cancelled) return;
        setAttempted(result.attempted);
        if (result.url) setResolvedSrc(result.url);
        else {
          setFailed(true);
          console.warn('Video not found', { src, documentPath, tried: result.attempted, folder: rootHandle ? rootHandle.name : null });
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
    registerImages([{ file, names }]);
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
        ⚠️ Unable to load video: {alt || src}
        <span style={{ display: 'block', marginTop: '6px', fontSize: '12px' }}>
          {rootHandle
            ? `Looked for: ${attempted || src} in “${rootHandle.name}” and its subfolders`
            : 'Pick the video file here, or drag video files onto the window. Opening a folder is optional.'}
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
            Choose video file…
          </button>
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="video/*"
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
          height: '140px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '8px',
        }}
        aria-label={alt || 'Loading video'}
      />
    );
  }

  return (
    <video
      src={resolvedSrc}
      title={title || alt}
      controls
      preload="metadata"
      onError={() => setFailed(true)}
      style={{
        maxWidth: '100%',
        borderRadius: '8px',
        background: '#000',
      }}
    />
  );
}
