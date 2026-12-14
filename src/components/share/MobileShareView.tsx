'use client';

import { useEffect, useState } from 'react';
import {
  Archive,
  Clock,
  Disc3,
  FileJson,
  Sparkles,
  Wifi,
} from 'lucide-react';
import type { ShareExportMode, ShareTrackSummary } from '@/types/kova';
import { formatBytes, formatCountdownMs } from '@/lib/share/format';
import { MobileShareTracksList } from '@/components/share/MobileShareTracksList';
import { ShareExpiredView } from '@/components/share/ShareExpiredView';

interface MobileShareViewProps {
  token: string;
  playlistName: string;
  expiresAt: number;
  exportMode: ShareExportMode;
  totalPlaylistTracks: number;
  totalSizeBytes: number;
  tracks: ShareTrackSummary[];
}

export function MobileShareView({
  token,
  playlistName,
  expiresAt,
  exportMode,
  totalPlaylistTracks,
  totalSizeBytes,
  tracks,
}: MobileShareViewProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remainingMs = Math.max(0, expiresAt - nowMs);
  if (remainingMs <= 0) {
    return <ShareExpiredView reason="expired" />;
  }

  const encodedToken = encodeURIComponent(token);
  const zipHref = `/api/share/${encodedToken}/download?mode=zip`;
  const jsonHref = `/api/share/${encodedToken}/download?mode=json`;
  const isIncremental = exportMode === 'incremental';
  const newLabel = tracks.length === 1 ? 'MP3 nuevo' : 'MP3 nuevos';
  const totalLabel = totalPlaylistTracks === 1 ? 'pista' : 'pistas';

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent)]">
            <Disc3 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="font-display text-xl leading-none font-normal text-[var(--text-primary)]">
              Kova
            </p>
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              Wi-Fi local
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--status-ok)]">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{formatCountdownMs(remainingMs)}</span>
        </span>
      </header>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">
          {isIncremental ? (
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {isIncremental
              ? `Pack incremental (${tracks.length} ${newLabel} + JSON completo de ${totalPlaylistTracks} ${totalLabel})`
              : `Pack completo (${totalPlaylistTracks} MP3 + JSON)`}
          </span>
        </p>

        <h1 className="mt-1.5 font-display text-3xl leading-tight font-normal text-[var(--text-primary)]">
          {playlistName}
        </h1>

        <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs text-[var(--text-secondary)]">
          <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1 text-[var(--text-primary)]">
            {isIncremental
              ? `${tracks.length} ${newLabel}`
              : `${totalPlaylistTracks} ${totalPlaylistTracks === 1 ? 'canción' : 'canciones'}`}
          </span>
          <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1">
            ~{formatBytes(totalSizeBytes)}
          </span>
          <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1">
            {isIncremental
              ? `JSON completo (${totalPlaylistTracks} ${totalLabel})`
              : 'MP3 320k + JSON'}
          </span>
        </div>

        <div className="mt-5 space-y-2.5">
          <a
            href={zipHref}
            className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[var(--accent)] px-4 py-3 text-center text-sm font-semibold text-[var(--accent-foreground)] transition-transform active:scale-[0.98]"
          >
            <Archive className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              {isIncremental
                ? `Descargar pack incremental (${tracks.length} ${newLabel} + JSON de ${totalPlaylistTracks} ${totalLabel})`
                : `Descargar pack completo (${totalPlaylistTracks} MP3 + JSON)`}
            </span>
          </a>

          <a
            href={jsonHref}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-center text-xs font-medium text-[var(--text-primary)] transition-transform active:scale-[0.98]"
          >
            <FileJson className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span>
              Descargar solo el .json completo de Kova ({totalPlaylistTracks} {totalLabel})
            </span>
          </a>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
          {isIncremental ? (
            <>
              Descomprime el <span className="font-mono text-[var(--text-primary)]">.zip</span> en
              tu carpeta de música para añadir solo las pistas nuevas e importa el{' '}
              <span className="font-mono text-[var(--text-primary)]">.json</span> completo en Kova
              sin perder tus canciones anteriores.
            </>
          ) : (
            <>
              Descomprime el <span className="font-mono text-[var(--text-primary)]">.zip</span> en
              tu carpeta de música e importa el archivo{' '}
              <span className="font-mono text-[var(--text-primary)]">.json</span> dentro de Kova
              para recuperar la playlist con su orden y duraciones exactas.
            </>
          )}
        </p>
      </section>

      <MobileShareTracksList token={token} tracks={tracks} />
    </div>
  );
}
