import { NextRequest, NextResponse } from 'next/server';
import type { CreateShareSessionResponse } from '@/types/kova';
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

  const requestedName =
    typeof body.playlistName === 'string' && body.playlistName.trim().length > 0
      ? body.playlistName.trim()
      : undefined;

  try {
    const { cleanFolderName, files, totalSizeBytes } = await listPlaylistMp3Files(
      body.playlistFolder
    );

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'La carpeta seleccionada no contiene archivos .mp3 para transferir.' },
        { status: 400 }
      );
    }

    const session = getShareSessionStore().createSession({
      playlistFolder: cleanFolderName,
      playlistName: requestedName ?? cleanFolderName,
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
      trackCount: files.length,
      totalSizeBytes,
      playlistFolder: session.playlistFolder,
      playlistName: session.playlistName,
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
