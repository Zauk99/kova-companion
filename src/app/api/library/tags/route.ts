import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import type { LibraryTagsUpdateRequest, LibraryTrackItem } from '@/types/kova';
import {
  type Mp3TagPatch,
  resolveUserCoverImage,
  updateMp3Tags,
} from '@/lib/audio/id3';
import { upsertLibraryIndexEntries } from '@/lib/library/scanner';
import {
  resolveSafeDownloadPath,
  toRelativeDownloadPath,
} from '@/lib/paths';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parsePatchPayload(
  rawTags: unknown,
  isBatchMode: boolean
): Mp3TagPatch {
  if (typeof rawTags !== 'object' || rawTags === null || Array.isArray(rawTags)) {
    throw new Error('Debes indicar los campos de metadatos a actualizar.');
  }

  const record = rawTags as Record<string, unknown>;
  const patch: Mp3TagPatch = {};

  if (!isBatchMode) {
    if (typeof record.title === 'string') {
      patch.title = record.title;
    }

    if (record.trackNumber === null) {
      patch.trackNumber = null;
    } else if (
      typeof record.trackNumber === 'number' &&
      Number.isFinite(record.trackNumber)
    ) {
      patch.trackNumber = Math.floor(record.trackNumber);
    }
  }

  if (typeof record.artist === 'string') {
    patch.artist = record.artist;
  }

  if (typeof record.albumArtist === 'string') {
    patch.albumArtist = record.albumArtist;
  }

  if (typeof record.album === 'string') {
    patch.album = record.album;
  }

  if (typeof record.year === 'string') {
    patch.year = record.year;
  }

  if (typeof record.genre === 'string') {
    patch.genre = record.genre;
  }

  if (typeof record.coverDataUrl === 'string' && record.coverDataUrl.trim().length > 0) {
    patch.coverDataUrl = record.coverDataUrl.trim();
  } else if (typeof record.coverUrl === 'string' && record.coverUrl.trim().length > 0) {
    patch.coverUrl = record.coverUrl.trim();
  }

  return patch;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'El cuerpo de la petición debe ser JSON válido.' },
      { status: 400 }
    );
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: 'Formato de petición no válido.' },
      { status: 400 }
    );
  }

  const payload = body as Partial<LibraryTagsUpdateRequest>;
  if (!Array.isArray(payload.relativePaths) || payload.relativePaths.length === 0) {
    return NextResponse.json(
      { error: 'Selecciona al menos un archivo MP3 para guardar cambios.' },
      { status: 400 }
    );
  }

  const uniquePaths = [
    ...new Set(
      payload.relativePaths
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    ),
  ];

  if (uniquePaths.length === 0) {
    return NextResponse.json(
      { error: 'No se recibieron rutas de archivos MP3 válidas.' },
      { status: 400 }
    );
  }

  const isBatchMode = uniquePaths.length > 1;

  try {
    const patch = parsePatchPayload(payload.tags, isBatchMode);
    const hasFieldChange = Object.keys(patch).length > 0;
    if (!hasFieldChange) {
      return NextResponse.json(
        { error: 'No hay cambios de metadatos o carátula para aplicar.' },
        { status: 400 }
      );
    }

    // Validamos todas las rutas antes de escribir en disco.
    const resolvedTargets: string[] = [];
    for (const relativePath of uniquePaths) {
      const safePath = resolveSafeDownloadPath(relativePath);
      if (!safePath.toLowerCase().endsWith('.mp3')) {
        return NextResponse.json(
          { error: 'Solo se permite editar archivos con extensión .mp3.' },
          { status: 400 }
        );
      }

      const stat = await fs.stat(safePath).catch(() => null);
      if (!stat || !stat.isFile()) {
        return NextResponse.json(
          { error: `No se encontró el archivo ${path.basename(safePath)} en disco.` },
          { status: 404 }
        );
      }

      resolvedTargets.push(safePath);
    }

    // Si hay portada nueva, se descarga/convierte una sola vez para todo el lote.
    const preResolvedCover =
      patch.coverDataUrl || patch.coverUrl
        ? await resolveUserCoverImage({
            coverDataUrl: patch.coverDataUrl,
            coverUrl: patch.coverUrl,
          })
        : undefined;

    const updatedTracks: LibraryTrackItem[] = [];
    for (const targetPath of resolvedTargets) {
      const updatedTags = await updateMp3Tags(targetPath, patch, preResolvedCover);
      const stat = await fs.stat(targetPath);
      const relative = toRelativeDownloadPath(targetPath);
      const playlistName = relative.split('/')[0] ?? '';

      updatedTracks.push({
        relativePath: relative,
        fileName: path.basename(targetPath),
        playlistName,
        playlistFolder: playlistName,
        sizeBytes: stat.size,
        mtimeMs: stat.mtimeMs,
        updatedAt: stat.mtime.toISOString(),
        tags: updatedTags,
      });
    }

    await upsertLibraryIndexEntries(resolvedTargets).catch(() => undefined);

    return NextResponse.json(
      {
        ok: true,
        updatedCount: updatedTracks.length,
        tracks: updatedTracks,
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
        : 'No se pudieron actualizar las etiquetas ID3v2.3.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
