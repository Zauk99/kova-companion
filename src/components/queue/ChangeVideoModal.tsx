'use client';

import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import type {
  DownloadJob,
  QueueSnapshot,
  YoutubeCandidate,
} from '@/types/kova';
import { ManualYoutubeUrlForm } from '@/components/queue/ManualYoutubeUrlForm';
import { YoutubeCandidateItem } from '@/components/queue/YoutubeCandidateItem';

interface ChangeVideoModalProps {
  job: DownloadJob | null;
  onClose: () => void;
  onReplaced: (snapshot: QueueSnapshot) => void;
}

function formatExpectedDuration(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return 'Sin duración en CSV';
  }
  const rounded = Math.round(seconds);
  return `CSV: ${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

export function ChangeVideoModal({
  job,
  onClose,
  onReplaced,
}: ChangeVideoModalProps) {
  const [candidates, setCandidates] = useState<YoutubeCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const jobId = job?.id ?? null;

  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    let cancelled = false;

    const loadAlternatives = async (): Promise<void> => {
      setIsLoading(true);
      setLoadError(null);
      setSubmitError(null);
      setCandidates([]);

      try {
        const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}/alternatives`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const payload = (await res.json()) as {
          candidates?: YoutubeCandidate[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(payload.error ?? 'No se pudieron obtener candidatos en YouTube.');
          return;
        }
        setCandidates(Array.isArray(payload.candidates) ? payload.candidates : []);
      } catch (error) {
        if (cancelled || (error instanceof DOMException && error.name === 'AbortError')) return;
        setLoadError('Error de conexión al buscar alternativas en YouTube.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadAlternatives();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [jobId, reloadNonce]);

  useEffect(() => {
    if (!jobId) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !submittingId) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [jobId, submittingId, onClose]);

  if (!job) return null;

  const submitReplacement = async (params: {
    key: string;
    youtubeUrl: string;
    youtubeTitle?: string;
    youtubeThumbnailUrl?: string;
  }): Promise<void> => {
    setSubmittingId(params.key);
    setSubmitError(null);
    try {
      const res = await fetch('/api/jobs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'replace_video',
          jobId: job.id,
          youtubeUrl: params.youtubeUrl,
          youtubeTitle: params.youtubeTitle,
          youtubeThumbnailUrl: params.youtubeThumbnailUrl,
        }),
      });
      const payload = (await res.json()) as { snapshot?: QueueSnapshot; error?: string };
      if (!res.ok) {
        setSubmitError(payload.error ?? 'No se pudo reemplazar el vídeo seleccionado.');
        return;
      }
      if (payload.snapshot) onReplaced(payload.snapshot);
      onClose();
    } catch {
      setSubmitError('Error de conexión al solicitar la re-descarga del vídeo.');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-video-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submittingId) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:rounded-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">
              Cambiar vídeo de YouTube
            </p>
            <h2
              id="change-video-title"
              className="mt-0.5 truncate font-display text-2xl font-normal text-[var(--text-primary)]"
            >
              {job.metadata.title}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="truncate">{job.metadata.artist}</span>
              <span className="opacity-50">·</span>
              <span className="font-mono">{formatExpectedDuration(job.metadata.expectedDurationSec)}</span>
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(submittingId)}
            onClick={onClose}
            aria-label="Cerrar selector de vídeo"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="scroll-area flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {submitError && (
            <p role="alert" className="rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-base)] px-3.5 py-2.5 text-xs text-[var(--accent)]">
              {submitError}
            </p>
          )}
          <div className="flex items-center justify-between">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
              Candidatos sugeridos ({candidates.length})
            </p>
            <button
              type="button"
              disabled={isLoading || Boolean(submittingId)}
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 text-xs text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[var(--accent)]' : ''}`} aria-hidden="true" />
              <span>Volver a buscar</span>
            </button>
          </div>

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
              No se encontraron candidatos automáticos. Pega una URL directa de YouTube abajo.
            </div>
          ) : (
            <div className="space-y-2.5">
              {candidates.map((candidate) => (
                <YoutubeCandidateItem
                  key={candidate.id}
                  candidate={candidate}
                  expectedDurationSec={job.metadata.expectedDurationSec}
                  isCurrent={candidate.url === job.youtubeUrl}
                  isSubmitting={submittingId === candidate.id}
                  onSelect={(selected) => {
                    void submitReplacement({
                      key: selected.id,
                      youtubeUrl: selected.url,
                      youtubeTitle: selected.title,
                      youtubeThumbnailUrl: selected.thumbnailUrl,
                    });
                  }}
                />
              ))}
            </div>
          )}
        </div>

        <ManualYoutubeUrlForm
          key={job.id}
          disabled={Boolean(submittingId)}
          isSubmitting={submittingId === 'manual'}
          onSubmitUrl={(url) => void submitReplacement({ key: 'manual', youtubeUrl: url })}
        />
      </div>
    </div>
  );
}
