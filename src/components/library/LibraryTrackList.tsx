'use client';

import { Check, Loader2, Minus, SlidersHorizontal } from 'lucide-react';
import type { LibraryTrackItem } from '@/types/kova';
import { LibraryTrackRow } from '@/components/library/LibraryTrackRow';

interface LibraryTrackListProps {
  playlistName: string | null;
  searchQuery: string;
  isSearchMode: boolean;
  tracks: LibraryTrackItem[];
  selectedPaths: Set<string>;
  playingPath: string | null;
  isAudioPlaying: boolean;
  isLoading: boolean;
  onToggleTrack: (relativePath: string) => void;
  onFocusTrack: (relativePath: string) => void;
  onTogglePlay: (track: LibraryTrackItem) => void;
  onOpenChangeVideo: (track: LibraryTrackItem) => void;
  onToggleSelectAll: () => void;
  onOpenMobileEditor: () => void;
}

export function LibraryTrackList({
  playlistName,
  searchQuery,
  isSearchMode,
  tracks,
  selectedPaths,
  playingPath,
  isAudioPlaying,
  isLoading,
  onToggleTrack,
  onFocusTrack,
  onTogglePlay,
  onOpenChangeVideo,
  onToggleSelectAll,
  onOpenMobileEditor,
}: LibraryTrackListProps) {
  const selectedCount = selectedPaths.size;
  const allSelected = tracks.length > 0 && selectedCount === tracks.length;
  const someSelected = selectedCount > 0 && selectedCount < tracks.length;

  if (!isSearchMode && !playlistName) {
    return null;
  }

  return (
    <section aria-labelledby="library-tracks-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={tracks.length === 0 || isLoading}
            onClick={onToggleSelectAll}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl px-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                allSelected || someSelected
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-transparent'
              }`}
            >
              {allSelected ? (
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
              ) : someSelected ? (
                <Minus className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
              ) : null}
            </span>
            <span>Seleccionar todo</span>
          </button>

          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {selectedCount > 0
              ? `${selectedCount} de ${tracks.length} selec.`
              : `${tracks.length} ${tracks.length === 1 ? 'pista' : 'pistas'}`}
          </span>
        </div>

        {selectedCount > 0 && (
          <button
            type="button"
            onClick={onOpenMobileEditor}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-foreground)] transition-opacity hover:opacity-90 lg:hidden"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Editar ({selectedCount})</span>
          </button>
        )}
      </div>

      <h2 id="library-tracks-heading" className="sr-only">
        {isSearchMode
          ? `Resultados de búsqueda para ${searchQuery}`
          : `Canciones de ${playlistName ?? ''}`}
      </h2>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-12 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" aria-hidden="true" />
          <span>
            {isSearchMode
              ? `Buscando «${searchQuery}» en todas las playlists…`
              : `Leyendo etiquetas ID3v2.3 de ${playlistName ?? ''}…`}
          </span>
        </div>
      ) : tracks.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-secondary)]">
          {isSearchMode ? (
            <>
              No se encontraron pistas que coincidan con{' '}
              <span className="font-medium text-[var(--text-primary)]">«{searchQuery}»</span>{' '}
              en ninguna playlist.
            </>
          ) : (
            <>
              Esta carpeta no contiene archivos{' '}
              <span className="font-mono text-[var(--text-primary)]">.mp3</span> todavía.
            </>
          )}
        </div>
      ) : (
        <div className="space-y-2 [touch-action:pan-y]">
          {tracks.map((track) => (
            <LibraryTrackRow
              key={track.relativePath}
              track={track}
              isSelected={selectedPaths.has(track.relativePath)}
              isCurrentPreview={playingPath === track.relativePath}
              isPreviewPlaying={playingPath === track.relativePath && isAudioPlaying}
              showPlaylistBadge={isSearchMode}
              onToggleSelect={onToggleTrack}
              onFocusTrack={onFocusTrack}
              onTogglePlay={onTogglePlay}
              onOpenChangeVideo={onOpenChangeVideo}
            />
          ))}
        </div>
      )}
    </section>
  );
}
