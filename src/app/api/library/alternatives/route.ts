import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import type { LibraryAlternativesResponse } from '@/types/kova';
import { readMp3Tags } from '@/lib/audio/id3';
import { probeAudioDurationSec } from '@/lib/audio/probe';
import { searchYoutubeCandidatesByQuery } from '@/lib/audio/ytdlp';
import { resolveSafeDownloadPath, toRelativeDownloadPath } from '@/lib/paths';
import { readSettings } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const rawPath = request.nextUrl.searchParams.get('path')?.trim() ?? '';
  const customQuery = request.nextUrl.searchParams.get('q')?.trim() ?? '';

  if (!rawPath) {
    return NextResponse.json(
      { error: 'Debes indicar el parámetro path del archivo MP3.' },
      { status: 400 }
    );
  }

  let safePath: string;
  try {
    safePath = resolveSafeDownloadPath(rawPath);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Ruta fuera del directorio ./downloads.',
      },
      { status: 400 }
    );
  }

  if (!safePath.toLowerCase().endsWith('.mp3')) {
    return NextResponse.json(
      { error: 'Solo se permiten archivos con extensión .mp3.' },
      { status: 400 }
    );
  }

  const stat = await fs.stat(safePath).catch(() => null);
  if (!stat || !stat.isFile()) {
    return NextResponse.json(
      { error: 'No se encontró el archivo MP3 solicitado en disco.' },
      { status: 404 }
    );
  }

  try {
    const [tags, currentDurationSec, settings] = await Promise.all([
      readMp3Tags(safePath, { includeCover: false }),
      probeAudioDurationSec(safePath),
      readSettings(),
    ]);

    const primaryArtist = tags.albumArtist.trim() || tags.artist.trim();
    const fallbackName = path.basename(safePath, path.extname(safePath));
    const defaultQuery = `${primaryArtist} ${tags.title.trim() || fallbackName}`
      .replace(/\s+/g, ' ')
      .trim();

    const effectiveSearch = customQuery.length > 0
      ? customQuery
      : `${defaultQuery} audio`.trim();

    const candidates = await searchYoutubeCandidatesByQuery(
      effectiveSearch,
      settings,
      5
    );

    const payload: LibraryAlternativesResponse = {
      relativePath: toRelativeDownloadPath(safePath),
      query: customQuery || defaultQuery,
      defaultQuery,
      currentDurationSec,
      candidates,
    };

    return NextResponse.json(payload, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'No se pudieron buscar candidatos en YouTube para esta pista.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
