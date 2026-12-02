import { useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Copy,
  Crop,
  Download,
  Droplets,
  Eraser,
  Image as ImageIcon,
  Layers,
  Paintbrush,
  Palette,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  ASPECT_RATIO_OPTIONS,
  GRADIENT_PRESETS,
  SOLID_PRESETS,
} from '../constants';
import type {
  BackgroundSettings,
  BrushToolMode,
  ExportFormat,
  RefineSettings,
  StudioPhoto,
} from '../types';
import { computeOutputGeometry } from '../utils/imageProcessing';

type InspectorTab = 'backdrop' | 'refine' | 'export';

interface InspectorPanelProps {
  photo: StudioPhoto;
  readyCount: number;
  bgSettings: BackgroundSettings;
  onChangeBg: (next: BackgroundSettings) => void;
  refineSettings: RefineSettings;
  onChangeRefine: (next: RefineSettings) => void;
  brushMode: BrushToolMode;
  onBrushModeChange: (mode: BrushToolMode) => void;
  brushSize: number;
  onBrushSizeChange: (size: number) => void;
  brushSoftness: number;
  onBrushSoftnessChange: (softness: number) => void;
  exportFormat: ExportFormat;
  onExportFormatChange: (fmt: ExportFormat) => void;
  exportQuality: number;
  onExportQualityChange: (q: number) => void;
  onDownloadCurrent: () => Promise<void>;
  onCopyCurrent: () => Promise<boolean>;
  onDownloadAll: () => Promise<void>;
}

export function InspectorPanel({
  photo,
  readyCount,
  bgSettings,
  onChangeBg,
  refineSettings,
  onChangeRefine,
  brushMode,
  onBrushModeChange,
  brushSize,
  onBrushSizeChange,
  brushSoftness,
  onBrushSoftnessChange,
  exportFormat,
  onExportFormatChange,
  exportQuality,
  onExportQualityChange,
  onDownloadCurrent,
  onCopyCurrent,
  onDownloadAll,
}: InspectorPanelProps) {
  const [tab, setTab] = useState<InspectorTab>('backdrop');
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);
  const bgUploadRef = useRef<HTMLInputElement>(null);

  const isDone = photo.status === 'done';
  const geom = computeOutputGeometry(
    photo.width || 1,
    photo.height || 1,
    photo.trimBounds,
    refineSettings
  );

  const handleCustomBgUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onChangeBg({
      ...bgSettings,
      mode: 'image',
      customImageUrl: url,
    });
    e.target.value = '';
  };

  const handleCopy = async () => {
    setExporting(true);
    try {
      const ok = await onCopyCurrent();
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } finally {
      setExporting(false);
    }
  };

  const handleDownload = async () => {
    setExporting(true);
    try {
      await onDownloadCurrent();
    } finally {
      setExporting(false);
    }
  };

  return (
    <aside className="flex w-full shrink-0 flex-col border-t border-zinc-800/80 bg-zinc-950/95 lg:w-80 lg:border-t-0 lg:border-l">
      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-zinc-800/80 p-1.5">
        <button
          type="button"
          onClick={() => setTab('backdrop')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
            tab === 'backdrop'
              ? 'bg-zinc-800 text-white shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Palette className="h-3.5 w-3.5" />
          <span>Backdrop</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('refine')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
            tab === 'refine'
              ? 'bg-zinc-800 text-white shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          <span>Refine</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('export')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
            tab === 'export'
              ? 'bg-zinc-800 text-white shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {tab === 'backdrop' && (
          <>
            {/* Mode grid */}
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Background Style
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeBg({ ...bgSettings, mode: 'transparent' })}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition ${
                    bgSettings.mode === 'transparent'
                      ? 'border-violet-500 bg-violet-500/15 text-white'
                      : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <span className="checkerboard-sm h-5 w-5 rounded-md border border-zinc-600" />
                  <span>None</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeBg({ ...bgSettings, mode: 'blur' })}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition ${
                    bgSettings.mode === 'blur'
                      ? 'border-violet-500 bg-violet-500/15 text-white'
                      : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <Droplets className="h-5 w-5 text-cyan-400" />
                  <span>Bokeh</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeBg({ ...bgSettings, mode: 'solid' })}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition ${
                    bgSettings.mode === 'solid'
                      ? 'border-violet-500 bg-violet-500/15 text-white'
                      : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <span
                    className="h-5 w-5 rounded-md border border-zinc-600"
                    style={{ backgroundColor: bgSettings.solidColor }}
                  />
                  <span>Color</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeBg({ ...bgSettings, mode: 'gradient' })}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition ${
                    bgSettings.mode === 'gradient'
                      ? 'border-violet-500 bg-violet-500/15 text-white'
                      : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <span
                    className="h-5 w-5 rounded-md border border-zinc-600"
                    style={{
                      background: `linear-gradient(${bgSettings.gradient.angle}deg, ${bgSettings.gradient.from}, ${bgSettings.gradient.to})`,
                    }}
                  />
                  <span>Grad</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (bgSettings.customImageUrl) {
                      onChangeBg({ ...bgSettings, mode: 'image' });
                    } else {
                      bgUploadRef.current?.click();
                    }
                  }}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition ${
                    bgSettings.mode === 'image'
                      ? 'border-violet-500 bg-violet-500/15 text-white'
                      : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <ImageIcon className="h-5 w-5 text-violet-400" />
                  <span>Photo</span>
                </button>
              </div>
              <input
                ref={bgUploadRef}
                type="file"
                accept="image/*"
                onChange={handleCustomBgUpload}
                className="hidden"
              />
            </div>

            {/* Bokeh Blur Controls */}
            {bgSettings.mode === 'blur' && (
              <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-200">Portrait Blur Intensity</span>
                  <span className="text-zinc-400">{bgSettings.blurAmount}px</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={45}
                  value={bgSettings.blurAmount}
                  onChange={(e) =>
                    onChangeBg({ ...bgSettings, blurAmount: Number(e.target.value) })
                  }
                  className="w-full accent-violet-500"
                />
              </div>
            )}

            {/* Smart AI Backdrop Palette */}
            {photo.smartBackdropPalette.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                  <Sparkles className="h-3 w-3" />
                  <span>Smart Palette for This Subject</span>
                </div>
                <div className="flex items-center gap-2">
                  {photo.smartBackdropPalette.map((hex, i) => (
                    <button
                      key={`${hex}-${i}`}
                      type="button"
                      title={`Apply smart studio color ${hex}`}
                      onClick={() =>
                        onChangeBg({ ...bgSettings, mode: 'solid', solidColor: hex })
                      }
                      className={`h-8 flex-1 rounded-xl border transition hover:scale-105 ${
                        bgSettings.mode === 'solid' &&
                        bgSettings.solidColor.toLowerCase() === hex.toLowerCase()
                          ? 'border-white ring-2 ring-violet-500'
                          : 'border-zinc-700'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Solid Colors */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Solid Studio Colors
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300 hover:text-white">
                  <span>Custom</span>
                  <input
                    type="color"
                    value={bgSettings.solidColor}
                    onChange={(e) =>
                      onChangeBg({
                        ...bgSettings,
                        mode: 'solid',
                        solidColor: e.target.value,
                      })
                    }
                    className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </label>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {SOLID_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() =>
                      onChangeBg({ ...bgSettings, mode: 'solid', solidColor: hex })
                    }
                    className={`h-8 rounded-xl border transition hover:scale-105 ${
                      bgSettings.mode === 'solid' &&
                      bgSettings.solidColor.toLowerCase() === hex.toLowerCase()
                        ? 'border-white ring-2 ring-violet-500'
                        : 'border-zinc-700/80'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {/* Gradients */}
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Studio Gradients
              </label>
              <div className="grid grid-cols-4 gap-2">
                {GRADIENT_PRESETS.map((grad) => (
                  <button
                    key={grad.id}
                    type="button"
                    title={grad.name}
                    onClick={() =>
                      onChangeBg({ ...bgSettings, mode: 'gradient', gradient: grad })
                    }
                    className={`h-9 rounded-xl border transition hover:scale-105 ${
                      bgSettings.mode === 'gradient' &&
                      bgSettings.gradient.id === grad.id
                        ? 'border-white ring-2 ring-violet-500'
                        : 'border-zinc-700/80'
                    }`}
                    style={{
                      background: `linear-gradient(${grad.angle}deg, ${grad.from}, ${grad.to})`,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Custom Backdrop Button */}
            {bgSettings.mode === 'image' && (
              <button
                type="button"
                onClick={() => bgUploadRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Replace Background Photo</span>
              </button>
            )}

            {/* Studio Drop Shadow */}
            <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-violet-400" />
                  <span className="text-xs font-semibold text-zinc-200">
                    Studio Drop Shadow
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={bgSettings.dropShadow}
                  onClick={() =>
                    onChangeBg({ ...bgSettings, dropShadow: !bgSettings.dropShadow })
                  }
                  className={`relative h-5 w-9 rounded-full transition ${
                    bgSettings.dropShadow ? 'bg-violet-600' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition ${
                      bgSettings.dropShadow ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {bgSettings.dropShadow && (
                <div className="space-y-2.5 pt-1">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Softness</span>
                      <span>{bgSettings.shadowBlur}px</span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={80}
                      value={bgSettings.shadowBlur}
                      onChange={(e) =>
                        onChangeBg({ ...bgSettings, shadowBlur: Number(e.target.value) })
                      }
                      className="w-full accent-violet-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Opacity</span>
                      <span>{Math.round(bgSettings.shadowOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={80}
                      value={Math.round(bgSettings.shadowOpacity * 100)}
                      onChange={(e) =>
                        onChangeBg({
                          ...bgSettings,
                          shadowOpacity: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full accent-violet-500"
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'refine' && (
          <>
            {/* Touch-up Brush */}
            <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200">
                  Touch-up Brush
                </span>
                {brushMode !== 'none' && (
                  <button
                    type="button"
                    onClick={() => onBrushModeChange('none')}
                    className="text-[11px] text-violet-400 hover:text-violet-300"
                  >
                    Done
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onBrushModeChange(brushMode === 'erase' ? 'none' : 'erase')
                  }
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition ${
                    brushMode === 'erase'
                      ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Erase</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onBrushModeChange(brushMode === 'restore' ? 'none' : 'restore')
                  }
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition ${
                    brushMode === 'restore'
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                  <span>Restore</span>
                </button>
              </div>

              <div className="space-y-2 pt-1">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Brush Size</span>
                    <span>{brushSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={180}
                    value={brushSize}
                    onChange={(e) => onBrushSizeChange(Number(e.target.value))}
                    className="w-full accent-violet-500"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Brush Softness</span>
                    <span>{Math.round(brushSoftness * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(brushSoftness * 100)}
                    onChange={(e) =>
                      onBrushSoftnessChange(Number(e.target.value) / 100)
                    }
                    className="w-full accent-violet-500"
                  />
                </div>
              </div>
            </div>

            {/* Edge Refinement */}
            <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200">
                  Edge Cleanup
                </span>
                {(refineSettings.feather > 0 || refineSettings.edgeContrast !== 0) && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeRefine({
                        ...refineSettings,
                        feather: 0,
                        edgeContrast: 0,
                      })
                    }
                    className="text-[11px] text-zinc-400 hover:text-zinc-200"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Edge Feather</span>
                  <span>{refineSettings.feather.toFixed(1)}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={0.5}
                  value={refineSettings.feather}
                  onChange={(e) =>
                    onChangeRefine({
                      ...refineSettings,
                      feather: Number(e.target.value),
                    })
                  }
                  className="w-full accent-violet-500"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Halo Choke / Expand</span>
                  <span>
                    {refineSettings.edgeContrast > 0 ? '+' : ''}
                    {refineSettings.edgeContrast}
                  </span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={refineSettings.edgeContrast}
                  onChange={(e) =>
                    onChangeRefine({
                      ...refineSettings,
                      edgeContrast: Number(e.target.value),
                    })
                  }
                  className="w-full accent-violet-500"
                />
              </div>
            </div>

            {/* Smart Auto-Crop & Aspect Ratio */}
            <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crop className="h-4 w-4 text-cyan-400" />
                  <span className="text-xs font-semibold text-zinc-200">
                    Smart Auto-Trim
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={refineSettings.autoTrim}
                  onClick={() =>
                    onChangeRefine({
                      ...refineSettings,
                      autoTrim: !refineSettings.autoTrim,
                    })
                  }
                  className={`relative h-5 w-9 rounded-full transition ${
                    refineSettings.autoTrim ? 'bg-cyan-600' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition ${
                      refineSettings.autoTrim ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {refineSettings.autoTrim && (
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Subject Margin</span>
                    <span>{refineSettings.trimPadding}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    value={refineSettings.trimPadding}
                    onChange={(e) =>
                      onChangeRefine({
                        ...refineSettings,
                        trimPadding: Number(e.target.value),
                      })
                    }
                    className="w-full accent-cyan-500"
                  />
                </div>
              )}

              <div className="space-y-2 pt-1">
                <label className="text-[11px] font-medium text-zinc-400">
                  Canvas Aspect Ratio
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {ASPECT_RATIO_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onChangeRefine({ ...refineSettings, aspectRatio: opt.id })
                      }
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                        refineSettings.aspectRatio === opt.id
                          ? 'border-cyan-500 bg-cyan-500/15 text-cyan-200'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      {opt.id === 'original' ? 'Original' : opt.id}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {tab === 'export' && (
          <>
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                File Format
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'image/png', label: 'PNG', sub: 'Lossless' },
                    { id: 'image/webp', label: 'WebP', sub: 'Compact' },
                    { id: 'image/jpeg', label: 'JPEG', sub: 'Photo' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => onExportFormatChange(fmt.id)}
                    className={`flex flex-col items-center rounded-xl border p-2.5 transition ${
                      exportFormat === fmt.id
                        ? 'border-violet-500 bg-violet-500/15 text-white'
                        : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    <span className="text-xs font-semibold">{fmt.label}</span>
                    <span className="text-[10px] text-zinc-400">{fmt.sub}</span>
                  </button>
                ))}
              </div>
              {exportFormat === 'image/jpeg' && bgSettings.mode === 'transparent' && (
                <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                  JPEG does not support transparency — transparent areas will be
                  saved with a white background. Use PNG or WebP for transparency.
                </p>
              )}
            </div>

            {exportFormat !== 'image/png' && (
              <div className="space-y-1 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-zinc-200">Compression Quality</span>
                  <span className="text-zinc-400">{Math.round(exportQuality * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  value={Math.round(exportQuality * 100)}
                  onChange={(e) =>
                    onExportQualityChange(Number(e.target.value) / 100)
                  }
                  className="w-full accent-violet-500"
                />
              </div>
            )}

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3.5 text-xs">
              <div className="flex justify-between text-zinc-400">
                <span>Output Resolution</span>
                <span className="font-medium text-zinc-200">
                  {geom.outW} × {geom.outH} px
                </span>
              </div>
              <div className="mt-1.5 flex justify-between text-zinc-400">
                <span>Backdrop</span>
                <span className="capitalize font-medium text-zinc-200">
                  {bgSettings.mode}
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Persistent Bottom Export Actions */}
      <div className="space-y-2 border-t border-zinc-800/80 bg-zinc-950 p-4">
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!isDone || exporting}
            onClick={handleDownload}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-violet-600/20 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            <span>Download {exportFormat.split('/')[1].toUpperCase()}</span>
          </button>

          <button
            type="button"
            disabled={!isDone || exporting}
            onClick={handleCopy}
            title="Copy transparent PNG to clipboard"
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>
        </div>

        {readyCount > 1 && (
          <button
            type="button"
            disabled={exporting}
            onClick={onDownloadAll}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 py-2 text-[11px] font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download All ({readyCount} photos)</span>
          </button>
        )}
      </div>
    </aside>
  );
}
