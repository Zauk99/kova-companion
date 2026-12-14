import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import type {
  CsvCollisionResponse,
  PlaylistCollisionStrategy,
} from '@/types/kova';
import {
  derivePlaylistNameFromFilename,
  parseExportifyCsv,
} from '@/lib/csv/exportify';
import {
  findDuplicateTrack,
  removePlaylistFromLibraryIndex,
  scanLibraryIndex,
} from '@/lib/library/scanner';
import {
  DOWNLOADS_ROOT,
  resolveSafeDownloadPath,
  sanitizeWindowsName,
} from '@/lib/paths';
import {
  type EnqueueJobInput,
  getJobManager,
} from '@/lib/queue/job-manager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_CSV_BYTES = 10 * 1024 * 1024; // 10 MB

const VALID_STRATEGIES = new Set<PlaylistCollisionStrategy>([
  'sync',
  'overwrite',
  'create_new',
]);

function parseCollisionStrategy(
  raw: FormDataEntryValue | null
): PlaylistCollisionStrategy | null | 'invalid' {
  if (raw === null) return null;
  if (typeof raw !== 'string') return 'invalid';
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (VALID_STRATEGIES.has(trimmed as PlaylistCollisionStrategy)) {
    return trimmed as PlaylistCollisionStrategy;
  }
  return 'invalid';
}

async function inspectPlaylistFolder(folderName: string): Promise<{
  exists: boolean;
  folderPath: string;
  mp3Count: number;
}> {
  const folderPath = resolveSafeDownloadPath(folderName);
  if (folderPath === DOWNLOADS_ROOT || path.dirname(folderPath) !== DOWNLOADS_ROOT) {
    throw new Error('Nombre de carpeta de playlist no permitido.');
  }

  const stat = await fs.stat(folderPath).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    return { exists: false, folderPath, mp3Count: 0 };
  }

  const entries = await fs.readdir(folderPath, { withFileTypes: true }).catch(() => []);
  const mp3Count = entries.filter(
    (entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.mp3')
  ).length;

  return { exists: true, folderPath, mp3Count };
}

async function suggestFreePlaylistName(baseName: string): Promise<{
  playlistName: string;
  folderName: string;
}> {
  const cleanBase = baseName.trim().replace(/\s+\(\d+\)$/, '') || 'Playlist';

  for (let suffix = 2; suffix <= 999; suffix += 1) {
    const candidateName = `${cleanBase} (${suffix})`;
    const candidateFolder = sanitizeWindowsName(candidateName, `Playlist (${suffix})`);
    const info = await inspectPlaylistFolder(candidateFolder);
    if (!info.exists) {
      return {
        playlistName: candidateName,
        folderName: candidateFolder,
      };
    }
  }

  const fallbackName = `${cleanBase} (${Date.now()})`;
  return {
    playlistName: fallbackName,
    folderName: sanitizeWindowsName(fallbackName, 'Playlist nueva'),
  };
}

/**
 * Elimina únicamente los archivos `.mp3` dentro de una subcarpeta directa
 * y validada de `./downloads` (nunca la raíz `./downloads`).
 */
async function deletePlaylistMp3Files(folderName: string): Promise<void> {
  const folderPath = resolveSafeDownloadPath(folderName);
  if (folderPath === DOWNLOADS_ROOT || path.dirname(folderPath) !== DOWNLOADS_ROOT) {
    throw new Error(
      'Operación bloqueada: solo se pueden sobrescribir subcarpetas directas dentro de ./downloads.'
    );
  }

  const stat = await fs.stat(folderPath).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    return;
  }

  const entries = await fs.readdir(folderPath, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.mp3')) {
      continue;
    }

    const mp3Path = resolveSafeDownloadPath(folderName, entry.name);
    if (path.dirname(mp3Path) !== folderPath) {
      continue;
    }

    await fs.unlink(mp3Path).catch(() => undefined);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: 'No se pudo leer el formulario enviado.' },
      { status: 400 }
    );
  }

  const fileEntry = formData.get('file');
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: 'Debes seleccionar un archivo .csv de Exportify.' },
      { status: 400 }
    );
  }

  if (!fileEntry.name.toLowerCase().endsWith('.csv')) {
    return NextResponse.json(
      { error: 'El archivo seleccionado debe tener extensión .csv.' },
      { status: 400 }
    );
  }

  if (fileEntry.size === 0) {
    return NextResponse.json(
      { error: 'El archivo CSV está vacío.' },
      { status: 400 }
    );
  }

  if (fileEntry.size > MAX_CSV_BYTES) {
    return NextResponse.json(
      { error: 'El archivo CSV supera el tamaño máximo permitido de 10 MB.' },
      { status: 413 }
    );
  }

  const strategy = parseCollisionStrategy(formData.get('collisionStrategy'));
  if (strategy === 'invalid') {
    return NextResponse.json(
      { error: 'Estrategia de colisión no válida. Usa sync, overwrite o create_new.' },
      { status: 400 }
    );
  }

  const rawPlaylistName = formData.get('playlistName');
  const providedPlaylistName =
    typeof rawPlaylistName === 'string' ? rawPlaylistName.trim() : '';
  const initialPlaylistName =
    providedPlaylistName.length > 0
      ? providedPlaylistName
      : derivePlaylistNameFromFilename(fileEntry.name);

  try {
    const csvContent = await fileEntry.text();
    const parsed = parseExportifyCsv(csvContent);

    if (parsed.tracks.length === 0) {
      return NextResponse.json(
        {
          error:
            'No se encontraron canciones válidas en el CSV. Verifica que el archivo provenga de Exportify.',
        },
        { status: 400 }
      );
    }

    let finalPlaylistName = initialPlaylistName;
    let finalFolder = sanitizeWindowsName(finalPlaylistName, 'Playlist');
    const initialFolderInfo = await inspectPlaylistFolder(finalFolder);

    // Colisión detectada sin estrategia: responde 409 sin tocar disco ni cola.
    if (initialFolderInfo.exists && initialFolderInfo.mp3Count > 0 && strategy === null) {
      const suggestion = await suggestFreePlaylistName(finalPlaylistName);
      const collisionPayload: CsvCollisionResponse = {
        collision: true,
        existingPlaylist: finalPlaylistName,
        existingFolder: finalFolder,
        existingTrackCount: initialFolderInfo.mp3Count,
        suggestedNewName: suggestion.playlistName,
      };
      return NextResponse.json(collisionPayload, {
        status: 409,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    if (strategy === 'overwrite') {
      await deletePlaylistMp3Files(finalFolder);
      await removePlaylistFromLibraryIndex(finalFolder);
    } else if (strategy === 'create_new') {
      if (initialFolderInfo.exists) {
        const suggestion = await suggestFreePlaylistName(finalPlaylistName);
        finalPlaylistName = suggestion.playlistName;
        finalFolder = suggestion.folderName;
      }
      const newFolderPath = resolveSafeDownloadPath(finalFolder);
      await fs.mkdir(newFolderPath, { recursive: true });
    }

    const index = await scanLibraryIndex();

    const plannedItems: EnqueueJobInput[] = [];
    const matchedLocalPaths = new Set<string>();
    let queuedNew = 0;
    let skippedSamePlaylist = 0;
    let reusableOtherPlaylist = 0;

    for (const track of parsed.tracks) {
      const duplicate = findDuplicateTrack(track, finalFolder, index);

      if (strategy === 'sync' && duplicate?.kind === 'same_playlist') {
        matchedLocalPaths.add(duplicate.existingRelativePath);
        skippedSamePlaylist += 1;
        plannedItems.push({
          metadata: track,
          status: 'skipped',
          progress: 100,
          outputRelativePath: duplicate.existingRelativePath,
          duplicateMatch: duplicate,
          reusedFromLibrary: false,
          isNewInBatch: false,
        });
        continue;
      }

      if (duplicate?.kind === 'other_playlist') {
        reusableOtherPlaylist += 1;
        plannedItems.push({
          metadata: track,
          status: 'queued',
          progress: 0,
          duplicateMatch: duplicate,
          reusedFromLibrary: false,
          isNewInBatch: true,
        });
        continue;
      }

      queuedNew += 1;
      plannedItems.push({
        metadata: track,
        status: 'queued',
        progress: 0,
        isNewInBatch: true,
      });
    }

    let extraLocalCount = 0;
    if (strategy === 'sync') {
      const existingInPlaylist =
        index.byPlaylistFolder.get(finalFolder.toLowerCase()) ?? [];
      for (const entry of existingInPlaylist) {
        if (!matchedLocalPaths.has(entry.relativePath)) {
          extraLocalCount += 1;
        }
      }
    }

    const manager = getJobManager();
    const addedJobs = manager.enqueueBatch(finalPlaylistName, plannedItems, {
      replaceExistingPlaylistJobs: strategy === 'sync' || strategy === 'overwrite',
    });

    return NextResponse.json(
      {
        playlistName: finalPlaylistName,
        playlistFolder: finalFolder,
        total: parsed.tracks.length,
        queuedNew,
        skippedSamePlaylist,
        reusableOtherPlaylist,
        extraLocalCount,
        addedCount: addedJobs.length,
        skippedRows: parsed.skippedRows,
        warnings: parsed.warnings,
        snapshot: manager.getSnapshot(),
      },
      {
        status: 201,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'No se pudo procesar el archivo CSV.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
