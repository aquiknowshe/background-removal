import { CheckCircle2, Loader2, Plus, RefreshCw, X, AlertCircle } from 'lucide-react';
import type { StudioPhoto } from '../types';

interface FilmstripProps {
  photos: StudioPhoto[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onRerun: (id: string) => void;
  onAddMore: () => void;
}

export function Filmstrip({
  photos,
  activeId,
  onSelect,
  onRemove,
  onRerun,
  onAddMore,
}: FilmstripProps) {
  return (
    <div className="flex h-20 shrink-0 items-center gap-2.5 overflow-x-auto border-t border-zinc-800/80 bg-zinc-950/95 px-4 py-2">
      {photos.map((photo) => {
        const isActive = photo.id === activeId;
        return (
          <div
            key={photo.id}
            onClick={() => onSelect(photo.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(photo.id);
              }
            }}
            className={`group relative flex h-14 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border transition ${
              isActive
                ? 'border-violet-500 ring-2 ring-violet-500/30'
                : 'border-zinc-800 hover:border-zinc-600'
            }`}
          >
            <img
              src={photo.originalUrl}
              alt={photo.name}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />

            {/* Status badge */}
            <div className="absolute bottom-1 left-1 flex items-center gap-1">
              {photo.status === 'processing' || photo.status === 'queued' ? (
                <span className="inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-violet-300">
                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  {photo.progress}%
                </span>
              ) : photo.status === 'done' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 drop-shadow" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 text-rose-400 drop-shadow" />
              )}
            </div>

            {/* Action buttons on hover */}
            <div className="absolute top-1 right-1 flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
              {photo.status !== 'processing' && (
                <button
                  type="button"
                  title="Re-run AI removal with current precision"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRerun(photo.id);
                  }}
                  className="rounded-md bg-black/75 p-0.5 text-zinc-200 hover:bg-violet-600 hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                title="Remove photo"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(photo.id);
                }}
                className="rounded-md bg-black/75 p-0.5 text-zinc-200 hover:bg-rose-600 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        onClick={onAddMore}
        className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 text-zinc-400 transition hover:border-zinc-500 hover:bg-zinc-900 hover:text-zinc-200"
        title="Add more photos"
      >
        <Plus className="h-4 w-4" />
        <span className="mt-0.5 text-[10px] font-medium">Add</span>
      </button>
    </div>
  );
}
