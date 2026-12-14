'use client';

import { useState } from 'react';
import { Check, Loader2, Search } from 'lucide-react';
import type { DeezerCoverSuggestion } from '@/types/kova';

interface DeezerCoverSearchBoxProps {
  initialQuery: string;
  selectedCoverUrl: string;
  onSelectCoverUrl: (url: string) => void;
}

export function DeezerCoverSearchBox({
  initialQuery,
  selectedCoverUrl,
  onSelectCoverUrl,
}: DeezerCoverSearchBoxProps) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<DeezerCoverSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (): Promise<void> => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError('Escribe al menos 2 caracteres para buscar en Deezer.');
      return;
    }

    setIsSearching(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/library/cover-search?q=${encodeURIComponent(trimmed)}`,
        { cache: 'no-store' }
      );
      const payload = (await response.json()) as {
        results?: DeezerCoverSuggestion[];
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error ?? 'No se pudo consultar Deezer.');
        return;
      }

      setResults(Array.isArray(payload.results) ? payload.results : []);
      setHasSearched(true);
    } catch {
      setError('Error de conexión al buscar portadas en Deezer.');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void handleSearch();
            }
          }}
          placeholder="Artista, álbum o canción..."
          className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
        />
        <button
          type="button"
          disabled={isSearching}
          onClick={() => void handleSearch()}
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50"
        >
          {isSearching ? (
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          )}
          <span>Buscar</span>
        </button>
      </div>

      {error && <p className="text-xs text-[var(--accent)]">{error}</p>}

      {results.length > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          {results.map((item) => {
            const isChosen = selectedCoverUrl === item.coverUrl;
            return (
              <button
                key={item.id}
                type="button"
                title={`${item.album} — ${item.artist}`}
                onClick={() => onSelectCoverUrl(item.coverUrl)}
                className={`group relative aspect-square cursor-pointer overflow-hidden rounded-xl border transition-transform active:scale-[0.98] ${
                  isChosen
                    ? 'border-[var(--accent)]'
                    : 'border-[var(--border-subtle)] hover:border-[var(--text-secondary)]/50'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.coverUrl}
                  alt={`Portada de ${item.album}`}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                {isChosen && (
                  <span className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)]">
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                  </span>
                )}
                <span className="absolute inset-x-0 bottom-0 truncate bg-black/75 px-1.5 py-1 text-[10px] text-[var(--text-primary)]">
                  {item.album}
                </span>
              </button>
            );
          })}
        </div>
      ) : hasSearched && !isSearching ? (
        <p className="text-xs text-[var(--text-secondary)]">
          No se encontraron portadas en Deezer para esa búsqueda.
        </p>
      ) : null}
    </div>
  );
}
