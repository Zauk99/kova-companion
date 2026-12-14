'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, SlidersHorizontal, Upload } from 'lucide-react';
import type { QueueSnapshot } from '@/types/kova';
import { CsvSelectedFileForm } from '@/components/queue/CsvSelectedFileForm';

interface CsvImportResponse {
  playlistName?: string;
  addedCount?: number;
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
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const selectFile = (file: File | null): void => {
    setErrorMessage(null);
    setFeedbackMessage(null);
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
    setPlaylistName(deriveLocalPlaylistName(file.name));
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

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!selectedFile || isUploading) return;
    setIsUploading(true);
    setErrorMessage(null);
    setFeedbackMessage(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('playlistName', playlistName.trim());

      const response = await fetch('/api/import/csv', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json()) as CsvImportResponse;
      if (!response.ok || !payload.snapshot) {
        setErrorMessage(payload.error ?? 'No se pudo importar el archivo CSV.');
        return;
      }

      onImported(payload.snapshot);
      const added = payload.addedCount ?? 0;
      const targetName = payload.playlistName ?? playlistName;
      setFeedbackMessage(
        `Se añadieron ${added} ${added === 1 ? 'pista' : 'pistas'} en «${targetName}».`
      );
      setSelectedFile(null);
      setPlaylistName('');
    } catch {
      setErrorMessage('Error de conexión al enviar el archivo CSV al servidor local.');
    } finally {
      setIsUploading(false);
    }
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
            aquí o selecciónalo desde tu equipo para preparar el lote en MP3 320 kbps.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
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
      {feedbackMessage && (
        <p role="status" className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--status-ok)]/30 bg-[var(--bg-base)] px-3.5 py-2.5 text-xs text-[var(--status-ok)]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedbackMessage}</span>
        </p>
      )}
    </section>
  );
}
