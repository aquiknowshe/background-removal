import { useState, type DragEvent } from 'react';
import {
  ClipboardPaste,
  ImagePlus,
  Layers,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { SAMPLE_PHOTOS } from '../constants';

interface UploadZoneProps {
  onFilesSelected: (files: File[]) => void;
  onSampleSelected: (sample: { name: string; url: string }) => void;
  onBrowseClick: () => void;
}

export function UploadZone({
  onFilesSelected,
  onSampleSelected,
  onBrowseClick,
}: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-10">
      {/* Subtle ambient glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/4 h-72 w-72 -translate-x-1/2 rounded-full bg-violet-600/15 blur-3xl" />
        <div className="absolute right-1/4 bottom-1/4 h-64 w-64 rounded-full bg-cyan-500/10 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-3xl space-y-8">
        <div className="space-y-3 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Free Unlimited AI Cutouts — No Sign-Up, No Watermark</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl">
            Remove photo backgrounds{' '}
            <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
              in one click
            </span>
          </h1>
          <p className="mx-auto max-w-xl text-sm text-zinc-400 sm:text-base">
            Smart studio editor powered by on-device AI. Auto-extracts subject
            palettes, cleans hair &amp; fur edges, adds studio backdrops or bokeh,
            and exports full quality right in your browser.
          </p>
        </div>

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={onBrowseClick}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onBrowseClick();
            }
          }}
          className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-all ${
            isDragging
              ? 'scale-[1.01] border-violet-400 bg-violet-500/10 shadow-2xl shadow-violet-500/15'
              : 'border-zinc-700/80 bg-zinc-900/60 hover:border-zinc-500 hover:bg-zinc-900/90'
          }`}
        >
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/20 to-cyan-500/20 ring-1 ring-white/10 transition group-hover:scale-105">
            <ImagePlus className="h-8 w-8 text-violet-300" />
          </div>
          <p className="text-base font-semibold text-white sm:text-lg">
            Drop photos here, or click to browse
          </p>
          <p className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-zinc-400">
            <span>PNG, JPG, WebP</span>
            <span>•</span>
            <span>Batch upload supported</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1 text-zinc-300">
              <ClipboardPaste className="h-3.5 w-3.5 text-cyan-400" />
              Paste with Ctrl+V
            </span>
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onBrowseClick();
            }}
            className="mt-6 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:brightness-110 active:scale-[0.98]"
          >
            Select Photos
          </button>
        </div>

        {/* Try with sample photos */}
        <div className="space-y-3">
          <p className="text-center text-xs font-medium uppercase tracking-wider text-zinc-500">
            No photo handy? Try a sample instantly
          </p>
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {SAMPLE_PHOTOS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onSampleSelected(sample)}
                className="group relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 text-left transition hover:-translate-y-0.5 hover:border-violet-500/60 hover:shadow-lg hover:shadow-violet-500/10"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-800">
                  <img
                    src={sample.url}
                    alt={sample.label}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-xs font-medium text-zinc-200">
                    {sample.label}
                  </span>
                  <span className="text-[11px] text-violet-400 opacity-80 group-hover:opacity-100">
                    Try →
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Smart Feature Pills */}
        <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
          <div className="flex items-start gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-3.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <p className="text-xs font-semibold text-zinc-200">100% Private</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Photos never leave your device. Ideal for portraits &amp; IDs.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-3.5">
            <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
            <div>
              <p className="text-xs font-semibold text-zinc-200">Smart Refiner</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Brush erase/restore, edge feathering, and auto-crop framing.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-3.5">
            <Layers className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
            <div>
              <p className="text-xs font-semibold text-zinc-200">Studio Backdrops</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Smart subject palettes, portrait bokeh blur, and drop shadows.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
