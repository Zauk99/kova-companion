'use client';

import { Loader2, Search, X } from 'lucide-react';

interface LibrarySearchBarProps {
  value: string;
  isSearching: boolean;
  resultCount: number | null;
  onChange: (value: string) => void;
  onClear: () => void;
}

export function LibrarySearchBar({
  value,
  isSearching,
  resultCount,
  onChange,
  onClear,
}: LibrarySearchBarProps) {
  const hasQuery = value.trim().length > 0;

  return (
    <section
      aria-label="Buscador global de biblioteca"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-4"
    >
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3.5 text-[var(--text-secondary)]">
          {isSearching ? (
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4" aria-hidden="true" />
          )}
        </span>

        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Buscar canción, artista, álbum o archivo en todas las playlists…"
          aria-label="Buscar en todas las playlists"
          className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] pr-12 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65 focus:border-[var(--accent)] focus:outline-none"
        />

        {hasQuery && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Limpiar búsqueda"
            className="absolute right-1 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {hasQuery && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--text-secondary)]">
          <span>Buscando en todas las playlists de ./downloads</span>
          {resultCount !== null && !isSearching && (
            <span className="font-mono text-[11px] text-[var(--text-primary)]">
              {resultCount} {resultCount === 1 ? 'coincidencia' : 'coincidencias'}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
