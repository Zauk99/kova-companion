'use client';

import { FileSpreadsheet, Loader2, Upload, X } from 'lucide-react';

interface CsvSelectedFileFormProps {
  file: File;
  playlistName: string;
  isUploading: boolean;
  onPlaylistNameChange: (value: string) => void;
  onClearFile: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function CsvSelectedFileForm({
  file,
  playlistName,
  isUploading,
  onPlaylistNameChange,
  onClearFile,
  onSubmit,
}: CsvSelectedFileFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
            <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="csv-dropzone-title"
              className="truncate text-sm font-medium text-[var(--text-primary)]"
            >
              {file.name}
            </h2>
            <p className="font-mono text-xs text-[var(--text-secondary)]">
              {formatFileSize(file.size)} · Listo para encolar
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClearFile}
          disabled={isUploading}
          aria-label="Quitar archivo seleccionado"
          className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label
            htmlFor="playlist-name-input"
            className="block font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]"
          >
            Nombre de la playlist (carpeta en ./downloads)
          </label>
          <input
            id="playlist-name-input"
            type="text"
            value={playlistName}
            onChange={(event) => onPlaylistNameChange(event.target.value)}
            placeholder="Ej. Clásicos de estudio"
            maxLength={120}
            required
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={isUploading || playlistName.trim().length === 0}
          className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-foreground)] transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isUploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Importando…
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" aria-hidden="true" />
              Añadir a la cola
            </>
          )}
        </button>
      </div>
    </form>
  );
}
