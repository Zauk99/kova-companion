'use client';

import Link from 'next/link';
import { FolderOpen, ListMusic, QrCode, RefreshCw, Sparkles } from 'lucide-react';
import type { LibraryPlaylistSummary } from '@/types/kova';

interface PlaylistSelectorBarProps {
  playlists: LibraryPlaylistSummary[];
  selectedPlaylist: string | null;
  selectedTrackCount: number;
  canShareSelected: boolean;
  isLoading: boolean;
  onSelectPlaylist: (playlistName: string) => void;
  onRefresh: () => void;
  onOpenShare: () => void;
  onOpenIncrementalShare: () => void;
}

export function PlaylistSelectorBar({
  playlists,
  selectedPlaylist,
  selectedTrackCount,
  canShareSelected,
  isLoading,
  onSelectPlaylist,
  onRefresh,
  onOpenShare,
  onOpenIncrementalShare,
}: PlaylistSelectorBarProps) {
  return (
    <section
      aria-labelledby="library-playlists-heading"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="library-playlists-heading"
            className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-secondary)]"
          >
            Carpetas en ./downloads
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {playlists.length === 0
              ? 'Todavía no se han detectado playlists descargadas.'
              : `${playlists.length} ${playlists.length === 1 ? 'playlist local' : 'playlists locales'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedPlaylist && selectedTrackCount > 0 && (
            <button
              type="button"
              disabled={!canShareSelected || isLoading}
              onClick={onOpenIncrementalShare}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-foreground)] transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Enviar seleccionadas (QR)</span>
              <span className="rounded-lg bg-[var(--accent-foreground)]/15 px-1.5 py-0.5 font-mono text-[11px]">
                {selectedTrackCount}
              </span>
            </button>
          )}

          {selectedPlaylist && (
            <button
              type="button"
              disabled={!canShareSelected || isLoading}
              onClick={onOpenShare}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-medium transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
                selectedTrackCount > 0
                  ? 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                  : 'bg-[var(--accent)] text-[var(--accent-foreground)]'
              }`}
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>{selectedTrackCount > 0 ? 'Pack completo (QR)' : 'Enviar al móvil (QR)'}</span>
            </button>
          )}

          <button
            type="button"
            disabled={isLoading}
            onClick={onRefresh}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}
              aria-hidden="true"
            />
            <span>Actualizar lista</span>
          </button>
        </div>
      </div>

      {playlists.length === 0 ? (
        <div className="mt-4 flex flex-col items-start justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
              <FolderOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Aún no hay descargas en tu biblioteca
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Importa un CSV de Exportify desde la Cola y completa alguna descarga para editar sus etiquetas ID3v2.3 aquí.
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-foreground)] transition-opacity hover:opacity-90"
          >
            <ListMusic className="h-4 w-4" aria-hidden="true" />
            <span>Ir a la cola</span>
          </Link>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {playlists.map((playlist) => {
            const isSelected = playlist.name === selectedPlaylist;
            return (
              <button
                key={playlist.name}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectPlaylist(playlist.name)}
                className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2 text-left text-xs transition-colors ${
                  isSelected
                    ? 'border-[var(--accent)]/60 bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <FolderOpen
                  className={`h-4 w-4 shrink-0 ${isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}
                  aria-hidden="true"
                />
                <span className="max-w-[200px] truncate font-medium">
                  {playlist.name}
                </span>
                <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                  {playlist.trackCount}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
