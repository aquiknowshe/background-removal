import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CanvasStage } from './components/CanvasStage';
import { Filmstrip } from './components/Filmstrip';
import { Header } from './components/Header';
import { InspectorPanel } from './components/InspectorPanel';
import { UploadZone } from './components/UploadZone';
import {
  DEFAULT_BACKGROUND_SETTINGS,
  DEFAULT_REFINE_SETTINGS,
} from './constants';
import type {
  BackgroundSettings,
  BrushToolMode,
  ExportFormat,
  QualityModel,
  RefineSettings,
  StudioPhoto,
} from './types';
import {
  detectWebGpuSupport,
  runAiBackgroundRemoval,
  warmUpModel,
} from './utils/backgroundRemovalService';
import {
  buildForegroundCanvas,
  computeTrimBounds,
  createCanvasFromBlob,
  createCanvasFromImage,
  extractAlphaChannel,
  extractPalettes,
  loadImageElement,
  renderCompositeCanvas,
} from './utils/imageProcessing';

function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode image'));
      },
      format,
      quality
    );
  });
}

function makeDownloadFilename(originalName: string, format: ExportFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'cutout';
  const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
  return `${base}-dissolved.${ext}`;
}

export default function App() {
  const [photos, setPhotos] = useState<StudioPhoto[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [qualityModel, setQualityModel] = useState<QualityModel>('isnet_quint8');
  const [isWebGpuSupported, setIsWebGpuSupported] = useState<boolean | null>(null);
  const [aiStatus, setAiStatus] = useState<'idle' | 'warming' | 'ready'>('idle');

  const [bgSettings, setBgSettings] = useState<BackgroundSettings>(
    DEFAULT_BACKGROUND_SETTINGS
  );
  const [refineSettings, setRefineSettings] = useState<RefineSettings>(
    DEFAULT_REFINE_SETTINGS
  );

  const [brushMode, setBrushMode] = useState<BrushToolMode>('none');
  const [brushSize, setBrushSize] = useState(44);
  const [brushSoftness, setBrushSoftness] = useState(0.35);

  const [exportFormat, setExportFormat] = useState<ExportFormat>('image/png');
  const [exportQuality, setExportQuality] = useState(0.92);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const processingLockRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Detect WebGPU capability once and warm up AI model silently after paint
  useEffect(() => {
    detectWebGpuSupport().then((supported) => {
      if (isMountedRef.current) setIsWebGpuSupported(supported);
    });
    const timer = window.setTimeout(() => {
      setAiStatus('warming');
      warmUpModel(qualityModel).then((ok) => {
        if (isMountedRef.current) {
          setAiStatus(ok ? 'ready' : 'idle');
        }
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [qualityModel]);

  const updatePhoto = useCallback(
    (id: string, updater: (prev: StudioPhoto) => StudioPhoto) => {
      setPhotos((prev) => prev.map((p) => (p.id === id ? updater(p) : p)));
    },
    []
  );

  const enqueueFiles = useCallback((files: File[]) => {
    const valid = files.filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) return;

    const newItems: StudioPhoto[] = valid.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name || 'pasted-image.png',
      fileSize: file.size,
      originalUrl: URL.createObjectURL(file),
      width: 0,
      height: 0,
      status: 'queued',
      progress: 0,
      progressStage: 'Queued…',
      undoStack: [],
      redoStack: [],
      subjectPalette: [],
      smartBackdropPalette: [],
    }));

    setPhotos((prev) => [...prev, ...newItems]);
    setActiveId((curr) => curr ?? newItems[0].id);
  }, []);

  const enqueueSample = useCallback(
    async (sample: { name: string; url: string }) => {
      try {
        const res = await fetch(sample.url);
        const blob = await res.blob();
        const file = new File([blob], sample.name, { type: blob.type || 'image/jpeg' });
        enqueueFiles([file]);
      } catch (err) {
        console.error('Failed to load sample photo:', err);
      }
    },
    [enqueueFiles]
  );

  // Global Ctrl+V paste support
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        enqueueFiles(files);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [enqueueFiles]);

  // Process queued photos sequentially so GPU/WASM memory stays clean
  useEffect(() => {
    const nextQueued = photos.find((p) => p.status === 'queued');
    if (!nextQueued || processingLockRef.current) return;

    processingLockRef.current = true;

    const processPhoto = async (item: StudioPhoto) => {
      const startTime = performance.now();
      try {
        updatePhoto(item.id, (p) => ({
          ...p,
          status: 'processing',
          progress: 5,
          progressStage: 'Preparing image…',
          errorMessage: undefined,
        }));

        const img = await loadImageElement(item.originalUrl);
        if (!isMountedRef.current) return;

        const originalCanvas = createCanvasFromImage(img);
        const width = originalCanvas.width;
        const height = originalCanvas.height;

        updatePhoto(item.id, (p) => ({
          ...p,
          width,
          height,
          originalCanvas,
          progress: 15,
          progressStage: 'Loading AI model…',
        }));

        // Run inference directly on the prepared canvas (zero-copy RGBA8)
        const resultBlob = await runAiBackgroundRemoval(
          originalCanvas,
          qualityModel,
          ({ progress, stage }) => {
            if (isMountedRef.current) {
              updatePhoto(item.id, (p) => ({
                ...p,
                progress,
                progressStage: stage,
              }));
            }
          }
        );

        if (!isMountedRef.current) return;
        setAiStatus('ready');

        const aiCanvas = await createCanvasFromBlob(resultBlob, width, height);
        const baseAlpha = extractAlphaChannel(aiCanvas);
        const workingAlpha = new Uint8ClampedArray(baseAlpha);
        const trimBounds = computeTrimBounds(workingAlpha, width, height);
        const { subjectPalette, smartBackdropPalette } = extractPalettes(
          originalCanvas,
          workingAlpha
        );

        const elapsed = performance.now() - startTime;
        processingLockRef.current = false;
        updatePhoto(item.id, (p) => ({
          ...p,
          status: 'done',
          progress: 100,
          progressStage: 'Done',
          processingTimeMs: elapsed,
          aiCanvas,
          baseAlpha,
          workingAlpha,
          undoStack: [],
          redoStack: [],
          trimBounds,
          subjectPalette,
          smartBackdropPalette,
        }));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Background removal failed';
        processingLockRef.current = false;
        if (isMountedRef.current) {
          updatePhoto(item.id, (p) => ({
            ...p,
            status: 'error',
            errorMessage: message,
          }));
        }
      } finally {
        processingLockRef.current = false;
      }
    };

    void processPhoto(nextQueued);
  }, [photos, qualityModel, updatePhoto]);

  const handleRerunPhoto = useCallback(
    (id: string) => {
      updatePhoto(id, (p) => ({
        ...p,
        status: 'queued',
        progress: 0,
        progressStage: 'Queued…',
        errorMessage: undefined,
      }));
    },
    [updatePhoto]
  );

  const handleRemovePhoto = useCallback(
    (id: string) => {
      setPhotos((prev) => {
        const target = prev.find((p) => p.id === id);
        if (target?.originalUrl.startsWith('blob:')) {
          URL.revokeObjectURL(target.originalUrl);
        }
        const remaining = prev.filter((p) => p.id !== id);
        setActiveId((curr) =>
          curr === id ? (remaining[0]?.id ?? null) : curr
        );
        return remaining;
      });
    },
    []
  );

  const handleCommitMask = useCallback(
    (photoId: string, nextAlpha: Uint8ClampedArray) => {
      updatePhoto(photoId, (p) => {
        if (!p.workingAlpha) return p;
        const nextUndo = [...p.undoStack.slice(-19), p.workingAlpha];
        return {
          ...p,
          workingAlpha: nextAlpha,
          undoStack: nextUndo,
          redoStack: [],
          trimBounds: computeTrimBounds(nextAlpha, p.width, p.height),
        };
      });
    },
    [updatePhoto]
  );

  const handleUndo = useCallback(
    (photoId: string) => {
      updatePhoto(photoId, (p) => {
        if (p.undoStack.length === 0 || !p.workingAlpha) return p;
        const previous = p.undoStack[p.undoStack.length - 1];
        return {
          ...p,
          workingAlpha: previous,
          undoStack: p.undoStack.slice(0, -1),
          redoStack: [...p.redoStack, p.workingAlpha],
          trimBounds: computeTrimBounds(previous, p.width, p.height),
        };
      });
    },
    [updatePhoto]
  );

  const handleRedo = useCallback(
    (photoId: string) => {
      updatePhoto(photoId, (p) => {
        if (p.redoStack.length === 0 || !p.workingAlpha) return p;
        const next = p.redoStack[p.redoStack.length - 1];
        return {
          ...p,
          workingAlpha: next,
          undoStack: [...p.undoStack, p.workingAlpha],
          redoStack: p.redoStack.slice(0, -1),
          trimBounds: computeTrimBounds(next, p.width, p.height),
        };
      });
    },
    [updatePhoto]
  );

  const handleResetMask = useCallback(
    (photoId: string) => {
      updatePhoto(photoId, (p) => {
        if (!p.baseAlpha || !p.workingAlpha) return p;
        const resetAlpha = new Uint8ClampedArray(p.baseAlpha);
        return {
          ...p,
          workingAlpha: resetAlpha,
          undoStack: [...p.undoStack.slice(-19), p.workingAlpha],
          redoStack: [],
          trimBounds: computeTrimBounds(resetAlpha, p.width, p.height),
        };
      });
    },
    [updatePhoto]
  );

  const activePhoto = photos.find((p) => p.id === activeId) ?? photos[0] ?? null;

  // Keyboard shortcuts for Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!activePhoto || activePhoto.status !== 'done') return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo(activePhoto.id);
      } else if (
        (e.key.toLowerCase() === 'z' && e.shiftKey) ||
        e.key.toLowerCase() === 'y'
      ) {
        e.preventDefault();
        handleRedo(activePhoto.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePhoto, handleUndo, handleRedo]);

  const buildExportBlob = useCallback(
    async (photo: StudioPhoto, format: ExportFormat): Promise<Blob> => {
      if (!photo.originalCanvas || !photo.aiCanvas || !photo.workingAlpha) {
        throw new Error('Photo not ready');
      }
      const fg = buildForegroundCanvas(
        photo.originalCanvas,
        photo.workingAlpha,
        refineSettings.feather,
        refineSettings.edgeContrast
      );

      let customImg: HTMLImageElement | null = null;
      if (bgSettings.mode === 'image' && bgSettings.customImageUrl) {
        customImg = await loadImageElement(bgSettings.customImageUrl);
      }

      // If exporting JPEG on transparent mode, fill white background cleanly
      const effectiveBg: BackgroundSettings =
        format === 'image/jpeg' && bgSettings.mode === 'transparent'
          ? { ...bgSettings, mode: 'solid', solidColor: '#ffffff' }
          : bgSettings;

      const rendered = await renderCompositeCanvas(
        photo,
        fg,
        effectiveBg,
        refineSettings,
        customImg
      );
      return canvasToBlob(rendered, format, exportQuality);
    },
    [bgSettings, refineSettings, exportQuality]
  );

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadCurrent = async () => {
    if (!activePhoto || activePhoto.status !== 'done') return;
    const blob = await buildExportBlob(activePhoto, exportFormat);
    triggerBlobDownload(blob, makeDownloadFilename(activePhoto.name, exportFormat));
  };

  const handleCopyCurrent = async (): Promise<boolean> => {
    if (!activePhoto || activePhoto.status !== 'done') return false;
    try {
      const pngBlob = await buildExportBlob(activePhoto, 'image/png');
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': pngBlob }),
      ]);
      return true;
    } catch (err) {
      console.error('Clipboard copy failed:', err);
      return false;
    }
  };

  const handleDownloadAll = async () => {
    const donePhotos = photos.filter((p) => p.status === 'done');
    for (const p of donePhotos) {
      const blob = await buildExportBlob(p, exportFormat);
      triggerBlobDownload(blob, makeDownloadFilename(p.name, exportFormat));
      await new Promise((r) => setTimeout(r, 180));
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) enqueueFiles(files);
    e.target.value = '';
  };

  const handleStudioDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) enqueueFiles(files);
  };

  const readyCount = photos.filter((p) => p.status === 'done').length;

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleStudioDrop}
      className="flex h-dvh w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100"
    >
      <Header
        qualityModel={qualityModel}
        onChangeModel={setQualityModel}
        hasPhotos={photos.length > 0}
        onUploadClick={() => fileInputRef.current?.click()}
        isWebGpuSupported={isWebGpuSupported}
        aiStatus={aiStatus}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileInputChange}
        className="hidden"
      />

      {!activePhoto ? (
        <UploadZone
          onFilesSelected={enqueueFiles}
          onSampleSelected={enqueueSample}
          onBrowseClick={() => fileInputRef.current?.click()}
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <CanvasStage
              photo={activePhoto}
              bgSettings={bgSettings}
              refineSettings={refineSettings}
              brushMode={brushMode}
              onBrushModeChange={setBrushMode}
              brushSize={brushSize}
              brushSoftness={brushSoftness}
              onCommitMask={handleCommitMask}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onResetMask={handleResetMask}
              onRetry={handleRerunPhoto}
            />

            <InspectorPanel
              photo={activePhoto}
              readyCount={readyCount}
              bgSettings={bgSettings}
              onChangeBg={setBgSettings}
              refineSettings={refineSettings}
              onChangeRefine={setRefineSettings}
              brushMode={brushMode}
              onBrushModeChange={setBrushMode}
              brushSize={brushSize}
              onBrushSizeChange={setBrushSize}
              brushSoftness={brushSoftness}
              onBrushSoftnessChange={setBrushSoftness}
              exportFormat={exportFormat}
              onExportFormatChange={setExportFormat}
              exportQuality={exportQuality}
              onExportQualityChange={setExportQuality}
              onDownloadCurrent={handleDownloadCurrent}
              onCopyCurrent={handleCopyCurrent}
              onDownloadAll={handleDownloadAll}
            />
          </div>

          <Filmstrip
            photos={photos}
            activeId={activePhoto.id}
            onSelect={setActiveId}
            onRemove={handleRemovePhoto}
            onRerun={handleRerunPhoto}
            onAddMore={() => fileInputRef.current?.click()}
          />
        </div>
      )}
    </div>
  );
}
