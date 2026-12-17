import fs from 'node:fs/promises';
import path from 'node:path';
import type { DuplicateMatch, TrackMetadata } from '@/types/kova';
import { readMp3Tags } from '@/lib/audio/id3';
import {
  DATA_ROOT,
  DOWNLOADS_ROOT,
  LIBRARY_INDEX_FILE_PATH,
  resolveSafeDownloadPath,
  toRelativeDownloadPath,
} from '@/lib/paths';

const SCAN_CONCURRENCY = 6;

export interface LibraryIndexEntry {
  relativePath: string;
  playlistFolder: string;
  fileName: string;
  isrc?: string;
  title: string;
  artist: string;
  albumArtist: string;
  album: string;
  normalizedKey: string;
  mtimeMs: number;
  firstSeenAt: string;
}

interface PersistedLibraryIndex {
  version: 1;
  updatedAt: string;
  entries: Record<string, LibraryIndexEntry>;
}

export interface LibraryIndex {
  entries: Record<string, LibraryIndexEntry>;
  byIsrc: Map<string, LibraryIndexEntry[]>;
  byNormalizedKey: Map<string, LibraryIndexEntry[]>;
  byPlaylistFolder: Map<string, LibraryIndexEntry[]>;
}

declare global {
  var __kovaLibraryIndexQueue: Promise<void> | undefined;
}

function enqueueIndexOperation<T>(operation: () => Promise<T>): Promise<T> {
  const previous = globalThis.__kovaLibraryIndexQueue ?? Promise.resolve();
  const next = previous.then(operation, operation);
  globalThis.__kovaLibraryIndexQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function normalizeLibrarySearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTextSegment(value: string): string {
  return normalizeLibrarySearchText(value)
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normaliza título y artista para emparejar canciones ignorando mayúsculas,
 * acentos/diacríticos, signos de puntuación sobrantes y espacios múltiples.
 */
export function normalizeTrackMatchKey(title: string, artist: string): string {
  const cleanTitle = normalizeTextSegment(title);
  const cleanArtist = normalizeTextSegment(artist);
  if (!cleanTitle || !cleanArtist) {
    return '';
  }
  return `${cleanTitle}::${cleanArtist}`;
}

function normalizeIsrc(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toUpperCase();
  return cleaned.length > 0 ? cleaned : undefined;
}

function isValidCachedEntry(value: unknown): value is LibraryIndexEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.relativePath === 'string' &&
    typeof record.playlistFolder === 'string' &&
    typeof record.fileName === 'string' &&
    typeof record.title === 'string' &&
    typeof record.artist === 'string' &&
    typeof record.albumArtist === 'string' &&
    typeof record.album === 'string' &&
    typeof record.normalizedKey === 'string' &&
    typeof record.mtimeMs === 'number' &&
    Number.isFinite(record.mtimeMs) &&
    typeof record.firstSeenAt === 'string' &&
    (record.isrc === undefined || typeof record.isrc === 'string')
  );
}

async function readPersistedEntries(): Promise<Record<string, LibraryIndexEntry>> {
  try {
    const raw = await fs.readFile(LIBRARY_INDEX_FILE_PATH, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const entriesRaw = (parsed as { entries?: unknown }).entries;
    if (typeof entriesRaw !== 'object' || entriesRaw === null || Array.isArray(entriesRaw)) {
      return {};
    }

    const valid: Record<string, LibraryIndexEntry> = {};
    for (const [key, entry] of Object.entries(entriesRaw as Record<string, unknown>)) {
      if (isValidCachedEntry(entry) && entry.relativePath === key) {
        valid[key] = entry;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

async function writePersistedEntries(
  entries: Record<string, LibraryIndexEntry>
): Promise<void> {
  await fs.mkdir(DATA_ROOT, { recursive: true });
  const payload: PersistedLibraryIndex = {
    version: 1,
    updatedAt: new Date().toISOString(),
    entries,
  };
  const tempPath = path.join(
    DATA_ROOT,
    `library-index.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
  );
  await fs.writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  await fs.rename(tempPath, LIBRARY_INDEX_FILE_PATH);
}

function appendToMap(
  map: Map<string, LibraryIndexEntry[]>,
  key: string,
  entry: LibraryIndexEntry
): void {
  const existing = map.get(key);
  if (existing) {
    existing.push(entry);
  } else {
    map.set(key, [entry]);
  }
}

export function buildLibraryIndex(
  entries: Record<string, LibraryIndexEntry>
): LibraryIndex {
  const byIsrc = new Map<string, LibraryIndexEntry[]>();
  const byNormalizedKey = new Map<string, LibraryIndexEntry[]>();
  const byPlaylistFolder = new Map<string, LibraryIndexEntry[]>();

  for (const entry of Object.values(entries)) {
    const normIsrc = normalizeIsrc(entry.isrc);
    if (normIsrc) {
      appendToMap(byIsrc, normIsrc, entry);
    }
    if (entry.normalizedKey) {
      appendToMap(byNormalizedKey, entry.normalizedKey, entry);
    }
    appendToMap(byPlaylistFolder, entry.playlistFolder.toLowerCase(), entry);
  }

  return {
    entries,
    byIsrc,
    byNormalizedKey,
    byPlaylistFolder,
  };
}

interface DiscoveredMp3File {
  absolutePath: string;
  relativePath: string;
  playlistFolder: string;
  fileName: string;
  mtimeMs: number;
}

async function collectDownloadMp3Files(
  currentDir: string,
  relativeSegments: string[],
  out: DiscoveredMp3File[]
): Promise<void> {
  let dirEntries;
  try {
    dirEntries = await fs.readdir(currentDir, { withFileTypes: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return;
    }
    throw error;
  }

  for (const entry of dirEntries) {
    const nextSegments = [...relativeSegments, entry.name];
    const safeChildPath = resolveSafeDownloadPath(...nextSegments);

    if (entry.isDirectory()) {
      await collectDownloadMp3Files(safeChildPath, nextSegments, out);
      continue;
    }

    if (
      !entry.isFile() ||
      entry.name.startsWith('.__kova_tmp_') ||
      !entry.name.toLowerCase().endsWith('.mp3')
    ) {
      continue;
    }

    const stat = await fs.stat(safeChildPath).catch(() => null);
    if (!stat || !stat.isFile()) {
      continue;
    }

    const relativePath = toRelativeDownloadPath(safeChildPath);
    const playlistFolder = relativeSegments[0] ?? '';

    out.push({
      absolutePath: safeChildPath,
      relativePath,
      playlistFolder,
      fileName: path.basename(safeChildPath),
      mtimeMs: stat.mtimeMs,
    });
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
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

async function buildEntryFromDisk(
  file: DiscoveredMp3File,
  previousFirstSeenAt?: string
): Promise<LibraryIndexEntry> {
  let title = path.basename(file.fileName, path.extname(file.fileName));
  let artist = '';
  let albumArtist = '';
  let album = '';
  let isrc: string | undefined;

  try {
    const tags = await readMp3Tags(file.absolutePath, { includeCover: false });
    if (tags.title.trim().length > 0) {
      title = tags.title.trim();
    }
    artist = tags.artist.trim() || tags.albumArtist.trim();
    albumArtist = tags.albumArtist.trim();
    album = tags.album.trim();
    isrc = normalizeIsrc(tags.isrc);
  } catch {
    // Si un MP3 tiene tags corruptos o ausentes, se indexa con el nombre de archivo.
  }

  return {
    relativePath: file.relativePath,
    playlistFolder: file.playlistFolder,
    fileName: file.fileName,
    isrc,
    title,
    artist,
    albumArtist,
    album,
    normalizedKey: normalizeTrackMatchKey(title, artist),
    mtimeMs: file.mtimeMs,
    firstSeenAt: previousFirstSeenAt ?? new Date().toISOString(),
  };
}

/**
 * Escanea todos los `.mp3` dentro de `./downloads` usando caché incremental
 * en `./data/library-index.json` indexada por `relativePath` + `mtimeMs`.
 * Purga automáticamente entradas que ya no existen en disco.
 */
export async function scanLibraryIndex(): Promise<LibraryIndex> {
  return enqueueIndexOperation(async () => {
    const cachedEntries = await readPersistedEntries();
    const discovered: DiscoveredMp3File[] = [];
    await collectDownloadMp3Files(DOWNLOADS_ROOT, [], discovered);

    const nextEntries: Record<string, LibraryIndexEntry> = {};
    const filesToInspect: DiscoveredMp3File[] = [];
    let dirty = false;

    for (const file of discovered) {
      const cached = cachedEntries[file.relativePath];
      if (cached && Math.abs(cached.mtimeMs - file.mtimeMs) < 1) {
        nextEntries[file.relativePath] = cached;
      } else {
        filesToInspect.push(file);
        dirty = true;
      }
    }

    if (filesToInspect.length > 0) {
      const refreshed = await mapWithConcurrency(
        filesToInspect,
        SCAN_CONCURRENCY,
        async (file) =>
          buildEntryFromDisk(file, cachedEntries[file.relativePath]?.firstSeenAt)
      );
      for (const entry of refreshed) {
        nextEntries[entry.relativePath] = entry;
      }
    }

    const cachedKeys = Object.keys(cachedEntries);
    if (cachedKeys.length !== Object.keys(nextEntries).length) {
      dirty = true;
    }

    if (dirty) {
      await writePersistedEntries(nextEntries);
    }

    return buildLibraryIndex(nextEntries);
  });
}

function pickBestCandidate(
  candidates: LibraryIndexEntry[],
  targetPlaylistFolder: string,
  matchedBy: 'isrc' | 'metadata'
): DuplicateMatch | null {
  if (candidates.length === 0) {
    return null;
  }

  const normalizedTarget = targetPlaylistFolder.trim().toLowerCase();
  const samePlaylist = candidates.find(
    (entry) => entry.playlistFolder.toLowerCase() === normalizedTarget
  );

  if (samePlaylist) {
    return {
      kind: 'same_playlist',
      existingRelativePath: samePlaylist.relativePath,
      existingPlaylist: samePlaylist.playlistFolder,
      matchedBy,
    };
  }

  const other = candidates[0];
  return {
    kind: 'other_playlist',
    existingRelativePath: other.relativePath,
    existingPlaylist: other.playlistFolder,
    matchedBy,
  };
}

/**
 * Busca si una pista ya existe en la biblioteca local con prioridad estricta:
 * 1) Coincidencia exacta por ISRC (insensible a mayúsculas).
 * 2) Fallback por `normalizedKey` (`title + artist` y `title + albumArtist`).
 */
export function findDuplicateTrack(
  metadata: TrackMetadata,
  targetPlaylistFolder: string,
  index: LibraryIndex
): DuplicateMatch | null {
  const normIsrc = normalizeIsrc(metadata.isrc);
  if (normIsrc) {
    const isrcMatches = index.byIsrc.get(normIsrc);
    if (isrcMatches && isrcMatches.length > 0) {
      return pickBestCandidate(isrcMatches, targetPlaylistFolder, 'isrc');
    }
  }

  const candidateKeys = new Set<string>();
  const primaryKey = normalizeTrackMatchKey(metadata.title, metadata.artist);
  if (primaryKey) {
    candidateKeys.add(primaryKey);
  }
  const albumArtistKey = normalizeTrackMatchKey(metadata.title, metadata.albumArtist);
  if (albumArtistKey) {
    candidateKeys.add(albumArtistKey);
  }

  const metadataMatches: LibraryIndexEntry[] = [];
  const seenPaths = new Set<string>();
  for (const key of candidateKeys) {
    const matches = index.byNormalizedKey.get(key);
    if (!matches) continue;
    for (const entry of matches) {
      if (seenPaths.has(entry.relativePath)) continue;
      seenPaths.add(entry.relativePath);
      metadataMatches.push(entry);
    }
  }

  if (metadataMatches.length > 0) {
    return pickBestCandidate(metadataMatches, targetPlaylistFolder, 'metadata');
  }

  return null;
}

/**
 * Refresca una o varias entradas de `./data/library-index.json` tras descargar,
 * copiar o editar etiquetas ID3v2.3 en `/library`.
 */
export async function upsertLibraryIndexEntries(
  absoluteMp3Paths: string[]
): Promise<LibraryIndexEntry[]> {
  if (absoluteMp3Paths.length === 0) {
    return [];
  }

  return enqueueIndexOperation(async () => {
    const entries = await readPersistedEntries();
    const updated: LibraryIndexEntry[] = [];
    let dirty = false;

    for (const rawPath of absoluteMp3Paths) {
      const safePath = resolveSafeDownloadPath(rawPath);
      if (!safePath.toLowerCase().endsWith('.mp3')) {
        continue;
      }

      const stat = await fs.stat(safePath).catch(() => null);
      const relativePath = toRelativeDownloadPath(safePath);

      if (!stat || !stat.isFile()) {
        if (relativePath in entries) {
          delete entries[relativePath];
          dirty = true;
        }
        continue;
      }

      const playlistFolder = relativePath.split('/')[0] ?? '';
      const built = await buildEntryFromDisk(
        {
          absolutePath: safePath,
          relativePath,
          playlistFolder,
          fileName: path.basename(safePath),
          mtimeMs: stat.mtimeMs,
        },
        entries[relativePath]?.firstSeenAt
      );

      entries[relativePath] = built;
      updated.push(built);
      dirty = true;
    }

    if (dirty) {
      await writePersistedEntries(entries);
    }

    return updated;
  });
}

export async function upsertLibraryIndexEntry(
  absoluteMp3Path: string
): Promise<LibraryIndexEntry | null> {
  const results = await upsertLibraryIndexEntries([absoluteMp3Path]);
  return results[0] ?? null;
}

/**
 * Elimina del índice rutas concretas (por ejemplo tras borrar archivos en disco).
 */
export async function removeLibraryIndexEntries(
  relativePaths: string[]
): Promise<void> {
  if (relativePaths.length === 0) return;

  await enqueueIndexOperation(async () => {
    const entries = await readPersistedEntries();
    let dirty = false;

    for (const rawRelative of relativePaths) {
      const safePath = resolveSafeDownloadPath(rawRelative);
      const normalizedRelative = toRelativeDownloadPath(safePath);
      if (normalizedRelative in entries) {
        delete entries[normalizedRelative];
        dirty = true;
      }
    }

    if (dirty) {
      await writePersistedEntries(entries);
    }
  });
}

/**
 * Purga del índice todas las entradas pertenecientes a una carpeta de playlist
 * (utilizado al sobrescribir una playlist desde cero).
 */
export async function removePlaylistFromLibraryIndex(
  playlistFolder: string
): Promise<void> {
  const target = playlistFolder.trim().toLowerCase();
  if (!target) return;

  await enqueueIndexOperation(async () => {
    const entries = await readPersistedEntries();
    let dirty = false;

    for (const [relativePath, entry] of Object.entries(entries)) {
      if (entry.playlistFolder.toLowerCase() === target) {
        delete entries[relativePath];
        dirty = true;
      }
    }

    if (dirty) {
      await writePersistedEntries(entries);
    }
  });
}
