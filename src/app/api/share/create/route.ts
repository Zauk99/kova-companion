import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import type {
  CreateShareSessionResponse,
  ShareExportMode,
} from '@/types/kova';
import { resolveSafeDownloadPath } from '@/lib/paths';
import { listPlaylistMp3Files } from '@/lib/share/kova-json';
import {
  getLocalNetworkIpDetails,
  getShareSessionStore,
} from '@/lib/share/session-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface CreateShareRequestBody {
  playlistFolder?: unknown;
  playlistName?: unknown;
  exportMode?: unknown;
  selectedFiles?: unknown;
}

function resolveServerPort(request: NextRequest): number {
  const hostHeader = request.headers.get('host')?.trim() ?? '';
  if (hostHeader) {
    const portMatch = /:(\d+)$/.exec(hostHeader);
    if (portMatch) {
      const parsed = Number.parseInt(portMatch[1], 10);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
        return parsed;
      }
    }
  }

  if (request.nextUrl.port) {
    const parsed = Number.parseInt(request.nextUrl.port, 10);
    if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
      return parsed;
    }
  }

  if (process.env.PORT) {
    const envPort = Number.parseInt(process.env.PORT, 10);
    if (Number.isInteger(envPort) && envPort > 0 && envPort <= 65535) {
      return envPort;
    }
  }

  return request.nextUrl.protocol === 'https:' ? 443 : 3001;
}

function parseExportMode(raw: unknown): ShareExportMode | 'invalid' {
  if (raw === undefined || raw === null || raw === '') {
    return 'full';
  }
  if (raw === 'full' || raw === 'incremental') {
    return raw;
  }
  return 'invalid';
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: CreateShareRequestBody;
  try {
    body = (await request.json()) as CreateShareRequestBody;
  } catch {
    return NextResponse.json(
      { error: 'El cuerpo de la petición no es un JSON válido.' },
      { status: 400 }
    );
  }

  if (typeof body.playlistFolder !== 'string' || body.playlistFolder.trim().length === 0) {
    return NextResponse.json(
      { error: 'Debes indicar la carpeta de playlist que quieres enviar.' },
      { status: 400 }
    );
  }

  const exportMode = parseExportMode(body.exportMode);
  if (exportMode === 'invalid') {
    return NextResponse.json(
      { error: 'Modo de exportación no válido. Usa "full" o "incremental".' },
      { status: 400 }
    );
  }

  const requestedName =
    typeof body.playlistName === 'string' && body.playlistName.trim().length > 0
      ? body.playlistName.trim()
      : undefined;

  try {
    const { folderPath, cleanFolderName, files, totalSizeBytes } =
      await listPlaylistMp3Files(body.playlistFolder);

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'La carpeta seleccionada no contiene archivos .mp3 para transferir.' },
        { status: 400 }
      );
    }

    let includedFiles: string[] | undefined;
    let exportTrackCount = files.length;
    let exportSizeBytes = totalSizeBytes;

    if (exportMode === 'incremental') {
      if (!Array.isArray(body.selectedFiles) || body.selectedFiles.length === 0) {
        return NextResponse.json(
          {
            error:
              'Debes seleccionar al menos un archivo .mp3 para generar un pack incremental.',
          },
          { status: 400 }
        );
      }

      const filesByLowerName = new Map(
        files.map((item) => [item.fileName.toLowerCase(), item])
      );
      const selectedSet = new Set<string>();

      for (const rawEntry of body.selectedFiles) {
        if (typeof rawEntry !== 'string') {
          return NextResponse.json(
            { error: 'La lista de archivos seleccionados contiene elementos no válidos.' },
            { status: 400 }
          );
        }

        const cleanName = rawEntry.trim();
        if (
          !cleanName ||
          cleanName !== path.basename(cleanName) ||
          cleanName.includes('/') ||
          cleanName.includes('\\') ||
          !cleanName.toLowerCase().endsWith('.mp3')
        ) {
          return NextResponse.json(
            { error: 'Solo se permiten nombres de archivo .mp3 dentro de la playlist.' },
            { status: 400 }
          );
        }

        // Validación estricta contra Path Traversal dentro de la carpeta de la playlist
        const resolvedFile = resolveSafeDownloadPath(cleanFolderName, cleanName);
        if (path.dirname(resolvedFile) !== folderPath) {
          return NextResponse.json(
            { error: 'Acceso denegado: uno de los archivos no pertenece a esta playlist.' },
            { status: 403 }
          );
        }

        const matched = filesByLowerName.get(cleanName.toLowerCase());
        if (matched) {
          selectedSet.add(matched.fileName);
        }
      }

      const orderedSelected = files.filter((item) => selectedSet.has(item.fileName));
      if (orderedSelected.length === 0) {
        return NextResponse.json(
          {
            error:
              'Ninguno de los archivos seleccionados existe actualmente en esta playlist.',
          },
          { status: 404 }
        );
      }

      includedFiles = orderedSelected.map((item) => item.fileName);
      exportTrackCount = orderedSelected.length;
      exportSizeBytes = orderedSelected.reduce((acc, item) => acc + item.sizeBytes, 0);
    }

    const session = getShareSessionStore().createSession({
      playlistFolder: cleanFolderName,
      playlistName: requestedName ?? cleanFolderName,
      exportMode,
      includedFiles,
      totalPlaylistTracks: files.length,
    });

    const ipDetails = getLocalNetworkIpDetails();
    const ips = ipDetails.map((item) => item.address);
    const port = resolveServerPort(request);

    const payload: CreateShareSessionResponse = {
      token: session.token,
      expiresAt: session.expiresAt,
      ips,
      ipDetails,
      port,
      trackCount: exportTrackCount,
      totalSizeBytes: exportSizeBytes,
      playlistFolder: session.playlistFolder,
      playlistName: session.playlistName,
      exportMode: session.exportMode,
      totalPlaylistTracks: session.totalPlaylistTracks,
      includedFiles: session.includedFiles,
    };

    return NextResponse.json(payload, {
      status: 201,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'No se pudo iniciar la sesión de transferencia por QR.';
    const status =
      message.includes('no permitida') || message.includes('no válido')
        ? 400
        : message.includes('No se encontró')
          ? 404
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
