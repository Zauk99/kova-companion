'use client';

import { memo } from 'react';
import { Check, Disc3, Film, FolderOpen, Pause, Play } from 'lucide-react';
import type { LibraryTrackItem } from '@/types/kova';

interface LibraryTrackRowProps {
  track: LibraryTrackItem;
  isSelected: boolean;
  isCurrentPreview: boolean;
  isPreviewPlaying: boolean;
  showPlaylistBadge: boolean;
  onToggleSelect: (relativePath: string) => void;
  onFocusTrack: (relativePath: string) => void;
  onTogglePlay: (track: LibraryTrackItem) => void;
  onOpenChangeVideo: (track: LibraryTrackItem) => void;
}

export const LibraryTrackRow = memo(function LibraryTrackRow({
  track,
  isSelected,
  isCurrentPreview,
  isPreviewPlaying,
  showPlaylistBadge,
  onToggleSelect,
  onFocusTrack,
  onTogglePlay,
  onOpenChangeVideo,
}: LibraryTrackRowProps) {
  const { tags } = track;

  return (
    <div
      className={`queue-row-optimized flex items-center gap-1.5 rounded-2xl border p-2 transition-colors sm:gap-2.5 sm:p-2.5 ${
        isSelected
          ? 'border-[var(--accent)]/55 bg-[var(--bg-elevated)]'
          : isCurrentPreview
            ? 'border-[var(--accent)]/35 bg-[var(--bg-surface-hover)]'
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

      {/* Botón discreto de preescucha Play / Pause (44x44px) */}
      <button
        type="button"
        onClick={() => onTogglePlay(track)}
        aria-label={
          isCurrentPreview && isPreviewPlaying
            ? `Pausar ${tags.title}`
            : `Escuchar ${tags.title}`
        }
        aria-pressed={isCurrentPreview && isPreviewPlaying}
        className={`flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-transform active:scale-95 ${
          isCurrentPreview
            ? 'border-[var(--accent)]/60 bg-[var(--accent)] text-[var(--accent-foreground)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-primary)] hover:border-[var(--accent)]/40 hover:text-[var(--accent)]'
        }`}
      >
        {isCurrentPreview && isPreviewPlaying ? (
          <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
        ) : (
          <Play className="h-4 w-4 translate-x-[1px] fill-current" aria-hidden="true" />
        )}
      </button>

      {/* Zona principal clicable para seleccionar y abrir el editor ID3 */}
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

          {showPlaylistBadge && track.playlistFolder && (
            <span className="mt-1 inline-flex max-w-full items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
              <FolderOpen className="h-3 w-3 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <span className="truncate">{track.playlistFolder}</span>
            </span>
          )}
        </div>

        <div className="hidden shrink-0 flex-col items-end gap-1 xl:flex">
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {tags.year || '----'}
          </span>
          {tags.genre && (
            <span className="max-w-[100px] truncate rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
              {tags.genre}
            </span>
          )}
        </div>
      </button>

      {/* Acción Cambiar vídeo (>= 44x44px) */}
      <button
        type="button"
        onClick={() => onOpenChangeVideo(track)}
        aria-label={`Cambiar vídeo de ${tags.title}`}
        title="Cambiar vídeo de YouTube"
        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)]/45 hover:text-[var(--text-primary)] sm:px-3"
      >
        <Film className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Cambiar vídeo</span>
      </button>
    </div>
  );
});
