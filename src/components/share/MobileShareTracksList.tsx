'use client';

import { useState } from 'react';
import { ChevronDown, Download, Music } from 'lucide-react';
import type { ShareTrackSummary } from '@/types/kova';
import { formatBytes } from '@/lib/share/format';

interface MobileShareTracksListProps {
  token: string;
  tracks: ShareTrackSummary[];
}

export function MobileShareTracksList({
  token,
  tracks,
}: MobileShareTracksListProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      aria-label="Descarga individual de pistas MP3"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Music className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Descargar pistas sueltas (.mp3)
            </p>
            <p className="font-mono text-[11px] text-[var(--text-secondary)]">
              {tracks.length} {tracks.length === 1 ? 'archivo' : 'archivos'} disponibles
            </p>
          </div>
        </div>

        <ChevronDown
          className={`h-5 w-5 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 ${
            expanded ? 'rotate-180' : 'rotate-0'
          }`}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] [touch-action:pan-y]">
          {tracks.map((track, index) => {
            const href = `/api/share/${encodeURIComponent(token)}/download?mode=track&file=${encodeURIComponent(track.fileName)}`;

            return (
              <li
                key={track.fileName}
                className="queue-row-optimized flex items-center justify-between gap-3 px-4 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                    <span className="mr-2 font-mono text-xs text-[var(--text-secondary)]">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    {track.title}
                  </p>
                  <p className="mt-0.5 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="truncate">{track.artist}</span>
                    <span className="shrink-0 opacity-50">·</span>
                    <span className="shrink-0 font-mono text-[11px]">
                      {formatBytes(track.sizeBytes)}
                    </span>
                  </p>
                </div>

                <a
                  href={href}
                  download={track.fileName}
                  aria-label={`Descargar ${track.title}`}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-transform active:scale-95"
                >
                  <Download className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
