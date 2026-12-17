'use client';

import { type FormEvent, useEffect, useState } from 'react';
import { Loader2, Search, ShieldCheck, X } from 'lucide-react';
import type {
  LibraryAlternativesResponse,
  LibraryReplaceAudioResponse,
  LibraryTrackItem,
  YoutubeCandidate,
} from '@/types/kova';
import { ManualYoutubeUrlForm } from '@/components/queue/ManualYoutubeUrlForm';
import { YoutubeCandidateItem } from '@/components/queue/YoutubeCandidateItem';

interface LibraryChangeVideoModalProps {
  track: LibraryTrackItem;
  onClose: () => void;
  onBeforeReplace: (relativePath: string) => Promise<void>;
  onReplaced: (
    track: LibraryTrackItem,
    result: LibraryReplaceAudioResponse
  ) => void;
}

function buildInitialSearchQuery(track: LibraryTrackItem): string {
  const artist = track.tags.albumArtist.trim() || track.tags.artist.trim();
  const title = track.tags.title.trim();
  return `${artist} ${title}`.replace(/\s+/g, ' ').trim();
}

function formatCurrentDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) {
    return 'Duración actual no disponible';
  }
  const rounded = Math.round(seconds);
  return `Actual: ${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

export function LibraryChangeVideoModal({
  track,
  onClose,
  onBeforeReplace,
  onReplaced,
}: LibraryChangeVideoModalProps) {
  const [searchInput, setSearchInput] = useState(() => buildInitialSearchQuery(track));
  const [activeQuery, setActiveQuery] = useState<string>('');
  const [searchNonce, setSearchNonce] = useState(0);
  const [candidates, setCandidates] = useState<YoutubeCandidate[]>([]);
  const [currentDurationSec, setCurrentDurationSec] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const loadCandidates = async (): Promise<void> => {
      setIsLoading(true);
      setLoadError(null);
      setSubmitError(null);

      try {
        const params = new URLSearchParams({ path: track.relativePath });
        if (activeQuery.trim().length > 0) {
          params.set('q', activeQuery.trim());
        }

        const res = await fetch(`/api/library/alternatives?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const payload = (await res.json()) as Partial<LibraryAlternativesResponse> & {
          error?: string;
        };
        if (cancelled) return;

        if (!res.ok) {
          setLoadError(payload.error ?? 'No se pudieron obtener candidatos en YouTube.');
          setCandidates([]);
          return;
        }

        setCandidates(Array.isArray(payload.candidates) ? payload.candidates : []);
        if (typeof payload.currentDurationSec === 'number' && payload.currentDurationSec > 0) {
          setCurrentDurationSec(payload.currentDurationSec);
        }
      } catch (error) {
        if (cancelled || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setLoadError('Error de conexión al buscar alternativas en YouTube.');
        setCandidates([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadCandidates();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [track.relativePath, activeQuery, searchNonce]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !submittingKey) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [submittingKey, onClose]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const cleaned = searchInput.trim();
    if (!cleaned || isLoading || Boolean(submittingKey)) return;
    setActiveQuery(cleaned);
    setSearchNonce((n) => n + 1);
  };

  const handleReplace = async (key: string, youtubeUrl: string): Promise<void> => {
    setSubmittingKey(key);
    setSubmitError(null);

    try {
      // Liberar el descriptor del reproductor de preescucha antes de escribir en Windows.
      await onBeforeReplace(track.relativePath);

      const res = await fetch('/api/library/replace-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          relativePath: track.relativePath,
          youtubeUrl,
        }),
      });
      const payload = (await res.json()) as Partial<LibraryReplaceAudioResponse> & {
        error?: string;
      };

      if (!res.ok || !payload.ok || typeof payload.mtimeMs !== 'number') {
        setSubmitError(payload.error ?? 'No se pudo reemplazar el audio del archivo MP3.');
        return;
      }

      onReplaced(track, payload as LibraryReplaceAudioResponse);
      onClose();
    } catch {
      setSubmitError('Error de conexión al descargar y reemplazar el audio.');
    } finally {
      setSubmittingKey(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="library-change-video-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submittingKey) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:rounded-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">
              Cambiar vídeo de YouTube
            </p>
            <h2
              id="library-change-video-title"
              className="mt-0.5 truncate font-display text-2xl font-normal text-[var(--text-primary)]"
            >
              {track.tags.title}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="truncate">{track.tags.artist || 'Sin artista'}</span>
              <span className="opacity-50">·</span>
              <span className="font-mono">{formatCurrentDuration(currentDurationSec)}</span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--status-ok)]/35 bg-[var(--bg-base)] px-2 py-0.5 text-[11px] text-[var(--status-ok)]">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Conserva ID3v2.3 y carátula
              </span>
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(submittingKey)}
            onClick={onClose}
            aria-label="Cerrar selector de vídeo"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="scroll-area flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                disabled={Boolean(submittingKey)}
                placeholder="Artista y título para buscar en YouTube…"
                aria-label="Búsqueda en YouTube"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] pr-3.5 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading || Boolean(submittingKey) || searchInput.trim().length === 0}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--bg-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" aria-hidden="true" />
              ) : (
                <Search className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              )}
              <span>Buscar</span>
            </button>
          </form>

          {submitError && (
            <p role="alert" className="rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-base)] px-3.5 py-2.5 text-xs text-[var(--accent)]">
              {submitError}
            </p>
          )}

          {submittingKey && (
            <div className="flex items-center gap-2.5 rounded-xl border border-[var(--accent)]/35 bg-[var(--bg-base)] px-3.5 py-3 text-xs text-[var(--text-primary)]">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--accent)]" aria-hidden="true" />
              <span>Descargando nuevo MP3 320 kbps y reinyectando tus etiquetas ID3v2.3…</span>
            </div>
          )}

          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
            Candidatos en YouTube ({candidates.length})
          </p>

          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] py-10 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" aria-hidden="true" />
              <span>Consultando candidatos en YouTube con yt-dlp…</span>
            </div>
          ) : loadError ? (
            <div className="rounded-xl border border-[var(--accent)]/35 bg-[var(--bg-base)] p-4 text-xs text-[var(--accent)]">
              {loadError}
            </div>
          ) : candidates.length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-4 text-xs text-[var(--text-secondary)]">
              No se encontraron candidatos automáticos. Edita la búsqueda o pega una URL directa abajo.
            </div>
          ) : (
            <div className="space-y-2.5">
              {candidates.map((candidate) => (
                <YoutubeCandidateItem
                  key={candidate.id}
                  candidate={candidate}
                  expectedDurationSec={currentDurationSec ?? undefined}
                  durationRefLabel="actual"
                  isCurrent={false}
                  isSubmitting={submittingKey === candidate.id}
                  onSelect={(selected) => void handleReplace(selected.id, selected.url)}
                />
              ))}
            </div>
          )}
        </div>

        <ManualYoutubeUrlForm
          disabled={Boolean(submittingKey)}
          isSubmitting={submittingKey === 'manual'}
          submitLabel="Reemplazar audio"
          onSubmitUrl={(url) => void handleReplace('manual', url)}
        />
      </div>
    </div>
  );
}
