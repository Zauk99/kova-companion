'use client';

import { memo } from 'react';
import { Check, Disc3 } from 'lucide-react';
import type { LibraryTrackItem } from '@/types/kova';

interface LibraryTrackRowProps {
  track: LibraryTrackItem;
  isSelected: boolean;
  onToggleSelect: (relativePath: string) => void;
  onFocusTrack: (relativePath: string) => void;
}

export const LibraryTrackRow = memo(function LibraryTrackRow({
  track,
  isSelected,
  onToggleSelect,
  onFocusTrack,
}: LibraryTrackRowProps) {
  const { tags } = track;

  return (
    <div
      className={`queue-row-optimized flex items-center gap-2.5 rounded-2xl border p-2.5 transition-colors sm:gap-3 sm:p-3 ${
        isSelected
          ? 'border-[var(--accent)]/55 bg-[var(--bg-elevated)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)]'
      }`}
    >
      {/* Casilla de selección con área táctil 44x44 */}
      <button
        type="button"
        role="checkbox"
        aria-checked={isSelected}
        aria-label={`Seleccionar ${tags.title}`}
        onClick={() => onToggleSelect(track.relativePath)}
        className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl transition-colors hover:bg-[var(--bg-base)]/60"
      >
        <span
          className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
            isSelected
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-transparent'
          }`}
        >
          <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
        </span>
      </button>

      {/* Zona principal clicable para seleccionar y abrir el editor */}
      <button
        type="button"
        onClick={() => onFocusTrack(track.relativePath)}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
      >
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)]">
          {tags.coverDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={tags.coverDataUrl}
              alt={`Portada de ${tags.album || tags.title}`}
              width={48}
              height={48}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--text-secondary)]">
              <Disc3 className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {tags.trackNumber !== undefined && (
              <span className="shrink-0 font-mono text-xs text-[var(--text-secondary)]">
                {String(tags.trackNumber).padStart(2, '0')}
              </span>
            )}
            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
              {tags.title}
            </p>
          </div>

          <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
            <span>{tags.artist || 'Sin artista'}</span>
            {tags.album && (
              <>
                <span className="mx-1.5 opacity-50">·</span>
                <span>{tags.album}</span>
              </>
            )}
          </p>
        </div>

        <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {tags.year || '----'}
          </span>
          {tags.genre && (
            <span className="max-w-[110px] truncate rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
              {tags.genre}
            </span>
          )}
        </div>
      </button>
    </div>
  );
});
