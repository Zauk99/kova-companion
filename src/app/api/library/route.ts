import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import type { LibraryPlaylistSummary, LibraryTrackItem } from '@/types/kova';
import { readMp3Tags } from '@/lib/audio/id3';
import {
  type LibraryIndexEntry,
  normalizeLibrarySearchText,
  scanLibraryIndex,
} from '@/lib/library/scanner';
import {
  DOWNLOADS_ROOT,
  resolveSafeDownloadPath,
  toRelativeDownloadPath,
} from '@/lib/paths';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TAG_READ_CONCURRENCY = 6;

function isMp3FileName(fileName: string): boolean {
  return (
    !fileName.startsWith('.__kova_tmp_') &&
    fileName.toLowerCase().endsWith('.mp3')
  );
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Math.min(limit, items.length);

  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        results[index] = await worker(items[index]);
      }
    })
  );

  return results;
}

async function listPlaylistFolders(): Promise<LibraryPlaylistSummary[]> {
  let rootEntries;
  try {
    rootEntries = await fs.readdir(DOWNLOADS_ROOT, { withFileTypes: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return [];
    }
    throw error;
  }

  const dirs = rootEntries
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));

  const summaries = await Promise.all(
    dirs.map(async (dir) => {
      const folderPath = resolveSafeDownloadPath(dir.name);
      const files = await fs.readdir(folderPath, { withFileTypes: true }).catch(() => []);
      const trackCount = files.filter(
        (entry) => entry.isFile() && isMp3FileName(entry.name)
      ).length;

      return {
        name: dir.name,
        trackCount,
      };
    })
  );

  return summaries;
}

async function readPlaylistTracks(playlistName: string): Promise<LibraryTrackItem[]> {
  if (
    playlistName.includes('/') ||
    playlistName.includes('\\') ||
    playlistName === '.' ||
    playlistName === '..'
  ) {
    throw new Error('Nombre de playlist no válido.');
  }

  const folderPath = resolveSafeDownloadPath(playlistName);
  const folderStat = await fs.stat(folderPath).catch(() => null);
  if (!folderStat || !folderStat.isDirectory()) {
    throw new Error('No se encontró la carpeta de la playlist solicitada.');
  }

  const entries = await fs.readdir(folderPath, { withFileTypes: true });
  const mp3Files = entries
    .filter((entry) => entry.isFile() && isMp3FileName(entry.name))
    .sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })
    );

  return mapWithConcurrency(mp3Files, TAG_READ_CONCURRENCY, async (file) => {
    const filePath = resolveSafeDownloadPath(playlistName, file.name);
    const stat = await fs.stat(filePath);
    const tags = await readMp3Tags(filePath);

    return {
      relativePath: toRelativeDownloadPath(filePath),
      fileName: path.basename(filePath),
      playlistName,
      playlistFolder: playlistName,
      sizeBytes: stat.size,
      mtimeMs: stat.mtimeMs,
      updatedAt: stat.mtime.toISOString(),
      tags,
    };
  });
}

function matchesGlobalQuery(entry: LibraryIndexEntry, tokens: string[]): boolean {
  const haystack = normalizeLibrarySearchText(
    `${entry.title} ${entry.artist} ${entry.albumArtist} ${entry.album} ${entry.fileName}`
  );
  return tokens.every((token) => haystack.includes(token));
}

async function searchAllPlaylistTracks(rawQuery: string): Promise<LibraryTrackItem[]> {
  const normalized = normalizeLibrarySearchText(rawQuery);
  if (!normalized) {
    return [];
  }

  const tokens = normalized.split(' ').filter(Boolean);
  const index = await scanLibraryIndex();

  const matchingEntries = Object.values(index.entries)
    .filter((entry) => matchesGlobalQuery(entry, tokens))
    .sort((a, b) => {
      const titleA = normalizeLibrarySearchText(a.title);
      const titleB = normalizeLibrarySearchText(b.title);
      const aStarts = titleA.startsWith(normalized) ? 0 : 1;
      const bStarts = titleB.startsWith(normalized) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;

      const folderCmp = a.playlistFolder.localeCompare(b.playlistFolder, 'es', {
        sensitivity: 'base',
      });
      if (folderCmp !== 0) return folderCmp;

      return a.fileName.localeCompare(b.fileName, 'es', {
        numeric: true,
        sensitivity: 'base',
      });
    });

  const resolved = await mapWithConcurrency(
    matchingEntries,
    TAG_READ_CONCURRENCY,
    async (entry): Promise<LibraryTrackItem | null> => {
      try {
        const safePath = resolveSafeDownloadPath(entry.relativePath);
        if (!safePath.toLowerCase().endsWith('.mp3')) {
          return null;
        }
        const stat = await fs.stat(safePath);
        if (!stat.isFile()) {
          return null;
        }
        const tags = await readMp3Tags(safePath);
        const relativePath = toRelativeDownloadPath(safePath);
        const playlistFolder = entry.playlistFolder || relativePath.split('/')[0] || '';

        return {
          relativePath,
          fileName: path.basename(safePath),
          playlistName: playlistFolder,
          playlistFolder,
          sizeBytes: stat.size,
          mtimeMs: stat.mtimeMs,
          updatedAt: stat.mtime.toISOString(),
          tags,
        };
      } catch {
        return null;
      }
    }
  );

  return resolved.filter((item): item is LibraryTrackItem => item !== null);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const playlists = await listPlaylistFolders();
    const rawQuery = request.nextUrl.searchParams.get('q')?.trim() ?? '';

    if (rawQuery.length > 0) {
      const tracks = await searchAllPlaylistTracks(rawQuery);
      return NextResponse.json(
        {
          playlists,
          selectedPlaylist: null,
          query: rawQuery,
          tracks,
        },
        {
          status: 200,
          headers: { 'Cache-Control': 'no-store' },
        }
      );
    }

    const requestedPlaylist = request.nextUrl.searchParams.get('playlist')?.trim();

    if (!requestedPlaylist) {
      return NextResponse.json(
        {
          playlists,
          selectedPlaylist: null,
          tracks: [],
        },
        {
          status: 200,
          headers: { 'Cache-Control': 'no-store' },
        }
      );
    }

    const tracks = await readPlaylistTracks(requestedPlaylist);

    return NextResponse.json(
      {
        playlists,
        selectedPlaylist: requestedPlaylist,
        tracks,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'No se pudo leer la biblioteca local de descargas.';
    const status = message.includes('no permitida') || message.includes('no válido')
      ? 400
      : message.includes('No se encontró')
        ? 404
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
