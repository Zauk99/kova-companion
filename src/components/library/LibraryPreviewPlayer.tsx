'use client';

import { type ChangeEvent, useState } from 'react';
import { Disc3, Loader2, Pause, Play, X } from 'lucide-react';
import type { LibraryTrackItem } from '@/types/kova';

interface LibraryPreviewPlayerProps {
  track: LibraryTrackItem | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
  onTogglePlayPause: () => void;
  onSeek: (seconds: number) => void;
  onClose: () => void;
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function LibraryPreviewPlayer({
  track,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  error,
  onTogglePlayPause,
  onSeek,
  onClose,
}: LibraryPreviewPlayerProps) {
  const [scrubValue, setScrubValue] = useState<number | null>(null);
  const [isPointerScrubbing, setIsPointerScrubbing] = useState(false);

  if (!track) return null;

  const effectiveTime = scrubValue ?? currentTime;
  const maxDuration = duration > 0 ? duration : 0;
  const progressPercent =
    maxDuration > 0 ? Math.min(100, Math.max(0, (effectiveTime / maxDuration) * 100)) : 0;

  const handleRangeChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const next = Number.parseFloat(event.target.value);
    if (!Number.isFinite(next)) return;
    if (isPointerScrubbing) {
      setScrubValue(next);
    } else {
      setScrubValue(null);
      onSeek(next);
    }
  };

  const finishScrub = (): void => {
    setIsPointerScrubbing(false);
    if (scrubValue !== null) {
      onSeek(scrubValue);
      setScrubValue(null);
    }
  };

  return (
    <aside
      aria-label="Reproductor de preescucha"
      className="fixed right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 z-40 md:right-8 md:bottom-5 md:left-[calc(16rem+2rem)]"
    >
      <div className="mx-auto w-full max-w-5xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 shadow-2xl sm:px-4 sm:py-3">
        <div className="flex items-center gap-3">
          {/* Carátula */}
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)]">
            {track.tags.coverDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={track.tags.coverDataUrl}
                alt={`Portada de ${track.tags.title}`}
                width={44}
                height={44}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[var(--text-secondary)]">
                <Disc3 className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
          </div>

          {/* Título, artista y barra interactiva */}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium leading-tight text-[var(--text-primary)]">
                  {track.tags.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                  {track.tags.artist || 'Sin artista'}
                  <span className="mx-1.5 opacity-45">·</span>
                  <span className="font-mono text-[11px]">{track.playlistFolder}</span>
                </p>
              </div>

              <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)]">
                {formatClock(effectiveTime)} / {formatClock(maxDuration)}
              </span>
            </div>

            {/* Barra de progreso interactiva (touch-action: none) */}
            <div className="relative mt-2 flex h-5 items-center [touch-action:none]">
              <div className="h-1.5 w-full overflow-hidden rounded-xl bg-[var(--bg-elevated)]">
                <div
                  className="h-full origin-left bg-[var(--accent)]"
                  style={{ transform: `scaleX(${progressPercent / 100})` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={maxDuration || 1}
                step={0.1}
                disabled={maxDuration <= 0}
                value={Math.min(effectiveTime, maxDuration || 1)}
                onPointerDown={() => setIsPointerScrubbing(true)}
                onChange={handleRangeChange}
                onPointerUp={finishScrub}
                onPointerCancel={finishScrub}
                onBlur={finishScrub}
                aria-label="Posición de reproducción"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [touch-action:none] disabled:cursor-not-allowed"
              />
            </div>

            {error && (
              <p role="alert" className="mt-1 text-[11px] text-[var(--accent)]">
                {error}
              </p>
            )}
          </div>

          {/* Botones Play/Pause y Cerrar (>= 44x44px) */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePlayPause}
              aria-label={isPlaying ? 'Pausar preescucha' : 'Reproducir preescucha'}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] transition-transform active:scale-95"
            >
              {isBuffering ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 translate-x-[1px] fill-current" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar reproductor de preescucha"
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
