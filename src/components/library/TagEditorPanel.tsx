'use client';

import { type FormEvent, useState } from 'react';
import { Film, Loader2, Save, Tag, X } from 'lucide-react';
import type { LibraryTagsUpdateRequest, LibraryTrackItem } from '@/types/kova';
import { CoverEditorSection } from '@/components/library/CoverEditorSection';
import {
  type BatchFieldKey,
  TagFieldsForm,
  type TagFormValues,
} from '@/components/library/TagFieldsForm';

interface TagEditorPanelProps {
  selectedTracks: LibraryTrackItem[];
  onSaved: (updatedTracks: LibraryTrackItem[]) => void;
  onOpenChangeVideo?: (track: LibraryTrackItem) => void;
  onCloseMobile?: () => void;
}

function sharedValue(
  tracks: LibraryTrackItem[],
  getter: (track: LibraryTrackItem) => string
): string {
  if (tracks.length === 0) return '';
  const first = getter(tracks[0]);
  return tracks.every((item) => getter(item) === first) ? first : '';
}

function createInitialBatchFlags(): Record<BatchFieldKey, boolean> {
  return { artist: false, albumArtist: false, album: false, year: false, genre: false };
}

function createInitialValues(tracks: LibraryTrackItem[]): TagFormValues {
  const single = tracks.length === 1 ? tracks[0] : null;
  return {
    title: single?.tags.title ?? '',
    artist: single ? single.tags.artist : sharedValue(tracks, (t) => t.tags.artist),
    albumArtist: single
      ? single.tags.albumArtist
      : sharedValue(tracks, (t) => t.tags.albumArtist),
    album: single ? single.tags.album : sharedValue(tracks, (t) => t.tags.album),
    year: single ? single.tags.year : sharedValue(tracks, (t) => t.tags.year),
    trackNumber:
      single?.tags.trackNumber !== undefined ? String(single.tags.trackNumber) : '',
    genre: single ? single.tags.genre : sharedValue(tracks, (t) => t.tags.genre),
  };
}

export function TagEditorPanel({
  selectedTracks,
  onSaved,
  onOpenChangeVideo,
  onCloseMobile,
}: TagEditorPanelProps) {
  const isBatchMode = selectedTracks.length > 1;
  const singleTrack = selectedTracks.length === 1 ? selectedTracks[0] : null;

  const [values, setValues] = useState<TagFormValues>(() =>
    createInitialValues(selectedTracks)
  );
  const [batchFields, setBatchFields] = useState<Record<BatchFieldKey, boolean>>(
    createInitialBatchFlags
  );
  const [coverDataUrl, setCoverDataUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (selectedTracks.length === 0) {
    return (
      <aside className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
          <Tag className="h-5 w-5" aria-hidden="true" />
        </span>
        <h3 className="mt-3 font-display text-2xl font-normal text-[var(--text-primary)]">
          Editor ID3v2.3
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          Selecciona una canción para editar sus metadatos o marca varias casillas para modificar álbum, artista, año, género o portada en lote.
        </p>
      </aside>
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setErrorMessage(null);

    const tagsPayload: LibraryTagsUpdateRequest['tags'] = {};
    if (!isBatchMode) {
      tagsPayload.title = values.title;
      tagsPayload.artist = values.artist;
      tagsPayload.albumArtist = values.albumArtist;
      tagsPayload.album = values.album;
      tagsPayload.year = values.year;
      tagsPayload.genre = values.genre;
      const parsedTrack = Number.parseInt(values.trackNumber.trim(), 10);
      tagsPayload.trackNumber =
        values.trackNumber.trim().length === 0
          ? null
          : Number.isFinite(parsedTrack) && parsedTrack > 0
            ? parsedTrack
            : null;
    } else {
      if (batchFields.artist) tagsPayload.artist = values.artist;
      if (batchFields.albumArtist) tagsPayload.albumArtist = values.albumArtist;
      if (batchFields.album) tagsPayload.album = values.album;
      if (batchFields.year) tagsPayload.year = values.year;
      if (batchFields.genre) tagsPayload.genre = values.genre;
    }

    if (coverDataUrl) tagsPayload.coverDataUrl = coverDataUrl;
    else if (coverUrl.trim().length > 0) tagsPayload.coverUrl = coverUrl.trim();

    if (Object.keys(tagsPayload).length === 0) {
      setErrorMessage(
        'En modo lote, modifica o marca al menos un campo o selecciona una nueva portada.'
      );
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch('/api/library/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          relativePaths: selectedTracks.map((item) => item.relativePath),
          tags: tagsPayload,
        }),
      });
      const payload = (await response.json()) as {
        tracks?: LibraryTrackItem[];
        error?: string;
      };
      if (!response.ok) {
        setErrorMessage(payload.error ?? 'No se pudieron guardar los cambios en disco.');
        return;
      }

      setCoverDataUrl('');
      setCoverUrl('');
      setBatchFields(createInitialBatchFlags());
      if (Array.isArray(payload.tracks)) onSaved(payload.tracks);
    } catch {
      setErrorMessage('Error de conexión al guardar las etiquetas ID3v2.3.');
    } finally {
      setIsSaving(false);
    }
  };

  const defaultDeezerQuery = singleTrack
    ? `${singleTrack.tags.albumArtist || singleTrack.tags.artist} ${singleTrack.tags.album || singleTrack.tags.title}`.trim()
    : `${values.albumArtist || values.artist} ${values.album}`.trim();

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">
            {isBatchMode
              ? `Edición en lote · ${selectedTracks.length} archivos`
              : 'Edición individual · ID3v2.3'}
          </p>
          <h3 className="mt-0.5 truncate font-display text-2xl font-normal text-[var(--text-primary)]">
            {singleTrack ? singleTrack.tags.title : `${selectedTracks.length} pistas seleccionadas`}
          </h3>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Cerrar editor ID3"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <CoverEditorSection
        currentPreviewSrc={selectedTracks[0]?.tags.coverDataUrl}
        pendingCoverDataUrl={coverDataUrl}
        pendingCoverUrl={coverUrl}
        defaultDeezerQuery={defaultDeezerQuery}
        onChangeCoverDataUrl={(dataUrl) => {
          setCoverDataUrl(dataUrl);
          setCoverUrl('');
        }}
        onChangeCoverUrl={(url) => {
          setCoverUrl(url);
          setCoverDataUrl('');
        }}
        onClearPendingCover={() => {
          setCoverDataUrl('');
          setCoverUrl('');
        }}
      />

      <TagFieldsForm
        values={values}
        isBatchMode={isBatchMode}
        batchFields={batchFields}
        onChangeTitle={(title) => setValues((prev) => ({ ...prev, title }))}
        onChangeTrackNumber={(trackNumber) => setValues((prev) => ({ ...prev, trackNumber }))}
        onChangeBatchField={(key, val) => {
          setValues((prev) => ({ ...prev, [key]: val }));
          if (isBatchMode) setBatchFields((prev) => ({ ...prev, [key]: true }));
        }}
        onToggleBatchField={(key, enabled) =>
          setBatchFields((prev) => ({ ...prev, [key]: enabled }))
        }
      />

      {errorMessage && (
        <p role="alert" className="rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-base)] px-3 py-2.5 text-xs text-[var(--accent)]">
          {errorMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={isSaving}
        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-foreground)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSaving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
        <span>
          {isSaving
            ? 'Escribiendo etiquetas en disco…'
            : isBatchMode
              ? `Guardar en ${selectedTracks.length} archivos`
              : 'Guardar etiquetas ID3'}
        </span>
      </button>

      {singleTrack && onOpenChangeVideo && (
        <button
          type="button"
          disabled={isSaving}
          onClick={() => onOpenChangeVideo(singleTrack)}
          className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50 hover:bg-[var(--bg-surface-hover)] disabled:opacity-50"
        >
          <Film className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <span>Cambiar vídeo de YouTube (conservar tags)</span>
        </button>
      )}
    </form>
  );
}
