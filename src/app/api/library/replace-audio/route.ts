import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import type { LibraryReplaceAudioResponse } from '@/types/kova';
import { readRawMp3Tags, writeRawMp3Tags } from '@/lib/audio/id3';
import { probeAudioDurationSec } from '@/lib/audio/probe';
import {
  downloadYoutubeUrlToTempMp3,
  isValidYoutubeUrl,
} from '@/lib/audio/ytdlp';
import { upsertLibraryIndexEntry } from '@/lib/library/scanner';
import { resolveSafeDownloadPath, toRelativeDownloadPath } from '@/lib/paths';
import { readSettings } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const REPLACE_RETRY_ATTEMPTS = 3;
const REPLACE_RETRY_DELAY_MS = 200;

interface ReplaceAudioRequestBody {
  relativePath?: unknown;
  youtubeUrl?: unknown;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isWindowsLockError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  return code === 'EBUSY' || code === 'EPERM' || code === 'EACCES';
}

/**
 * Reemplaza el MP3 destino con el temporal reintentando ante bloqueos transitorios
 * de descriptor en Windows (`EBUSY` / `EPERM`).
 */
async function replaceFileWithWindowsRetry(
  sourceTempPath: string,
  targetPath: string
): Promise<void> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= REPLACE_RETRY_ATTEMPTS; attempt += 1) {
    try {
      await fs.rename(sourceTempPath, targetPath);
      return;
    } catch (error) {
      lastError = error;
      if (!isWindowsLockError(error) || attempt === REPLACE_RETRY_ATTEMPTS) {
        break;
      }
      await delay(REPLACE_RETRY_DELAY_MS);
    }
  }

  if (isWindowsLockError(lastError)) {
    throw new Error(
      'El archivo MP3 está en uso por el reproductor u otra aplicación en Windows. Pausa la reproducción e inténtalo de nuevo.'
    );
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('No se pudo sustituir el archivo MP3 en disco.');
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

  const { relativePath, youtubeUrl } = body as ReplaceAudioRequestBody;
  const cleanRelativePath = typeof relativePath === 'string' ? relativePath.trim() : '';
  const cleanYoutubeUrl = typeof youtubeUrl === 'string' ? youtubeUrl.trim() : '';

  if (!cleanRelativePath) {
    return NextResponse.json(
      { error: 'Debes indicar la ruta del archivo MP3 a reemplazar.' },
      { status: 400 }
    );
  }

  if (!isValidYoutubeUrl(cleanYoutubeUrl)) {
    return NextResponse.json(
      { error: 'La URL indicada no es un enlace válido de YouTube.' },
      { status: 400 }
    );
  }

  let safeTargetPath: string;
  try {
    safeTargetPath = resolveSafeDownloadPath(cleanRelativePath);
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

  if (!safeTargetPath.toLowerCase().endsWith('.mp3')) {
    return NextResponse.json(
      { error: 'Solo se permite reemplazar audio de archivos con extensión .mp3.' },
      { status: 400 }
    );
  }

  const existingStat = await fs.stat(safeTargetPath).catch(() => null);
  if (!existingStat || !existingStat.isFile()) {
    return NextResponse.json(
      { error: 'No se encontró el archivo MP3 original en disco.' },
      { status: 404 }
    );
  }

  let tempCleanup: (() => Promise<void>) | null = null;

  try {
    // 1. Clonar en memoria todas las etiquetas ID3v2.3 y el Buffer exacto de carátula.
    const preservedTags = await readRawMp3Tags(safeTargetPath);

    // 2. Descargar el nuevo audio 320 kbps sin normalizar a un archivo temporal seguro.
    const settings = await readSettings();
    const targetDirAbsolute = resolveSafeDownloadPath(path.dirname(safeTargetPath));
    const tempDownload = await downloadYoutubeUrlToTempMp3({
      videoUrl: cleanYoutubeUrl,
      targetDirectoryAbsolute: targetDirAbsolute,
      settings,
    });
    tempCleanup = tempDownload.cleanup;

    // 3. Incrustar en el temporal las etiquetas ID3v2.3 y carátula originales.
    await writeRawMp3Tags(tempDownload.absoluteTempMp3Path, preservedTags);

    // 4. Sustituir el MP3 original con reintento ante EBUSY/EPERM en Windows.
    await replaceFileWithWindowsRetry(
      tempDownload.absoluteTempMp3Path,
      safeTargetPath
    );

    // 5. Actualizar índice incremental y medir duración real con ffprobe.
    const [updatedStat, durationSec] = await Promise.all([
      fs.stat(safeTargetPath),
      probeAudioDurationSec(safeTargetPath),
      upsertLibraryIndexEntry(safeTargetPath).catch(() => null),
    ]);

    const responsePayload: LibraryReplaceAudioResponse = {
      ok: true,
      relativePath: toRelativeDownloadPath(safeTargetPath),
      mtimeMs: updatedStat.mtimeMs,
      updatedAt: updatedStat.mtime.toISOString(),
      sizeBytes: updatedStat.size,
      durationSec,
    };

    return NextResponse.json(responsePayload, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'No se pudo reemplazar el audio del archivo MP3.';
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (tempCleanup) {
      await tempCleanup().catch(() => undefined);
    }
  }
}
