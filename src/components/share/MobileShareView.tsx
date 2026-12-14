'use client';

import { useEffect, useState } from 'react';
import {
  Archive,
  Clock,
  Disc3,
  FileJson,
  Wifi,
} from 'lucide-react';
import type { ShareTrackSummary } from '@/types/kova';
import { formatBytes, formatCountdownMs } from '@/lib/share/format';
import { MobileShareTracksList } from '@/components/share/MobileShareTracksList';
import { ShareExpiredView } from '@/components/share/ShareExpiredView';

interface MobileShareViewProps {
  token: string;
  playlistName: string;
  expiresAt: number;
  totalSizeBytes: number;
  tracks: ShareTrackSummary[];
}

export function MobileShareView({
  token,
  playlistName,
  expiresAt,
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

  return (
    <div className="space-y-4">
      {/* Cabecera compacta de marca */}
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

      {/* Tarjeta principal de la playlist */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">
          <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Playlist lista para descargar</span>
        </p>

        <h1 className="mt-1.5 font-display text-3xl leading-tight font-normal text-[var(--text-primary)]">
          {playlistName}
        </h1>

        <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs text-[var(--text-secondary)]">
          <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1 text-[var(--text-primary)]">
            {tracks.length} {tracks.length === 1 ? 'canción' : 'canciones'}
          </span>
          <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1">
            ~{formatBytes(totalSizeBytes)}
          </span>
          <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-2.5 py-1">
            MP3 320k + JSON
          </span>
        </div>

        {/* Acciones principales */}
        <div className="mt-5 space-y-2.5">
          <a
            href={zipHref}
            className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[var(--accent)] px-4 py-3 text-center text-sm font-semibold text-[var(--accent-foreground)] transition-transform active:scale-[0.98]"
          >
            <Archive className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Descargar pack completo (.zip · MP3 + JSON)</span>
          </a>

          <a
            href={jsonHref}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-center text-xs font-medium text-[var(--text-primary)] transition-transform active:scale-[0.98]"
          >
            <FileJson className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span>Descargar solo el .json de Kova</span>
          </a>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
          Descomprime el <span className="font-mono text-[var(--text-primary)]">.zip</span> en
          tu carpeta de música e importa el archivo{' '}
          <span className="font-mono text-[var(--text-primary)]">.json</span> dentro de Kova
          para recuperar la playlist con su orden y duraciones exactas.
        </p>
      </section>

      {/* Lista desplegable de pistas sueltas */}
      <MobileShareTracksList token={token} tracks={tracks} />
    </div>
  );
}
