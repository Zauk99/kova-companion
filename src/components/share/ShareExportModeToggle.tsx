'use client';

import type { ShareExportMode } from '@/types/kova';

interface ShareExportModeToggleProps {
  exportMode: ShareExportMode;
  incrementalCount: number;
  totalPlaylistTracks: number;
  disabled: boolean;
  onChangeMode: (mode: ShareExportMode) => void;
}

export function ShareExportModeToggle({
  exportMode,
  incrementalCount,
  totalPlaylistTracks,
  disabled,
  onChangeMode,
}: ShareExportModeToggleProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Tipo de paquete a transferir"
      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
    >
      <button
        type="button"
        role="radio"
        aria-checked={exportMode === 'incremental'}
        disabled={disabled}
        onClick={() => onChangeMode('incremental')}
        className={`flex min-h-[44px] cursor-pointer flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-50 ${
          exportMode === 'incremental'
            ? 'border-[var(--accent)]/60 bg-[var(--bg-elevated)] text-[var(--text-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        <span className="text-xs font-medium">Pack incremental</span>
        <span className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
          Solo {incrementalCount} MP3 {incrementalCount === 1 ? 'nuevo' : 'nuevos'} + JSON de{' '}
          {totalPlaylistTracks}
        </span>
      </button>

      <button
        type="button"
        role="radio"
        aria-checked={exportMode === 'full'}
        disabled={disabled}
        onClick={() => onChangeMode('full')}
        className={`flex min-h-[44px] cursor-pointer flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-50 ${
          exportMode === 'full'
            ? 'border-[var(--accent)]/60 bg-[var(--bg-elevated)] text-[var(--text-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        <span className="text-xs font-medium">Pack completo</span>
        <span className="mt-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
          Todos los {totalPlaylistTracks} MP3 + JSON
        </span>
      </button>
    </div>
  );
}
