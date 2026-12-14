import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PassThrough, type Readable } from 'node:stream';
import { ZipArchive, type ArchiverError } from 'archiver';
import { NextRequest, NextResponse } from 'next/server';
import { resolveSafeDownloadPath } from '@/lib/paths';
import {
  buildKovaBackupExport,
  buildSanitizedPlaylistFileName,
  listPlaylistMp3Files,
} from '@/lib/share/kova-json';
import { getShareSessionStore } from '@/lib/share/session-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function buildContentDisposition(fileName: string): string {
  const asciiFallback = fileName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_')
    .trim() || 'descarga';

  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );

  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

/**
 * Convierte un stream Node.js a Web ReadableStream respetando backpressure
 * y propagando cancelaciones para no acumular buffers en RAM con listas grandes.
 */
function nodeReadableToWebStream(
  readable: Readable,
  onAbort?: () => void
): ReadableStream<Uint8Array> {
  let finished = false;

  const stop = (): void => {
    if (finished) return;
    finished = true;
    onAbort?.();
    if (!readable.destroyed) {
      readable.destroy();
    }
  };

  return new ReadableStream<Uint8Array>({
    start(controller) {
      readable.on('data', (chunk: Buffer | string) => {
        if (finished) return;
        const bytes =
          typeof chunk === 'string'
            ? Buffer.from(chunk, 'utf8')
            : new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
        try {
          controller.enqueue(bytes);
          if (controller.desiredSize !== null && controller.desiredSize <= 0) {
            readable.pause();
          }
        } catch {
          stop();
        }
      });

      readable.once('end', () => {
        if (finished) return;
        finished = true;
        try {
          controller.close();
        } catch {
          // El consumidor ya cerró el stream.
        }
      });

      readable.once('error', (err) => {
        if (finished) return;
        finished = true;
        try {
          controller.error(err);
        } catch {
          // El consumidor ya cerró el stream.
        }
      });
    },
    pull() {
      if (!finished && readable.isPaused()) {
        readable.resume();
      }
    },
    cancel() {
      stop();
    },
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
): Promise<Response> {
  const { token } = await context.params;
  const lookup = getShareSessionStore().inspectSession(token);

  if (lookup.status === 'expired') {
    return NextResponse.json(
      { error: 'La sesión QR ha caducado o fue cerrada desde el PC. Genera un nuevo QR.' },
      { status: 410, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (lookup.status === 'not_found') {
    return NextResponse.json(
      { error: 'No se encontró ninguna sesión de transferencia activa para este enlace.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { session } = lookup;
  const mode = (request.nextUrl.searchParams.get('mode') ?? 'zip').trim().toLowerCase();

  try {
    const { folderPath, cleanFolderName, files } = await listPlaylistMp3Files(
      session.playlistFolder
    );

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'La playlist ya no contiene archivos .mp3 disponibles.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (mode === 'json') {
      const backup = await buildKovaBackupExport({
        playlistFolder: cleanFolderName,
        playlistName: session.playlistName,
      });
      const jsonFileName = buildSanitizedPlaylistFileName(session.playlistName, 'json');
      const jsonBody = `${JSON.stringify(backup, null, 2)}\n`;

      return new Response(jsonBody, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': buildContentDisposition(jsonFileName),
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    if (mode === 'track') {
      const requestedFile = request.nextUrl.searchParams.get('file')?.trim() ?? '';
      if (
        !requestedFile ||
        requestedFile !== path.basename(requestedFile) ||
        requestedFile.includes('/') ||
        requestedFile.includes('\\') ||
        !requestedFile.toLowerCase().endsWith('.mp3')
      ) {
        return NextResponse.json(
          { error: 'El nombre de archivo solicitado no es válido.' },
          { status: 400, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      const targetPath = resolveSafeDownloadPath(cleanFolderName, requestedFile);
      if (path.dirname(targetPath) !== folderPath) {
        return NextResponse.json(
          { error: 'Acceso denegado: el archivo no pertenece a esta playlist.' },
          { status: 403, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      if (session.exportMode === 'incremental' && session.includedFiles) {
        const allowedNames = new Set(
          session.includedFiles.map((name) => name.toLowerCase())
        );
        if (!allowedNames.has(requestedFile.toLowerCase())) {
          return NextResponse.json(
            {
              error:
                'Acceso denegado: este archivo no forma parte del pack incremental activo.',
            },
            { status: 403, headers: { 'Cache-Control': 'no-store' } }
          );
        }
      }

      const fileStat = await fs.stat(targetPath).catch(() => null);
      if (!fileStat || !fileStat.isFile()) {
        return NextResponse.json(
          { error: 'No se encontró el archivo MP3 solicitado dentro de esta playlist.' },
          { status: 404, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      const nodeStream = createReadStream(targetPath);
      const webStream = nodeReadableToWebStream(nodeStream);

      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Content-Length': String(fileStat.size),
          'Content-Disposition': buildContentDisposition(requestedFile),
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    if (mode !== 'zip') {
      return NextResponse.json(
        { error: 'Modo de descarga no soportado. Usa zip, json o track.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Regla crítica: el JSON de Kova SIEMPRE incluye el 100 % de las pistas de la carpeta
    // para que Kova actualice la playlist completa sin perder canciones anteriores.
    const backup = await buildKovaBackupExport({
      playlistFolder: cleanFolderName,
      playlistName: session.playlistName,
    });
    const jsonFileName = buildSanitizedPlaylistFileName(session.playlistName, 'json');
    const isIncremental =
      session.exportMode === 'incremental' &&
      Array.isArray(session.includedFiles) &&
      session.includedFiles.length > 0;

    let filesToPack = files;
    if (isIncremental && session.includedFiles) {
      const allowedNames = new Set(
        session.includedFiles.map((name) => name.toLowerCase())
      );
      filesToPack = files.filter((file) =>
        allowedNames.has(file.fileName.toLowerCase())
      );

      if (filesToPack.length === 0) {
        return NextResponse.json(
          { error: 'Las pistas del pack incremental ya no están disponibles en disco.' },
          { status: 404, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    const zipFileName = buildSanitizedPlaylistFileName(
      isIncremental ? `${session.playlistName} (nuevas)` : session.playlistName,
      'zip'
    );
    const jsonBuffer = Buffer.from(`${JSON.stringify(backup, null, 2)}\n`, 'utf8');

    const passThrough = new PassThrough();
    const archive = new ZipArchive({
      zlib: { level: 1 },
    });

    archive.on('warning', (warning: ArchiverError) => {
      if (warning.code !== 'ENOENT') {
        passThrough.destroy(warning);
      }
    });

    archive.on('error', (archiveError: ArchiverError) => {
      passThrough.destroy(archiveError);
    });

    archive.pipe(passThrough);

    for (const file of filesToPack) {
      archive.file(file.absolutePath, { name: file.fileName });
    }
    archive.append(jsonBuffer, { name: jsonFileName });

    const abortArchive = (): void => {
      try {
        archive.abort();
      } catch {
        // El archivador ya terminó o se abortó previamente.
      }
    };

    request.signal.addEventListener('abort', abortArchive, { once: true });

    const webStream = nodeReadableToWebStream(passThrough, () => {
      request.signal.removeEventListener('abort', abortArchive);
      abortArchive();
    });

    void archive.finalize();

    return new Response(webStream, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': buildContentDisposition(zipFileName),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'No se pudo preparar la descarga de la playlist.';
    const status =
      message.includes('no permitida') || message.includes('no válido')
        ? 400
        : message.includes('No se encontró')
          ? 404
          : 500;
    return NextResponse.json(
      { error: message },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
