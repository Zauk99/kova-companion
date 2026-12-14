'use client';

import { Pause, Play, RotateCcw, Trash2 } from 'lucide-react';
import type { QueueAction, QueueSummary } from '@/types/kova';

interface QueueControlsBarProps {
  isRunning: boolean;
  isPaused: boolean;
  isConnected: boolean;
  pendingAction: QueueAction | null;
  summary: QueueSummary;
  onAction: (action: QueueAction) => void;
}

export function QueueControlsBar({
  isRunning,
  isPaused,
  isConnected,
  pendingAction,
  summary,
  onAction,
}: QueueControlsBarProps) {
  const hasStartableJobs = summary.queued > 0 || summary.paused > 0;
  const resolvedCount = summary.completed + summary.skipped;
  const globalRatio = summary.total > 0 ? resolvedCount / summary.total : 0;
  const clampedRatio = Math.max(0, Math.min(1, globalRatio));

  return (
    <section
      aria-label="Controles de la cola de descarga"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Botonera principal */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={
              isRunning || !hasStartableJobs || pendingAction !== null
            }
            onClick={() => onAction('start')}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-foreground)] transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            {isPaused ? 'Reanudar descarga' : 'Iniciar descarga'}
          </button>

          <button
            type="button"
            disabled={!isRunning || pendingAction !== null}
            onClick={() => onAction('pause')}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Pause className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            Pausar
          </button>

          <button
            type="button"
            disabled={summary.error === 0 || pendingAction !== null}
            onClick={() => onAction('retry_all')}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-4 w-4 text-[var(--status-warn)]" aria-hidden="true" />
            Reintentar fallidos
            {summary.error > 0 && (
              <span className="rounded-lg bg-[var(--bg-base)] px-1.5 py-0.5 font-mono text-xs text-[var(--status-warn)]">
                {summary.error}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={summary.completed === 0 || pendingAction !== null}
            onClick={() => onAction('clear_completed')}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-4 py-2.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Limpiar completados
          </button>
        </div>

        {/* Contador global y estado SSE */}
        <div className="flex flex-wrap items-center gap-3 lg:justify-end">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2">
            <span
              className={`h-2 w-2 rounded-sm ${
                isConnected ? 'bg-[var(--status-ok)]' : 'bg-[var(--status-warn)]'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono text-xs text-[var(--text-secondary)]">
              {isConnected ? 'En vivo' : 'Reconectando'}
            </span>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2">
            <span className="font-mono text-xs uppercase tracking-[0.1em] text-[var(--text-secondary)]">
              Listas{' '}
            </span>
            <span className="font-mono text-sm font-medium text-[var(--text-primary)]">
              {resolvedCount} / {summary.total}
            </span>
            {summary.skipped > 0 && (
              <span className="ml-2 font-mono text-[11px] text-[var(--text-secondary)]">
                ({summary.skipped} omit.)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Progreso global (solo GPU transform) */}
      <div className="mt-4 space-y-1.5">
        <div className="h-1.5 w-full overflow-hidden rounded-lg bg-[var(--bg-base)]">
          <div
            className="h-full w-full origin-left bg-[var(--accent)] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${clampedRatio})` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-secondary)]">
          <span>
            {summary.active > 0
              ? `${summary.active} en proceso · ${summary.queued} en espera`
              : isPaused && summary.queued > 0
                ? `Cola pausada · ${summary.queued} pendientes`
                : summary.queued > 0
                  ? `${summary.queued} en espera`
                  : 'Sin descargas activas'}
          </span>
          <span>{Math.round(clampedRatio * 100)}%</span>
        </div>
      </div>
    </section>
  );
}
