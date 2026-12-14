'use client';

import { useState } from 'react';
import { QrCode, Sparkles } from 'lucide-react';
import type { QrShareTarget } from '@/components/share/QrShareModal';

export interface CompletedPlaylistEntry {
  playlistFolder: string;
  playlistName: string;
  completedCount: number;
  skippedCount: number;
  newBatchFiles: string[];
  hasPendingJobs: boolean;
}

interface CompletedPlaylistsShareBarProps {
  playlists: CompletedPlaylistEntry[];
  onOpenShare: (target: QrShareTarget) => void;
}

export function CompletedPlaylistsShareBar({
  playlists,
  onOpenShare,
}: CompletedPlaylistsShareBarProps) {
  const [selectedFolder, setSelectedFolder] = useState<string>('');

  if (playlists.length === 0) return null;

  const activeEntry =
    playlists.find((item) => item.playlistFolder === selectedFolder) ??
    playlists[0];

  const hasNewBatch = activeEntry.newBatchFiles.length > 0;
  const showIncrementalPrimary =
    hasNewBatch && !activeEntry.hasPendingJobs && activeEntry.skippedCount > 0;

  return (
    <section
      aria-label="Envío rápido al móvil por código QR"
      className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--status-ok)]">
          Listo para Kova
        </p>
        <p className="mt-0.5 text-sm font-medium text-[var(--text-primary)]">
          {playlists.length === 1
            ? `${activeEntry.playlistName} · ${activeEntry.completedCount} ${activeEntry.completedCount === 1 ? 'pista nueva' : 'pistas nuevas'}${activeEntry.skippedCount > 0 ? ` · ${activeEntry.skippedCount} ya en biblioteca` : ''}`
            : `${playlists.length} playlists listas para transferir al móvil`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {playlists.length > 1 && (
          <select
            aria-label="Seleccionar playlist para enviar por QR"
            value={activeEntry.playlistFolder}
            onChange={(event) => setSelectedFolder(event.target.value)}
            className="min-h-[44px] max-w-[240px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          >
            {playlists.map((item) => (
              <option key={item.playlistFolder} value={item.playlistFolder}>
                {item.playlistName} ({item.completedCount + item.skippedCount})
              </option>
            ))}
          </select>
        )}

        {hasNewBatch && (
          <button
            type="button"
            onClick={() =>
              onOpenShare({
                playlistFolder: activeEntry.playlistFolder,
                playlistName: activeEntry.playlistName,
                initialMode: 'incremental',
                incrementalFiles: activeEntry.newBatchFiles,
              })
            }
            className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-medium transition-transform active:scale-[0.98] ${
              showIncrementalPrimary
                ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                : 'border border-[var(--accent)]/45 bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            <Sparkles
              className={`h-4 w-4 ${showIncrementalPrimary ? '' : 'text-[var(--accent)]'}`}
              aria-hidden="true"
            />
            <span>
              Enviar solo nuevas (QR)
            </span>
            <span
              className={`rounded-lg px-1.5 py-0.5 font-mono text-[11px] ${
                showIncrementalPrimary
                  ? 'bg-[var(--accent-foreground)]/15 text-[var(--accent-foreground)]'
                  : 'bg-[var(--bg-base)] text-[var(--accent)]'
              }`}
            >
              {activeEntry.newBatchFiles.length}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            onOpenShare({
              playlistFolder: activeEntry.playlistFolder,
              playlistName: activeEntry.playlistName,
              initialMode: 'full',
              incrementalFiles: hasNewBatch ? activeEntry.newBatchFiles : undefined,
            })
          }
          className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-medium transition-transform active:scale-[0.98] ${
            showIncrementalPrimary
              ? 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
              : 'bg-[var(--accent)] text-[var(--accent-foreground)]'
          }`}
        >
          <QrCode className="h-4 w-4" aria-hidden="true" />
          <span>{hasNewBatch ? 'Pack completo (QR)' : 'Enviar al móvil (QR)'}</span>
        </button>
      </div>
    </section>
  );
}
