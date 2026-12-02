import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  AlertTriangle,
  Columns2,
  Eraser,
  Hand,
  Loader2,
  Maximize2,
  Paintbrush,
  Redo2,
  RotateCcw,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BackgroundSettings,
  BrushToolMode,
  RefineSettings,
  StudioPhoto,
} from '../types';
import {
  applyBrushPoints,
  buildForegroundCanvas,
  computeOutputGeometry,
  loadImageElement,
  renderCompositeCanvas,
} from '../utils/imageProcessing';

interface CanvasStageProps {
  photo: StudioPhoto;
  bgSettings: BackgroundSettings;
  refineSettings: RefineSettings;
  brushMode: BrushToolMode;
  onBrushModeChange: (mode: BrushToolMode) => void;
  brushSize: number;
  brushSoftness: number;
  onCommitMask: (photoId: string, nextAlpha: Uint8ClampedArray) => void;
  onUndo: (photoId: string) => void;
  onRedo: (photoId: string) => void;
  onResetMask: (photoId: string) => void;
  onRetry: (photoId: string) => void;
}

export function CanvasStage({
  photo,
  bgSettings,
  refineSettings,
  brushMode,
  onBrushModeChange,
  brushSize,
  brushSoftness,
  onCommitMask,
  onUndo,
  onRedo,
  onResetMask,
  onRetry,
}: CanvasStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const resultCanvasRef = useRef<HTMLCanvasElement>(null);
  const originalAlignedCanvasRef = useRef<HTMLCanvasElement>(null);

  const [stageSize, setStageSize] = useState({ width: 800, height: 600 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [splitView, setSplitView] = useState(false);
  const [splitPercent, setSplitPercent] = useState(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [customBgImg, setCustomBgImg] = useState<HTMLImageElement | null>(null);

  // Live stroke state (kept in ref + local alpha preview for 60fps painting)
  const [liveAlpha, setLiveAlpha] = useState<Uint8ClampedArray | null>(null);
  const liveAlphaRef = useRef<Uint8ClampedArray | null>(null);
  const isBrushingRef = useRef(false);
  const lastBrushPtRef = useRef<{ x: number; y: number } | null>(null);
  const isPanningRef = useRef(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);

  // Track stage container size
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setStageSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Reset zoom/pan when switching photos
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setLiveAlpha(null);
    liveAlphaRef.current = null;
  }, [photo.id]);

  // Load custom background image when set
  useEffect(() => {
    if (bgSettings.mode !== 'image' || !bgSettings.customImageUrl) {
      setCustomBgImg(null);
      return;
    }
    let cancelled = false;
    loadImageElement(bgSettings.customImageUrl)
      .then((img) => {
        if (!cancelled) setCustomBgImg(img);
      })
      .catch(() => {
        if (!cancelled) setCustomBgImg(null);
      });
    return () => {
      cancelled = true;
    };
  }, [bgSettings.mode, bgSettings.customImageUrl]);

  const activeAlpha = liveAlpha ?? photo.workingAlpha;

  const geometry = useMemo(
    () =>
      computeOutputGeometry(
        photo.width || 1,
        photo.height || 1,
        photo.trimBounds,
        refineSettings
      ),
    [photo.width, photo.height, photo.trimBounds, refineSettings]
  );

  // Fit-to-stage scale
  const fitScale = useMemo(() => {
    const padX = 64;
    const padY = 96;
    const availW = Math.max(200, stageSize.width - padX);
    const availH = Math.max(200, stageSize.height - padY);
    return Math.min(availW / geometry.outW, availH / geometry.outH, 1.5);
  }, [stageSize.width, stageSize.height, geometry.outW, geometry.outH]);

  const displayScale = fitScale * zoom;
  const displayWidth = Math.max(1, Math.round(geometry.outW * displayScale));
  const displayHeight = Math.max(1, Math.round(geometry.outH * displayScale));

  // Build foreground canvas when mask or refine settings change
  const foregroundCanvas = useMemo(() => {
    if (
      photo.status !== 'done' ||
      !photo.originalCanvas ||
      !activeAlpha
    ) {
      return null;
    }
    return buildForegroundCanvas(
      photo.originalCanvas,
      activeAlpha,
      refineSettings.feather,
      refineSettings.edgeContrast
    );
  }, [
    photo.status,
    photo.originalCanvas,
    activeAlpha,
    refineSettings.feather,
    refineSettings.edgeContrast,
  ]);

  // Render composite canvas onto visible resultCanvasRef
  useEffect(() => {
    if (!foregroundCanvas || !resultCanvasRef.current) return;
    let cancelled = false;
    renderCompositeCanvas(
      photo,
      foregroundCanvas,
      bgSettings,
      refineSettings,
      customBgImg
    ).then((rendered) => {
      if (cancelled || !resultCanvasRef.current) return;
      const target = resultCanvasRef.current;
      target.width = rendered.width;
      target.height = rendered.height;
      const ctx = target.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, target.width, target.height);
        ctx.drawImage(rendered, 0, 0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [photo, foregroundCanvas, bgSettings, refineSettings, customBgImg]);

  // Render aligned original photo for Before/After Split View
  useEffect(() => {
    if (!splitView || !photo.originalCanvas || !originalAlignedCanvasRef.current) return;
    const target = originalAlignedCanvasRef.current;
    target.width = geometry.outW;
    target.height = geometry.outH;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, geometry.outW, geometry.outH);
    ctx.drawImage(
      photo.originalCanvas,
      geometry.srcX,
      geometry.srcY,
      geometry.srcW,
      geometry.srcH,
      geometry.drawX,
      geometry.drawY,
      geometry.drawW,
      geometry.drawH
    );
  }, [splitView, photo.originalCanvas, geometry]);

  // Map pointer position to photo pixel coordinates
  const clientToPhotoCoords = useCallback(
    (clientX: number, clientY: number) => {
      const canvasEl = resultCanvasRef.current;
      if (!canvasEl) return null;
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const ox = ((clientX - rect.left) / rect.width) * geometry.outW;
      const oy = ((clientY - rect.top) / rect.height) * geometry.outH;
      const px = ox - geometry.drawX + geometry.srcX;
      const py = oy - geometry.drawY + geometry.srcY;
      return { x: px, y: py };
    },
    [geometry]
  );

  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (photo.status !== 'done') return;

    // Middle click or hand tool -> Pan
    if (brushMode === 'none' || e.button === 1) {
      isPanningRef.current = true;
      panStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (e.button !== 0 || !photo.workingAlpha) return;
    const pt = clientToPhotoCoords(e.clientX, e.clientY);
    if (!pt) return;

    isBrushingRef.current = true;
    lastBrushPtRef.current = pt;
    e.currentTarget.setPointerCapture(e.pointerId);

    const base = new Uint8ClampedArray(photo.workingAlpha);
    const updated = applyBrushPoints(
      base,
      photo.width,
      photo.height,
      [pt],
      brushSize / 2,
      brushSoftness,
      brushMode
    );
    liveAlphaRef.current = updated;
    setLiveAlpha(updated);
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const stageRect = stageRef.current?.getBoundingClientRect();
    if (stageRect) {
      setCursorPos({
        x: e.clientX - stageRect.left,
        y: e.clientY - stageRect.top,
      });
    }

    if (isDraggingSplit && resultCanvasRef.current) {
      const rect = resultCanvasRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      setSplitPercent(Math.max(2, Math.min(98, pct)));
      return;
    }

    if (isPanningRef.current && panStartRef.current) {
      setPan({
        x: panStartRef.current.panX + (e.clientX - panStartRef.current.x),
        y: panStartRef.current.panY + (e.clientY - panStartRef.current.y),
      });
      return;
    }

    if (!isBrushingRef.current || !liveAlphaRef.current) return;
    const pt = clientToPhotoCoords(e.clientX, e.clientY);
    if (!pt) return;

    const prev = lastBrushPtRef.current ?? pt;
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    const step = Math.max(2, (brushSize / 2) * 0.25);
    const steps = Math.max(1, Math.ceil(dist / step));
    const interpolated: { x: number; y: number }[] = [];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      interpolated.push({
        x: prev.x + (pt.x - prev.x) * t,
        y: prev.y + (pt.y - prev.y) * t,
      });
    }
    lastBrushPtRef.current = pt;

    const updated = applyBrushPoints(
      liveAlphaRef.current,
      photo.width,
      photo.height,
      interpolated,
      brushSize / 2,
      brushSoftness,
      brushMode
    );
    liveAlphaRef.current = updated;
    setLiveAlpha(updated);
  };

  const handleCanvasPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isDraggingSplit) {
      setIsDraggingSplit(false);
    }
    if (isPanningRef.current) {
      isPanningRef.current = false;
      panStartRef.current = null;
    }
    if (isBrushingRef.current) {
      isBrushingRef.current = false;
      lastBrushPtRef.current = null;
      const finalMask = liveAlphaRef.current;
      liveAlphaRef.current = null;
      setLiveAlpha(null);
      if (finalMask) {
        onCommitMask(photo.id, finalMask);
      }
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || brushMode === 'none') {
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      setZoom((z) => Math.max(0.25, Math.min(4, Number((z + delta).toFixed(2)))));
    }
  };

  const brushCursorPx = Math.max(8, brushSize * displayScale);
  const canUndo = photo.undoStack.length > 0;
  const canRedo = photo.redoStack.length > 0;

  return (
    <div
      ref={stageRef}
      onWheel={handleWheel}
      onPointerMove={handleCanvasPointerMove}
      onPointerLeave={() => setCursorPos(null)}
      onPointerUp={handleCanvasPointerUp}
      className="relative flex flex-1 items-center justify-center overflow-hidden bg-zinc-950 select-none"
      style={{
        backgroundImage:
          'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.06) 1px, transparent 0)',
        backgroundSize: '24px 24px',
      }}
    >
      {/* Processing or Queued state */}
      {(photo.status === 'processing' || photo.status === 'queued') && (
        <div className="relative flex max-h-[80%] max-w-[85%] items-center justify-center overflow-hidden rounded-2xl border border-zinc-800 shadow-2xl">
          <img
            src={photo.originalUrl}
            alt={photo.name}
            className="max-h-[65vh] max-w-full object-contain opacity-45 blur-[2px]"
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/60 p-6 backdrop-blur-sm">
            <div className="w-full max-w-xs space-y-3 rounded-2xl border border-zinc-700/80 bg-zinc-900/95 p-5 text-center shadow-2xl">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  {photo.status === 'queued' ? 'Queued…' : 'Removing Background'}
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {photo.progressStage || 'Initializing AI model…'}
                </p>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-300"
                  style={{ width: `${Math.max(4, photo.progress)}%` }}
                />
              </div>
              <p className="text-[11px] font-medium text-zinc-500">
                {photo.progress}% • 100% on-device
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Error state */}
      {photo.status === 'error' && (
        <div className="max-w-sm rounded-2xl border border-rose-500/30 bg-zinc-900/90 p-6 text-center shadow-2xl">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-white">
            Could not process image
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {photo.errorMessage || 'An unexpected error occurred in the browser AI engine.'}
          </p>
          <button
            type="button"
            onClick={() => onRetry(photo.id)}
            className="mt-4 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-500"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Done state: Interactive Canvas */}
      {photo.status === 'done' && (
        <>
          <div
            onPointerDown={handleCanvasPointerDown}
            className={`relative overflow-hidden rounded-xl shadow-2xl ring-1 ring-white/10 ${
              bgSettings.mode === 'transparent' ? 'checkerboard' : 'bg-zinc-900'
            } ${
              brushMode !== 'none'
                ? 'cursor-none'
                : zoom > 1 || pan.x !== 0 || pan.y !== 0
                  ? 'cursor-grab active:cursor-grabbing'
                  : 'cursor-default'
            }`}
            style={{
              width: displayWidth,
              height: displayHeight,
              transform: `translate(${pan.x}px, ${pan.y}px)`,
            }}
          >
            <canvas
              ref={resultCanvasRef}
              className="block h-full w-full"
            />

            {/* Before / After Split Overlay */}
            {splitView && brushMode === 'none' && (
              <>
                <div
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                >
                  <canvas
                    ref={originalAlignedCanvasRef}
                    className="block h-full w-full"
                  />
                  <span className="absolute top-3 left-3 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-200 backdrop-blur">
                    Original
                  </span>
                </div>
                <span className="pointer-events-none absolute top-3 right-3 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-violet-300 backdrop-blur">
                  Cutout
                </span>

                {/* Split handle */}
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setIsDraggingSplit(true);
                  }}
                  className="absolute inset-y-0 z-20 w-0.5 cursor-ew-resize bg-white shadow-[0_0_8px_rgba(0,0,0,0.6)]"
                  style={{ left: `${splitPercent}%` }}
                >
                  <div className="absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-200 bg-zinc-950/90 text-white shadow-lg">
                    <Columns2 className="h-3.5 w-3.5" />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Custom Brush Cursor */}
          {brushMode !== 'none' && cursorPos && (
            <div
              className={`pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-sm ${
                brushMode === 'erase'
                  ? 'border-rose-400 bg-rose-500/15'
                  : 'border-emerald-400 bg-emerald-500/15'
              }`}
              style={{
                left: cursorPos.x,
                top: cursorPos.y,
                width: brushCursorPx,
                height: brushCursorPx,
              }}
            />
          )}

          {/* Top-left info pill */}
          <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-full border border-zinc-800/90 bg-zinc-900/85 px-3 py-1 text-[11px] text-zinc-300 backdrop-blur">
            <span className="max-w-[140px] truncate font-medium text-white">
              {photo.name}
            </span>
            <span className="text-zinc-500">•</span>
            <span>
              {geometry.outW} × {geometry.outH}px
            </span>
            {photo.processingTimeMs !== undefined && (
              <>
                <span className="hidden text-zinc-500 sm:inline">•</span>
                <span className="hidden text-emerald-400 sm:inline">
                  {(photo.processingTimeMs / 1000).toFixed(1)}s
                </span>
              </>
            )}
          </div>

          {/* Floating Bottom Control Bar */}
          <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-1.5 shadow-2xl backdrop-blur-md">
            {/* Tool mode buttons */}
            <button
              type="button"
              onClick={() => onBrushModeChange('none')}
              title="Pan & Inspect"
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                brushMode === 'none'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Hand className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">View</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSplitView(false);
                onBrushModeChange(brushMode === 'erase' ? 'none' : 'erase');
              }}
              title="Erase Brush"
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                brushMode === 'erase'
                  ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Erase</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSplitView(false);
                onBrushModeChange(brushMode === 'restore' ? 'none' : 'restore');
              }}
              title="Restore Brush"
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                brushMode === 'restore'
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Paintbrush className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Restore</span>
            </button>

            <div className="mx-1 h-4 w-px bg-zinc-800" />

            {/* Undo / Redo / Reset */}
            <button
              type="button"
              disabled={!canUndo}
              onClick={() => onUndo(photo.id)}
              title="Undo brush stroke"
              className="rounded-xl p-1.5 text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={() => onRedo(photo.id)}
              title="Redo brush stroke"
              className="rounded-xl p-1.5 text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            {canUndo && (
              <button
                type="button"
                onClick={() => onResetMask(photo.id)}
                title="Reset manual edits back to AI cutout"
                className="rounded-xl p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}

            <div className="mx-1 h-4 w-px bg-zinc-800" />

            {/* Split Compare */}
            <button
              type="button"
              onClick={() => {
                if (!splitView) onBrushModeChange('none');
                setSplitView((v) => !v);
              }}
              title="Compare Original vs Cutout"
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                splitView && brushMode === 'none'
                  ? 'bg-violet-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Compare</span>
            </button>

            <div className="mx-1 hidden h-4 w-px bg-zinc-800 sm:block" />

            {/* Zoom Controls */}
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
              title="Zoom out"
              className="hidden rounded-xl p-1.5 text-zinc-300 transition hover:bg-zinc-800 sm:inline-flex"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              title="Reset zoom & position"
              className="hidden items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:bg-zinc-800 sm:inline-flex"
            >
              <Maximize2 className="h-3 w-3" />
              <span>{Math.round(zoom * 100)}%</span>
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
              title="Zoom in"
              className="hidden rounded-xl p-1.5 text-zinc-300 transition hover:bg-zinc-800 sm:inline-flex"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
