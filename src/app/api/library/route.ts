import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import type { LibraryPlaylistSummary, LibraryTrackItem } from '@/types/kova';
import { readMp3Tags } from '@/lib/audio/id3';
import {
  DOWNLOADS_ROOT,
  resolveSafeDownloadPath,
  toRelativeDownloadPath,
} from '@/lib/paths';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isMp3FileName(fileName: string): boolean {
  return fileName.toLowerCase().endsWith('.mp3');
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

  const items: LibraryTrackItem[] = [];
  for (const file of mp3Files) {
    const filePath = resolveSafeDownloadPath(playlistName, file.name);
    const stat = await fs.stat(filePath);
    const tags = await readMp3Tags(filePath);

    items.push({
      relativePath: toRelativeDownloadPath(filePath),
      fileName: path.basename(filePath),
      playlistName,
      sizeBytes: stat.size,
      updatedAt: stat.mtime.toISOString(),
      tags,
    });
  }

  return items;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const playlists = await listPlaylistFolders();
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
