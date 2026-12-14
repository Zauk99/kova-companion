'use client';

import { memo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Disc3,
  Film,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { DownloadJob, JobStatus } from '@/types/kova';

interface QueueJobRowProps {
  job: DownloadJob;
  onRetry: (jobId: string) => void;
  onChangeVideo: (job: DownloadJob) => void;
}

const STATUS_LABELS: Record<JobStatus, string> = {
  queued: 'En cola',
  resolving_metadata: 'Buscando portada',
  searching_youtube: 'Buscando vídeo',
  downloading: 'Descargando',
  tagging: 'Etiquetando',
  completed: 'Lista',
  error: 'Error',
  paused: 'Pausada',
};

function getStatusClasses(status: JobStatus): string {
  switch (status) {
    case 'completed':
      return 'border-[var(--status-ok)]/30 text-[var(--status-ok)]';
    case 'error':
      return 'border-[var(--accent)]/40 text-[var(--accent)]';
    case 'downloading':
    case 'searching_youtube':
    case 'resolving_metadata':
    case 'tagging':
      return 'border-[var(--status-warn)]/35 text-[var(--status-warn)]';
    default:
      return 'border-[var(--border-subtle)] text-[var(--text-secondary)]';
  }
}

function isActiveStatus(status: JobStatus): boolean {
  return (
    status === 'resolving_metadata' ||
    status === 'searching_youtube' ||
    status === 'downloading' ||
    status === 'tagging'
  );
}

function formatDuration(seconds: number | undefined): string | null {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const QueueJobRow = memo(function QueueJobRow({
  job,
  onRetry,
  onChangeVideo,
}: QueueJobRowProps) {
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);

  const coverUrl = job.metadata.coverUrl;
  const showCoverImage = Boolean(coverUrl && failedCoverUrl !== coverUrl);
  const active = isActiveStatus(job.status);
  const progressClamped = Math.max(0, Math.min(100, job.progress));
  const durationLabel = formatDuration(job.metadata.expectedDurationSec);

  return (
    <article className="queue-row-optimized rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 transition-colors hover:bg-[var(--bg-surface-hover)] sm:p-4">
      <div className="flex items-start gap-3.5">
        {/* Portada cuadrada 1:1 o placeholder Hi-Fi */}
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          {showCoverImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverUrl}
              alt={`Portada de ${job.metadata.album}`}
              width={48}
              height={48}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailedCoverUrl(coverUrl ?? null)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--text-secondary)]">
              <Disc3 className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Metadatos y barra de progreso */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {job.metadata.trackNumber !== undefined && (
                  <span className="shrink-0 font-mono text-xs text-[var(--text-secondary)]">
                    {String(job.metadata.trackNumber).padStart(2, '0')}
                  </span>
                )}
                <h3 className="truncate text-sm font-medium text-[var(--text-primary)]">
                  {job.metadata.title}
                </h3>
              </div>

              <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                <span>{job.metadata.artist}</span>
                <span className="mx-1.5 opacity-50">·</span>
                <span>{job.metadata.album}</span>
                {durationLabel && (
                  <>
                    <span className="mx-1.5 opacity-50">·</span>
                    <span className="font-mono">{durationLabel}</span>
                  </>
                )}
              </p>
            </div>

            {/* Estado y acciones individuales */}
            <div className="flex flex-wrap shrink-0 items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-xl border bg-[var(--bg-base)] px-2.5 py-1 font-mono text-[11px] ${getStatusClasses(job.status)}`}
              >
                {active && (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                )}
                {job.status === 'completed' && (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                )}
                {job.status === 'error' && (
                  <AlertCircle className="h-3 w-3" aria-hidden="true" />
                )}
                {STATUS_LABELS[job.status]}
              </span>

              <button
                type="button"
                disabled={active}
                onClick={() => onChangeVideo(job)}
                title={
                  active
                    ? 'Espera a que termine esta pista para cambiar el vídeo'
                    : 'Elegir otro vídeo de YouTube para esta pista'
                }
                className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-base)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Film className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                <span>Cambiar vídeo</span>
              </button>

              {job.status === 'error' && (
                <button
                  type="button"
                  onClick={() => onRetry(job.id)}
                  className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-base)]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                  <span>Reintentar</span>
                </button>
              )}
            </div>
          </div>

          {/* Barra de progreso acelerada por GPU */}
          <div className="mt-2.5 flex items-center gap-3">
            <div className="h-1 flex-1 overflow-hidden rounded-lg bg-[var(--bg-base)]">
              <div
                className={`h-full w-full origin-left transition-transform duration-200 ease-out ${
                  job.status === 'completed'
                    ? 'bg-[var(--status-ok)]'
                    : job.status === 'error'
                      ? 'bg-[var(--accent)]'
                      : 'bg-[var(--accent)]'
                }`}
                style={{ transform: `scaleX(${progressClamped / 100})` }}
              />
            </div>
            <span className="w-9 shrink-0 text-right font-mono text-[11px] text-[var(--text-secondary)]">
              {progressClamped}%
            </span>
          </div>

          {job.status === 'error' && job.errorMessage && (
            <p className="mt-2 text-xs leading-relaxed text-[var(--accent)]">
              {job.errorMessage}
            </p>
          )}
        </div>
      </div>
    </article>
  );
});
