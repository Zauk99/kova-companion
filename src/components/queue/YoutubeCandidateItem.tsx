'use client';

import { Check, Film, Loader2 } from 'lucide-react';
import type { YoutubeCandidate } from '@/types/kova';

interface YoutubeCandidateItemProps {
  candidate: YoutubeCandidate;
  expectedDurationSec?: number;
  durationRefLabel?: string;
  isCurrent: boolean;
  isSubmitting: boolean;
  onSelect: (candidate: YoutubeCandidate) => void;
}

function formatDuration(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return '--:--';
  }
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatDeltaBadge(
  candidateSec: number | undefined,
  expectedSec: number | undefined,
  refLabel: string
): { label: string; toneClass: string } | null {
  if (
    candidateSec === undefined ||
    expectedSec === undefined ||
    !Number.isFinite(candidateSec) ||
    !Number.isFinite(expectedSec) ||
    expectedSec <= 0
  ) {
    return null;
  }

  const diff = Math.round(candidateSec - expectedSec);
  const absDiff = Math.abs(diff);
  const sign = diff > 0 ? '+' : diff < 0 ? '-' : '±';
  const label = `${sign}${absDiff}s vs ${refLabel}`;

  if (absDiff <= 10) {
    return { label, toneClass: 'border-[var(--status-ok)]/35 text-[var(--status-ok)]' };
  }
  if (absDiff <= 25) {
    return { label, toneClass: 'border-[var(--status-warn)]/35 text-[var(--status-warn)]' };
  }
  return { label, toneClass: 'border-[var(--accent)]/40 text-[var(--accent)]' };
}

export function YoutubeCandidateItem({
  candidate,
  expectedDurationSec,
  durationRefLabel = 'CSV',
  isCurrent,
  isSubmitting,
  onSelect,
}: YoutubeCandidateItemProps) {
  const delta = formatDeltaBadge(
    candidate.durationSec,
    expectedDurationSec,
    durationRefLabel
  );

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3 sm:flex-row sm:items-center">
      <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
        {candidate.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={candidate.thumbnailUrl}
            alt={`Miniatura de ${candidate.title}`}
            width={112}
            height={64}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[var(--text-secondary)]">
            <Film className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
        <span className="absolute right-1.5 bottom-1.5 rounded-lg bg-[var(--bg-base)]/90 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
          {formatDuration(candidate.durationSec)}
        </span>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="line-clamp-2 text-sm font-medium leading-snug text-[var(--text-primary)]">
          {candidate.title}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
          <span className="truncate">{candidate.channel}</span>
          {delta && (
            <span
              className={`inline-flex rounded-lg border bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] ${delta.toneClass}`}
            >
              {delta.label}
            </span>
          )}
          {isCurrent && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
              <Check className="h-3 w-3 text-[var(--status-ok)]" aria-hidden="true" />
              Actual
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={isSubmitting}
        onClick={() => onSelect(candidate)}
        className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--bg-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSubmitting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" aria-hidden="true" />
        ) : null}
        <span>Usar vídeo</span>
      </button>
    </div>
  );
}
