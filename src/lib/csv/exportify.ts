import Papa from 'papaparse';
import type { TrackMetadata } from '@/types/kova';

export interface ExportifyParseResult {
  tracks: TrackMetadata[];
  skippedRows: number;
  warnings: string[];
}

type CsvRow = Record<string, string | undefined>;

const COLUMN_ALIASES = {
  trackName: ['track name', 'track', 'title', 'nombre de la canción'],
  artistNames: ['artist name(s)', 'artist name', 'artists', 'artist'],
  albumName: ['album name', 'album'],
  releaseDate: ['release date', 'album release date', 'year'],
  durationMs: ['duration (ms)', 'track duration (ms)', 'duration_ms'],
  isrc: ['isrc'],
  genres: ['genres', 'artist genres', 'genre'],
} as const;

function normalizeHeader(header: string): string {
  return header.replace(/^\uFEFF/, '').trim().toLowerCase();
}

function pickField(row: CsvRow, aliases: readonly string[]): string {
  for (const alias of aliases) {
    const value = row[alias];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return '';
}

/**
 * Normaliza los artistas de Exportify (`A;B;C` -> `A, B, C`) y extrae el primer artista.
 */
export function normalizeExportifyArtists(rawArtists: string): {
  artist: string;
  albumArtist: string;
} {
  const parts = rawArtists
    .split(';')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  if (parts.length === 0) {
    return {
      artist: 'Artista desconocido',
      albumArtist: 'Artista desconocido',
    };
  }

  return {
    artist: parts.join(', '),
    albumArtist: parts[0],
  };
}

/**
 * Extrae el año (4 dígitos) desde el formato variable de Exportify (`YYYY-MM-DD` o `YYYY`).
 */
export function extractReleaseYear(rawDate: string): string | undefined {
  const trimmed = rawDate.trim();
  if (trimmed.length < 4) {
    return undefined;
  }

  const candidate = trimmed.slice(0, 4);
  return /^\d{4}$/.test(candidate) ? candidate : undefined;
}

/**
 * Convierte `Duration (ms)` a segundos con dos decimales.
 */
export function parseDurationSeconds(rawDurationMs: string): number | undefined {
  if (!rawDurationMs) {
    return undefined;
  }

  const numeric = Number(rawDurationMs.replace(',', '.'));
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return undefined;
  }

  return Math.round((numeric / 1000) * 100) / 100;
}

/**
 * Obtiene el primer género no vacío de la columna `Genres`.
 */
export function extractPrimaryGenre(rawGenres: string): string | undefined {
  if (!rawGenres) {
    return undefined;
  }

  const first = rawGenres
    .split(/[;,]/)
    .map((item) => item.trim())
    .find((item) => item.length > 0);

  return first || undefined;
}

/**
 * Deriva un nombre de playlist legible limpiando el nombre del archivo `.csv`.
 */
export function derivePlaylistNameFromFilename(fileName: string): string {
  const base = fileName
    .replace(/^.*[\\/]/, '')
    .replace(/\.csv$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return base.length > 0 ? base : 'Playlist de Exportify';
}

/**
 * Parsea el contenido textual de un archivo CSV de Exportify a una lista de TrackMetadata.
 */
export function parseExportifyCsv(csvContent: string): ExportifyParseResult {
  const parsed = Papa.parse<CsvRow>(csvContent, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: normalizeHeader,
  });

  const warnings: string[] = [];
  if (parsed.errors.length > 0) {
    const firstError = parsed.errors[0];
    warnings.push(
      `Se detectaron ${parsed.errors.length} avisos de formato CSV (fila ${
        typeof firstError.row === 'number' ? firstError.row + 1 : 'desconocida'
      }: ${firstError.message}).`
    );
  }

  const fields = parsed.meta.fields ?? [];
  const hasTrackColumn = COLUMN_ALIASES.trackName.some((alias) =>
    fields.includes(alias)
  );
  const hasArtistColumn = COLUMN_ALIASES.artistNames.some((alias) =>
    fields.includes(alias)
  );

  if (!hasTrackColumn || !hasArtistColumn) {
    throw new Error(
      'El archivo CSV no contiene las columnas obligatorias de Exportify ("Track Name" y "Artist Name(s)").'
    );
  }

  const tracks: TrackMetadata[] = [];
  let skippedRows = 0;

  for (const row of parsed.data) {
    const title = pickField(row, COLUMN_ALIASES.trackName);
    const rawArtists = pickField(row, COLUMN_ALIASES.artistNames);

    if (!title) {
      skippedRows += 1;
      continue;
    }

    const { artist, albumArtist } = normalizeExportifyArtists(rawArtists);
    const album = pickField(row, COLUMN_ALIASES.albumName) || 'Sencillo';
    const year = extractReleaseYear(pickField(row, COLUMN_ALIASES.releaseDate));
    const expectedDurationSec = parseDurationSeconds(
      pickField(row, COLUMN_ALIASES.durationMs)
    );
    const rawIsrc = pickField(row, COLUMN_ALIASES.isrc).replace(/\s+/g, '').toUpperCase();
    const isrc = rawIsrc.length > 0 ? rawIsrc : undefined;
    const genre = extractPrimaryGenre(pickField(row, COLUMN_ALIASES.genres));

    tracks.push({
      title,
      artist,
      albumArtist,
      album,
      year,
      trackNumber: tracks.length + 1,
      genre,
      isrc,
      expectedDurationSec,
    });
  }

  return {
    tracks,
    skippedRows,
    warnings,
  };
}
