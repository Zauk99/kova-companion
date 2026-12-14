'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, FolderPlus, RefreshCw, Sparkles, X } from 'lucide-react';
import type {
  CsvCollisionResponse,
  PlaylistCollisionStrategy,
} from '@/types/kova';

interface PlaylistCollisionModalProps {
  collision: CsvCollisionResponse | null;
  isSubmitting: boolean;
  onSelectStrategy: (
    strategy: PlaylistCollisionStrategy,
    customPlaylistName?: string
  ) => void;
  onClose: () => void;
}

function PlaylistCollisionDialog({
  collision,
  isSubmitting,
  onSelectStrategy,
  onClose,
}: {
  collision: CsvCollisionResponse;
  isSubmitting: boolean;
  onSelectStrategy: (
    strategy: PlaylistCollisionStrategy,
    customPlaylistName?: string
  ) => void;
  onClose: () => void;
}) {
  const [newName, setNewName] = useState(collision.suggestedNewName);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  const handleCreateNewSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned || isSubmitting) return;
    onSelectStrategy('create_new', cleaned);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-collision-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:rounded-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--status-warn)]">
              Carpeta existente detectada
            </p>
            <h2
              id="playlist-collision-title"
              className="mt-0.5 truncate font-display text-2xl font-normal text-[var(--text-primary)]"
            >
              {collision.existingFolder}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Ya existe en <span className="font-mono text-[var(--text-primary)]">./downloads</span>{' '}
              con{' '}
              <span className="font-mono text-[var(--text-primary)]">
                {collision.existingTrackCount}{' '}
                {collision.existingTrackCount === 1 ? 'canción guardada' : 'canciones guardadas'}
              </span>
              . Elige cómo quieres importar este CSV:
            </p>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Cancelar importación"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="scroll-area flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {/* Opción 1: Actualizar / Sincronizar (Recomendada) */}
          <div className="rounded-2xl border border-[var(--accent)]/45 bg-[var(--bg-base)] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                  <h3 className="text-sm font-medium text-[var(--text-primary)]">
                    Actualizar / Sincronizar
                  </h3>
                  <span className="rounded-lg border border-[var(--status-ok)]/35 bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--status-ok)]">
                    Recomendada
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Conserva tus canciones y ediciones de{' '}
                  <span className="font-mono text-[var(--text-primary)]">/library</span>, omite
                  duplicados, reutiliza temas ya presentes en otras carpetas y descarga solo los
                  temas nuevos.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onSelectStrategy('sync')}
              className="mt-3 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-foreground)] transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${isSubmitting ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Sincronizar y bajar solo temas nuevos</span>
            </button>
          </div>

          {/* Opción 2: Crear como nueva playlist */}
          <form
            onSubmit={handleCreateNewSubmit}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-4"
          >
            <div className="flex items-center gap-2">
              <FolderPlus className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
              <h3 className="text-sm font-medium text-[var(--text-primary)]">
                Crear como nueva playlist
              </h3>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Crea una carpeta nueva sin tocar la existente y reutiliza localmente los MP3 que ya
              tengas en otras playlists.
            </p>

            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                disabled={isSubmitting}
                maxLength={120}
                required
                aria-label="Nombre para la nueva playlist"
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={isSubmitting || newName.trim().length === 0}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FolderPlus className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                <span>Crear nueva</span>
              </button>
            </div>
          </form>

          {/* Opción 3: Sobrescribir desde cero */}
          <div className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--bg-base)] p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-medium text-[var(--text-primary)]">
                  Sobrescribir desde cero
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Eliminará los{' '}
                  <span className="font-mono text-[var(--text-primary)]">
                    {collision.existingTrackCount} .mp3
                  </span>{' '}
                  actuales dentro de{' '}
                  <span className="font-mono text-[var(--text-primary)]">
                    {collision.existingFolder}
                  </span>{' '}
                  y volverá a preparar toda la playlist desde cero.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onSelectStrategy('overwrite')}
              className="mt-3 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--accent)]/45 bg-[var(--bg-surface)] px-4 text-xs font-medium text-[var(--accent)] transition-colors hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <span>Borrar MP3 actuales y sobrescribir carpeta</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PlaylistCollisionModal({
  collision,
  isSubmitting,
  onSelectStrategy,
  onClose,
}: PlaylistCollisionModalProps) {
  if (!collision) return null;

  return (
    <PlaylistCollisionDialog
      key={`${collision.existingFolder}:${collision.suggestedNewName}`}
      collision={collision}
      isSubmitting={isSubmitting}
      onSelectStrategy={onSelectStrategy}
      onClose={onClose}
    />
  );
}
