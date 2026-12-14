'use client';

import { type ChangeEvent, type DragEvent, useRef, useState } from 'react';
import { Disc3, Link2, RotateCcw, Search, Upload } from 'lucide-react';
import { DeezerCoverSearchBox } from '@/components/library/DeezerCoverSearchBox';

type CoverSourceTab = 'upload' | 'url' | 'deezer';

interface CoverEditorSectionProps {
  currentPreviewSrc?: string;
  pendingCoverDataUrl: string;
  pendingCoverUrl: string;
  defaultDeezerQuery: string;
  onChangeCoverDataUrl: (dataUrl: string) => void;
  onChangeCoverUrl: (url: string) => void;
  onClearPendingCover: () => void;
}

export function CoverEditorSection({
  currentPreviewSrc,
  pendingCoverDataUrl,
  pendingCoverUrl,
  defaultDeezerQuery,
  onChangeCoverDataUrl,
  onChangeCoverUrl,
  onClearPendingCover,
}: CoverEditorSectionProps) {
  const [activeTab, setActiveTab] = useState<CoverSourceTab>('upload');
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const hasPendingCover = Boolean(pendingCoverDataUrl || pendingCoverUrl);
  const previewSrc = pendingCoverDataUrl || pendingCoverUrl || currentPreviewSrc;

  const readImageFile = (file: File): void => {
    setFileError(null);
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setFileError('Usa una imagen en formato JPG, PNG o WebP.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setFileError('La imagen supera el límite de 15 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeCoverDataUrl(reader.result);
      }
    };
    reader.onerror = () => {
      setFileError('No se pudo leer el archivo seleccionado.');
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    if (file) readImageFile(file);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) readImageFile(file);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3.5">
      <div className="flex items-center gap-3.5">
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          {previewSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewSrc}
              alt="Vista previa de la carátula"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--text-secondary)]">
              <Disc3 className="h-8 w-8" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
            Carátula 1:1 (APIC)
          </p>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {hasPendingCover
              ? 'Nueva portada lista para incrustar al guardar.'
              : 'Sube una imagen, pega una URL o elige una portada oficial de Deezer.'}
          </p>
          {hasPendingCover && (
            <button
              type="button"
              onClick={onClearPendingCover}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Descartar portada nueva</span>
            </button>
          )}
        </div>
      </div>

      {/* Selector de fuente de portada */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
        {(
          [
            { id: 'upload', label: 'Archivo', icon: Upload },
            { id: 'url', label: 'URL', icon: Link2 },
            { id: 'deezer', label: 'Deezer', icon: Search },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                active
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 ${active ? 'text-[var(--accent)]' : ''}`}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'upload' && (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border border-dashed p-3.5 text-center transition-colors ${
            isDragging
              ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          <p className="text-xs text-[var(--text-secondary)]">
            Arrastra un archivo <span className="font-mono text-[var(--text-primary)]">.jpg</span> o{' '}
            <span className="font-mono text-[var(--text-primary)]">.png</span> aquí
          </p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-2.5 inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-base)]"
          >
            <Upload className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span>Elegir imagen del equipo</span>
          </button>
          {fileError && <p className="mt-2 text-xs text-[var(--accent)]">{fileError}</p>}
        </div>
      )}

      {activeTab === 'url' && (
        <div className="space-y-1.5">
          <label
            htmlFor="cover-url-input"
            className="block text-xs text-[var(--text-secondary)]"
          >
            URL directa de imagen (JPG o PNG)
          </label>
          <input
            id="cover-url-input"
            type="url"
            value={pendingCoverUrl}
            onChange={(event) => onChangeCoverUrl(event.target.value)}
            placeholder="https://e-cdns-images.dzcdn.net/..."
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
      )}

      {activeTab === 'deezer' && (
        <DeezerCoverSearchBox
          key={defaultDeezerQuery}
          initialQuery={defaultDeezerQuery}
          selectedCoverUrl={pendingCoverUrl}
          onSelectCoverUrl={onChangeCoverUrl}
        />
      )}
    </div>
  );
}
