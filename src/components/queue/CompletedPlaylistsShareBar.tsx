'use client';

import { useState } from 'react';
import { QrCode } from 'lucide-react';
import type { QrShareTarget } from '@/components/share/QrShareModal';

export interface CompletedPlaylistEntry {
  playlistFolder: string;
  playlistName: string;
  completedCount: number;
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
            ? `${activeEntry.playlistName} · ${activeEntry.completedCount} ${activeEntry.completedCount === 1 ? 'pista completada' : 'pistas completadas'}`
            : `${playlists.length} playlists con pistas listas para transferir`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {playlists.length > 1 && (
          <select
            aria-label="Seleccionar playlist completada para enviar por QR"
            value={activeEntry.playlistFolder}
            onChange={(event) => setSelectedFolder(event.target.value)}
            className="min-h-[44px] max-w-[240px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          >
            {playlists.map((item) => (
              <option key={item.playlistFolder} value={item.playlistFolder}>
                {item.playlistName} ({item.completedCount})
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() =>
            onOpenShare({
              playlistFolder: activeEntry.playlistFolder,
              playlistName: activeEntry.playlistName,
            })
          }
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-foreground)] transition-transform active:scale-[0.98]"
        >
          <QrCode className="h-4 w-4" aria-hidden="true" />
          <span>Enviar al móvil (QR)</span>
        </button>
      </div>
    </section>
  );
}
