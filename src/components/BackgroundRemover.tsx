import { useState, useCallback, useRef, useEffect, type DragEvent, type ChangeEvent, type KeyboardEvent } from 'react';

const ACCEPTED = '.jpg,.jpeg,.png,.webp,.avif,.gif,.tiff,.bmp,.heif,.heic';

interface BgState {
  file: File | null;
  previewUrl: string | null;
  status: 'idle' | 'processing' | 'done' | 'error';
  resultUrl?: string;
  resultName?: string;
  errorMessage?: string;
}

const INITIAL_STATE: BgState = {
  file: null,
  previewUrl: null,
  status: 'idle',
};

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const CHECKERBOARD: React.CSSProperties = {
  backgroundImage:
    'repeating-conic-gradient(#26262e 0% 25%, #1a1a21 0% 50%)',
  backgroundSize: '16px 16px',
};

export default function BackgroundRemover() {
  const [state, setState] = useState<BgState>(INITIAL_STATE);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Revoke object URLs when the component unmounts.
  useEffect(() => {
    return () => {
      if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
      if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setFile = useCallback((file: File | null) => {
    setState((prev) => {
      if (prev.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      if (prev.resultUrl) URL.revokeObjectURL(prev.resultUrl);
      return {
        ...INITIAL_STATE,
        file,
        previewUrl: file ? URL.createObjectURL(file) : null,
      };
    });
  }, []);

  const onDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      setFile(file);
    } else if (file) {
      setState((prev) => ({ ...prev, status: 'error', errorMessage: 'That file is not an image.' }));
    }
  }, [setFile]);

  const onDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const onFileInput = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFile(file);
      e.target.value = '';
    }
  }, [setFile]);

  const onDropZoneKeyDown = useCallback((e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inputRef.current?.click();
    }
  }, []);

  async function handleProcess() {
    if (!state.file) return;

    setState((prev) => ({ ...prev, status: 'processing', errorMessage: undefined }));

    try {
      const formData = new FormData();
      formData.append('file', state.file);

      const res = await fetch('/api/remove-background', { method: 'POST', body: formData });

      if (!res.ok) {
        const json = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(json.error ?? res.statusText);
      }

      const blob = await res.blob();
      const resultUrl = URL.createObjectURL(blob);

      const disposition = res.headers.get('Content-Disposition') ?? '';
      const match = disposition.match(/filename="([^"]+)"/);
      const resultName = match ? match[1] : 'image-no-bg.png';

      setState((prev) => {
        if (prev.resultUrl) URL.revokeObjectURL(prev.resultUrl);
        return { ...prev, status: 'done', resultUrl, resultName };
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Background removal failed';
      setState((prev) => ({ ...prev, status: 'error', errorMessage: msg }));
    }
  }

  function reset() {
    setFile(null);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <span style={{ fontSize: '24px' }}>🪄</span>
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#e8e8f0' }}>
            Background Remover
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#8888a4' }}>
            Cut the background out of any image — AI-powered, free, and private
          </p>
        </div>
      </div>

      {/* Drop Zone */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Drop an image here or press Enter to browse files"
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onKeyDown={onDropZoneKeyDown}
        onClick={() => inputRef.current?.click()}
        style={{
          border: `2px dashed ${isDragging ? '#7c6af7' : '#2e2e3d'}`,
          borderRadius: '12px',
          padding: state.file ? '20px 24px' : '32px 24px',
          textAlign: 'center',
          cursor: 'pointer',
          background: isDragging ? 'rgba(124, 106, 247, 0.08)' : 'transparent',
          transition: 'all 0.2s ease',
          outlineOffset: '2px',
        }}
      >
        {state.file && state.previewUrl ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', textAlign: 'left' }}>
            <img
              src={state.previewUrl}
              alt={`Preview of ${state.file.name}`}
              style={{
                ...CHECKERBOARD,
                width: '96px',
                height: '96px',
                objectFit: 'contain',
                borderRadius: '8px',
                border: '1px solid #2e2e3d',
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 500, color: '#e8e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {state.file.name}
              </p>
              <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#8888a4' }}>
                {humanSize(state.file.size)} · Click to change file
              </p>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: '32px', marginBottom: '8px' }}>🖼️</div>
            <p style={{ margin: 0, fontSize: '14px', fontWeight: 500, color: '#e8e8f0' }}>
              Drop an image here or click to browse
            </p>
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#8888a4' }}>
              JPG, PNG, WebP, AVIF, GIF, TIFF, BMP, HEIC — up to 50 MB
            </p>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED}
          style={{ display: 'none' }}
          onChange={onFileInput}
        />
      </div>

      {/* Controls & result */}
      {state.file && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {state.errorMessage && (
            <p style={{ margin: 0, fontSize: '13px', color: '#ef4444' }}>⚠ {state.errorMessage}</p>
          )}

          {state.status === 'done' && state.resultUrl ? (
            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
              <figure style={{ margin: 0, flex: '1 1 220px', minWidth: 0 }}>
                <figcaption style={{ fontSize: '12px', color: '#8888a4', marginBottom: '6px' }}>
                  Before
                </figcaption>
                <div style={{ ...CHECKERBOARD, borderRadius: '10px', border: '1px solid #2e2e3d', padding: '8px', display: 'flex', justifyContent: 'center' }}>
                  <img
                    src={state.previewUrl ?? undefined}
                    alt={`Original ${state.file.name}`}
                    style={{ maxWidth: '100%', maxHeight: '260px', objectFit: 'contain' }}
                  />
                </div>
              </figure>
              <figure style={{ margin: 0, flex: '1 1 220px', minWidth: 0 }}>
                <figcaption style={{ fontSize: '12px', color: '#8888a4', marginBottom: '6px' }}>
                  After (transparent PNG)
                </figcaption>
                <div style={{ ...CHECKERBOARD, borderRadius: '10px', border: '1px solid #2e2e3d', padding: '8px', display: 'flex', justifyContent: 'center' }}>
                  <img
                    src={state.resultUrl}
                    alt={`Background removed from ${state.file.name}`}
                    style={{ maxWidth: '100%', maxHeight: '260px', objectFit: 'contain' }}
                  />
                </div>
              </figure>
            </div>
          ) : null}

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            {state.status === 'done' && state.resultUrl ? (
              <a
                href={state.resultUrl}
                download={state.resultName}
                style={{
                  background: '#22c55e',
                  color: '#fff',
                  padding: '10px 24px',
                  borderRadius: '10px',
                  fontSize: '14px',
                  fontWeight: 600,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                ⬇ Download PNG
              </a>
            ) : (
              <button
                onClick={handleProcess}
                disabled={state.status === 'processing'}
                style={{
                  background: state.status === 'processing' ? '#3d3560' : '#7c6af7',
                  color: state.status === 'processing' ? '#9d8fff' : '#fff',
                  padding: '10px 24px',
                  borderRadius: '10px',
                  fontSize: '14px',
                  fontWeight: 600,
                  border: 'none',
                  cursor: state.status === 'processing' ? 'not-allowed' : 'pointer',
                }}
              >
                {state.status === 'processing'
                  ? '⏳ Removing background…'
                  : state.status === 'error'
                    ? '🔁 Try again'
                    : '🪄 Remove background'}
              </button>
            )}

            <button
              onClick={reset}
              style={{
                background: 'transparent',
                border: '1px solid #2e2e3d',
                color: '#8888a4',
                padding: '10px 20px',
                borderRadius: '10px',
                fontSize: '14px',
                cursor: 'pointer',
              }}
            >
              Reset
            </button>

            {state.status === 'processing' && (
              <span style={{ fontSize: '12px', color: '#8888a4' }}>
                The first removal after a server restart can take a few extra seconds…
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}