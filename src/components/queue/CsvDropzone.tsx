'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Info,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type {
  CsvCollisionResponse,
  CsvImportBatchSummary,
  PlaylistCollisionStrategy,
  QueueSnapshot,
} from '@/types/kova';
import { CsvSelectedFileForm } from '@/components/queue/CsvSelectedFileForm';
import { PlaylistCollisionModal } from '@/components/queue/PlaylistCollisionModal';

interface CsvImportApiResponse extends Partial<CsvImportBatchSummary> {
  collision?: boolean;
  existingPlaylist?: string;
  existingFolder?: string;
  existingTrackCount?: number;
  suggestedNewName?: string;
  snapshot?: QueueSnapshot;
  error?: string;
}

interface CsvDropzoneProps {
  onImported: (snapshot: QueueSnapshot) => void;
}

function deriveLocalPlaylistName(fileName: string): string {
  const cleaned = fileName
    .replace(/^.*[\\/]/, '')
    .replace(/\.csv$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Playlist de Exportify';
}

export function CsvDropzone({ onImported }: CsvDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [playlistName, setPlaylistName] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [batchSummary, setBatchSummary] = useState<CsvImportBatchSummary | null>(null);
  const [collision, setCollision] = useState<CsvCollisionResponse | null>(null);

  const selectFile = (file: File | null): void => {
    setErrorMessage(null);
    setBatchSummary(null);
    setCollision(null);
    if (!file) {
      setSelectedFile(null);
      setPlaylistName('');
      return;
    }

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setErrorMessage('Solo se admiten archivos .csv exportados desde Exportify.');
      return;
    }

    setSelectedFile(file);
    setPlaylistName((prev) =>
      prev.trim().length > 0 ? prev : deriveLocalPlaylistName(file.name)
    );
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    selectFile(event.target.files?.[0] ?? null);
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files?.[0] ?? null);
  };

  const submitImport = async (options?: {
    collisionStrategy?: PlaylistCollisionStrategy;
    overridePlaylistName?: string;
  }): Promise<void> => {
    if (!selectedFile || isUploading) return;
    setIsUploading(true);
    setErrorMessage(null);
    setBatchSummary(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append(
        'playlistName',
        (options?.overridePlaylistName ?? playlistName).trim()
      );
      if (options?.collisionStrategy) {
        formData.append('collisionStrategy', options.collisionStrategy);
      }

      const response = await fetch('/api/import/csv', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json()) as CsvImportApiResponse;

      if (
        response.status === 409 &&
        payload.collision === true &&
        typeof payload.existingFolder === 'string' &&
        typeof payload.existingTrackCount === 'number' &&
        typeof payload.suggestedNewName === 'string'
      ) {
        setCollision({
          collision: true,
          existingPlaylist: payload.existingPlaylist ?? payload.existingFolder,
          existingFolder: payload.existingFolder,
          existingTrackCount: payload.existingTrackCount,
          suggestedNewName: payload.suggestedNewName,
        });
        return;
      }

      if (!response.ok || !payload.snapshot) {
        setCollision(null);
        setErrorMessage(payload.error ?? 'No se pudo importar el archivo CSV.');
        return;
      }

      setCollision(null);
      onImported(payload.snapshot);
      setBatchSummary({
        playlistName: payload.playlistName ?? playlistName,
        playlistFolder: payload.playlistFolder ?? playlistName,
        total: payload.total ?? 0,
        queuedNew: payload.queuedNew ?? 0,
        skippedSamePlaylist: payload.skippedSamePlaylist ?? 0,
        reusableOtherPlaylist: payload.reusableOtherPlaylist ?? 0,
        extraLocalCount: payload.extraLocalCount ?? 0,
      });
      setSelectedFile(null);
      setPlaylistName('');
    } catch {
      setCollision(null);
      setErrorMessage('Error de conexión al enviar el archivo CSV al servidor local.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void submitImport();
  };

  return (
    <section
      aria-labelledby="csv-dropzone-title"
      onDragOver={(event) => {
        event.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`rounded-2xl border border-dashed bg-[var(--bg-surface)] p-5 transition-colors sm:p-7 ${
        isDragging
          ? 'border-[var(--accent)] bg-[var(--bg-surface-hover)]'
          : 'border-[var(--border-subtle)]'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Seleccionar archivo CSV de Exportify"
      />

      {!selectedFile ? (
        <div className="mx-auto flex max-w-xl flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
            <Upload className="h-5 w-5" aria-hidden="true" />
          </div>

          <h2
            id="csv-dropzone-title"
            className="mt-3 font-display text-2xl font-normal text-[var(--text-primary)]"
          >
            Importar CSV de Exportify
          </h2>

          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            Arrastra un archivo <span className="font-mono text-[var(--text-primary)]">.csv</span>{' '}
            aquí o selecciónalo desde tu equipo para preparar o sincronizar tu playlist en MP3 320 kbps.
          </p>

          <div className="mt-4 w-full max-w-md text-left">
            <label
              htmlFor="csv-pre-playlist-name"
              className="block font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]"
            >
              Nombre de la playlist (opcional, se precarga al elegir CSV)
            </label>
            <input
              id="csv-pre-playlist-name"
              type="text"
              value={playlistName}
              onChange={(event) => setPlaylistName(event.target.value)}
              placeholder="Ej. Clásicos de estudio"
              maxLength={120}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-foreground)] transition-transform active:scale-[0.98]"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Seleccionar archivo CSV
            </button>

            <Link
              href="/settings"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              Ajustes y binarios
            </Link>
          </div>
        </div>
      ) : (
        <CsvSelectedFileForm
          file={selectedFile}
          playlistName={playlistName}
          isUploading={isUploading}
          onPlaylistNameChange={setPlaylistName}
          onClearFile={() => selectFile(null)}
          onSubmit={handleSubmit}
        />
      )}

      {errorMessage && (
        <p role="alert" className="mt-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-base)] px-3.5 py-2.5 text-xs text-[var(--accent)]">
          {errorMessage}
        </p>
      )}

      {batchSummary && (
        <div className="mt-4 space-y-2">
          <p
            role="status"
            className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--status-ok)]/30 bg-[var(--bg-base)] px-3.5 py-2.5 text-xs text-[var(--status-ok)]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-medium text-[var(--text-primary)]">
                {batchSummary.playlistName}:
              </strong>{' '}
              <span className="font-mono">
                {batchSummary.total} pistas analizadas · {batchSummary.queuedNew} nuevas ·{' '}
                {batchSummary.skippedSamePlaylist} ya en biblioteca ·{' '}
                {batchSummary.reusableOtherPlaylist} reutilizadas
              </span>
            </span>
          </p>

          {batchSummary.extraLocalCount > 0 && (
            <p className="flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warn)]" aria-hidden="true" />
              <span>
                Hay{' '}
                <span className="font-mono text-[var(--text-primary)]">
                  {batchSummary.extraLocalCount}{' '}
                  {batchSummary.extraLocalCount === 1
                    ? 'canción local'
                    : 'canciones locales'}
                </span>{' '}
                en «{batchSummary.playlistFolder}» que ya no aparecían en el CSV (conservadas en
                disco sin borrar).
              </span>
            </p>
          )}
        </div>
      )}

      <PlaylistCollisionModal
        collision={collision}
        isSubmitting={isUploading}
        onSelectStrategy={(strategy, customName) => {
          void submitImport({
            collisionStrategy: strategy,
            overridePlaylistName: customName,
          });
        }}
        onClose={() => setCollision(null)}
      />
    </section>
  );
}
