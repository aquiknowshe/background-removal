import { Cpu, Loader2, Lock, Plus, Sparkles, Zap } from 'lucide-react';
import type { QualityModel } from '../types';

interface HeaderProps {
  qualityModel: QualityModel;
  onChangeModel: (model: QualityModel) => void;
  hasPhotos: boolean;
  onUploadClick: () => void;
  isWebGpuSupported: boolean | null;
  aiStatus: 'idle' | 'warming' | 'ready';
}

export function Header({
  qualityModel,
  onChangeModel,
  hasPhotos,
  onUploadClick,
  isWebGpuSupported,
  aiStatus,
}: HeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-800/80 bg-zinc-950/90 px-4 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-500 shadow-lg shadow-violet-500/20">
          <Sparkles className="h-4 w-4 text-white" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight text-white">
              Dissolve My Background Studio
            </span>
            <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300 sm:inline-flex items-center gap-1">
              <Lock className="h-2.5 w-2.5" />
              100% Free & Local AI
            </span>
          </div>
          <p className="hidden text-[11px] text-zinc-400 sm:block">
            Zero server uploads — runs privately in your browser
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {aiStatus === 'warming' && (
          <div
            title="Preloading AI model in the background for faster cutouts"
            className="hidden items-center gap-1.5 rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1.5 text-xs text-violet-300 md:flex"
          >
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>Warming AI…</span>
          </div>
        )}
        {aiStatus === 'ready' && (
          <div
            title="AI model cached and ready in browser"
            className="hidden items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-300 md:flex"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>AI Ready</span>
          </div>
        )}
        {isWebGpuSupported !== null && (
          <div
            title={
              isWebGpuSupported
                ? 'Hardware accelerated with WebGPU'
                : 'Running via WebAssembly CPU engine'
            }
            className="hidden items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 text-xs text-zinc-300 md:flex"
          >
            {isWebGpuSupported ? (
              <>
                <Zap className="h-3.5 w-3.5 text-amber-400" />
                <span>WebGPU</span>
              </>
            ) : (
              <>
                <Cpu className="h-3.5 w-3.5 text-cyan-400" />
                <span>WASM AI</span>
              </>
            )}
          </div>
        )}

        <div
          className="flex items-center rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-xs"
          title="AI segmentation precision mode"
        >
          <button
            type="button"
            onClick={() => onChangeModel('isnet_quint8')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              qualityModel === 'isnet_quint8'
                ? 'bg-zinc-800 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Fast
          </button>
          <button
            type="button"
            onClick={() => onChangeModel('isnet_fp16')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              qualityModel === 'isnet_fp16'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            HD Precision
          </button>
        </div>

        {hasPhotos && (
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Photo</span>
          </button>
        )}
      </div>
    </header>
  );
}
