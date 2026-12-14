import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  KovaBackupExport,
  KovaTrackExport,
  Mp3TagData,
  ShareTrackSummary,
} from '@/types/kova';
import { readMp3Tags } from '@/lib/audio/id3';
import { probeAudioDurationSec } from '@/lib/audio/probe';
import { resolveSafeDownloadPath, sanitizeWindowsName } from '@/lib/paths';

const METADATA_CONCURRENCY = 4;

export interface PlaylistMp3File {
  fileName: string;
  absolutePath: string;
  sizeBytes: number;
}

interface InspectedTrackEntry {
  fileName: string;
  sizeBytes: number;
  trackNumber?: number;
  title: string;
  artist: string;
  album: string;
  duration: number;
}

function isMp3FileName(fileName: string): boolean {
  return fileName.toLowerCase().endsWith('.mp3');
}

/**
 * Valida que el identificador de carpeta de playlist sea un segmento seguro
 * dentro de `./downloads` sin separadores ni secuencias de escape.
 */
export function resolveSafePlaylistFolder(playlistFolder: string): {
  cleanFolderName: string;
  folderPath: string;
} {
  const trimmed = playlistFolder.trim();
  if (
    !trimmed ||
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.includes('/') ||
    trimmed.includes('\\')
  ) {
    throw new Error('Nombre de carpeta de playlist no válido.');
  }

  const folderPath = resolveSafeDownloadPath(trimmed);
  return { cleanFolderName: trimmed, folderPath };
}

/**
 * Lista todos los archivos `.mp3` dentro de una carpeta de `./downloads`
 * ordenados alfabéticamente con soporte numérico natural.
 */
export async function listPlaylistMp3Files(
  playlistFolder: string
): Promise<{
  folderPath: string;
  cleanFolderName: string;
  files: PlaylistMp3File[];
  totalSizeBytes: number;
}> {
  const { cleanFolderName, folderPath } = resolveSafePlaylistFolder(playlistFolder);

  const folderStat = await fs.stat(folderPath).catch(() => null);
  if (!folderStat || !folderStat.isDirectory()) {
    throw new Error('No se encontró la carpeta de la playlist en ./downloads.');
  }

  const entries = await fs.readdir(folderPath, { withFileTypes: true });
  const mp3Entries = entries
    .filter((entry) => entry.isFile() && isMp3FileName(entry.name))
    .sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })
    );

  const files: PlaylistMp3File[] = [];
  let totalSizeBytes = 0;

  for (const entry of mp3Entries) {
    const absolutePath = resolveSafeDownloadPath(cleanFolderName, entry.name);
    const stat = await fs.stat(absolutePath);
    files.push({
      fileName: path.basename(absolutePath),
      absolutePath,
      sizeBytes: stat.size,
    });
    totalSizeBytes += stat.size;
  }

  return {
    folderPath,
    cleanFolderName,
    files,
    totalSizeBytes,
  };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];

  const results: R[] = new Array<R>(items.length);
  let cursor = 0;
  const workerCount = Math.min(limit, items.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        results[index] = await worker(items[index]);
      }
    })
  );

  return results;
}

async function safeReadTagsWithoutCover(filePath: string): Promise<Mp3TagData | null> {
  try {
    return await readMp3Tags(filePath, { includeCover: false });
  } catch {
    return null;
  }
}

function cleanFileBaseName(fileName: string): string {
  const base = path.basename(fileName, path.extname(fileName)).trim();
  return base || 'Pista sin título';
}

function compareTrackEntries(a: InspectedTrackEntry, b: InspectedTrackEntry): number {
  const aNum = a.trackNumber ?? Number.POSITIVE_INFINITY;
  const bNum = b.trackNumber ?? Number.POSITIVE_INFINITY;
  if (aNum !== bNum) {
    return aNum - bNum;
  }
  return a.fileName.localeCompare(b.fileName, 'es', {
    numeric: true,
    sensitivity: 'base',
  });
}

/**
 * Construye el objeto `KovaBackupExport` exacto compatible con el importador de Kova,
 * leyendo tags ID3v2.3 actuales y la duración exacta en segundos mediante `ffprobe`.
 */
export async function buildKovaBackupExport(options: {
  playlistFolder: string;
  playlistName?: string;
}): Promise<KovaBackupExport> {
  const { cleanFolderName, files } = await listPlaylistMp3Files(options.playlistFolder);
  const resolvedPlaylistName =
    options.playlistName?.trim() || cleanFolderName || 'Playlist de Kova';

  const inspected = await mapWithConcurrency(
    files,
    METADATA_CONCURRENCY,
    async (file): Promise<InspectedTrackEntry> => {
      const [tags, duration] = await Promise.all([
        safeReadTagsWithoutCover(file.absolutePath),
        probeAudioDurationSec(file.absolutePath),
      ]);

      const fallbackTitle = cleanFileBaseName(file.fileName);
      const title = tags?.title?.trim() || fallbackTitle;
      const artist =
        tags?.artist?.trim() ||
        tags?.albumArtist?.trim() ||
        'Artista desconocido';
      const album =
        tags?.album?.trim() || resolvedPlaylistName || 'Álbum desconocido';

      return {
        fileName: file.fileName,
        sizeBytes: file.sizeBytes,
        trackNumber: tags?.trackNumber,
        title,
        artist,
        album,
        duration,
      };
    }
  );

  inspected.sort(compareTrackEntries);

  const tracks: KovaTrackExport[] = inspected.map((entry) => ({
    id: crypto.randomUUID(),
    title: entry.title,
    artist: entry.artist,
    album: entry.album,
    duration: entry.duration,
  }));

  return {
    schemaVersion: 1,
    app: 'kova',
    exportedAt: new Date().toISOString(),
    favorites: [],
    playlists: [
      {
        id: crypto.randomUUID(),
        name: resolvedPlaylistName,
        createdAt: Date.now(),
        tracks,
      },
    ],
  };
}

/**
 * Lista un resumen ligero de pistas (tags básicos sin carátula ni ffprobe)
 * para mostrar en la vista móvil de descarga por QR.
 */
export async function listShareTrackSummaries(
  playlistFolder: string
): Promise<{
  tracks: ShareTrackSummary[];
  totalSizeBytes: number;
}> {
  const { files, totalSizeBytes } = await listPlaylistMp3Files(playlistFolder);

  const entries = await mapWithConcurrency(
    files,
    METADATA_CONCURRENCY,
    async (file) => {
      const tags = await safeReadTagsWithoutCover(file.absolutePath);
      return {
        fileName: file.fileName,
        title: tags?.title?.trim() || cleanFileBaseName(file.fileName),
        artist:
          tags?.artist?.trim() ||
          tags?.albumArtist?.trim() ||
          'Artista desconocido',
        sizeBytes: file.sizeBytes,
        trackNumber: tags?.trackNumber,
      };
    }
  );

  entries.sort((a, b) => {
    const aNum = a.trackNumber ?? Number.POSITIVE_INFINITY;
    const bNum = b.trackNumber ?? Number.POSITIVE_INFINITY;
    if (aNum !== bNum) return aNum - bNum;
    return a.fileName.localeCompare(b.fileName, 'es', {
      numeric: true,
      sensitivity: 'base',
    });
  });

  return {
    totalSizeBytes,
    tracks: entries.map(({ fileName, title, artist, sizeBytes }) => ({
      fileName,
      title,
      artist,
      sizeBytes,
    })),
  };
}

/**
 * Genera el nombre saneado de archivo para el JSON o ZIP de descarga.
 */
export function buildSanitizedPlaylistFileName(
  playlistName: string,
  extension: 'json' | 'zip'
): string {
  const safeBase = sanitizeWindowsName(playlistName, 'kova-playlist');
  return `${safeBase}.${extension}`;
}
