'use client';

import { TagFieldInput } from '@/components/library/TagFieldInput';

export type BatchFieldKey = 'artist' | 'albumArtist' | 'album' | 'year' | 'genre';

export interface TagFormValues {
  title: string;
  artist: string;
  albumArtist: string;
  album: string;
  year: string;
  trackNumber: string;
  genre: string;
}

interface TagFieldsFormProps {
  values: TagFormValues;
  isBatchMode: boolean;
  batchFields: Record<BatchFieldKey, boolean>;
  onChangeTitle: (value: string) => void;
  onChangeTrackNumber: (value: string) => void;
  onChangeBatchField: (key: BatchFieldKey, value: string) => void;
  onToggleBatchField: (key: BatchFieldKey, enabled: boolean) => void;
}

export function TagFieldsForm({
  values,
  isBatchMode,
  batchFields,
  onChangeTitle,
  onChangeTrackNumber,
  onChangeBatchField,
  onToggleBatchField,
}: TagFieldsFormProps) {
  return (
    <div className="space-y-3">
      <TagFieldInput
        id="id3-title"
        label="Título"
        value={isBatchMode ? '' : values.title}
        placeholder={isBatchMode ? 'Se conserva el título individual' : 'Título de la canción'}
        disabled={isBatchMode}
        isBatchMode={isBatchMode}
        onChange={onChangeTitle}
      />
      <TagFieldInput
        id="id3-artist"
        label="Artista(s)"
        value={values.artist}
        placeholder={isBatchMode ? 'Varios valores (escribe para unificar)' : 'Ej: Kanye West, Dwele'}
        isBatchMode={isBatchMode}
        batchEnabled={batchFields.artist}
        onToggleBatch={(enabled) => onToggleBatchField('artist', enabled)}
        onChange={(val) => onChangeBatchField('artist', val)}
      />
      <TagFieldInput
        id="id3-album-artist"
        label="Artista del álbum (TPE2)"
        value={values.albumArtist}
        placeholder={isBatchMode ? 'Varios valores' : 'Artista principal del álbum'}
        isBatchMode={isBatchMode}
        batchEnabled={batchFields.albumArtist}
        onToggleBatch={(enabled) => onToggleBatchField('albumArtist', enabled)}
        onChange={(val) => onChangeBatchField('albumArtist', val)}
      />
      <TagFieldInput
        id="id3-album"
        label="Álbum"
        value={values.album}
        placeholder={isBatchMode ? 'Varios valores' : 'Nombre del álbum'}
        isBatchMode={isBatchMode}
        batchEnabled={batchFields.album}
        onToggleBatch={(enabled) => onToggleBatchField('album', enabled)}
        onChange={(val) => onChangeBatchField('album', val)}
      />
      <div className="grid grid-cols-2 gap-3">
        <TagFieldInput
          id="id3-year"
          label="Año"
          value={values.year}
          inputMode="numeric"
          maxLength={4}
          placeholder="YYYY"
          isBatchMode={isBatchMode}
          batchEnabled={batchFields.year}
          onToggleBatch={(enabled) => onToggleBatchField('year', enabled)}
          onChange={(val) => onChangeBatchField('year', val.replace(/\D/g, '').slice(0, 4))}
        />
        <TagFieldInput
          id="id3-track-number"
          label="N.º de pista"
          value={isBatchMode ? '' : values.trackNumber}
          inputMode="numeric"
          maxLength={4}
          placeholder={isBatchMode ? 'Individual' : 'Ej: 1'}
          disabled={isBatchMode}
          isBatchMode={isBatchMode}
          onChange={(val) => onChangeTrackNumber(val.replace(/\D/g, '').slice(0, 4))}
        />
      </div>
      <TagFieldInput
        id="id3-genre"
        label="Género"
        value={values.genre}
        placeholder={isBatchMode ? 'Varios valores' : 'Ej: Hip-Hop, Indie, Electrónica'}
        isBatchMode={isBatchMode}
        batchEnabled={batchFields.genre}
        onToggleBatch={(enabled) => onToggleBatchField('genre', enabled)}
        onChange={(val) => onChangeBatchField('genre', val)}
      />
    </div>
  );
}
