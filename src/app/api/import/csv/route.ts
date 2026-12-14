import { NextRequest, NextResponse } from 'next/server';
import {
  derivePlaylistNameFromFilename,
  parseExportifyCsv,
} from '@/lib/csv/exportify';
import { getJobManager } from '@/lib/queue/job-manager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_CSV_BYTES = 10 * 1024 * 1024; // 10 MB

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

  const rawPlaylistName = formData.get('playlistName');
  const providedPlaylistName =
    typeof rawPlaylistName === 'string' ? rawPlaylistName.trim() : '';
  const playlistName =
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

    const manager = getJobManager();
    const addedJobs = manager.enqueueBatch(playlistName, parsed.tracks);

    return NextResponse.json(
      {
        playlistName,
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
