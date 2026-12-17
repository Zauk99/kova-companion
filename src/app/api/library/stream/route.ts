import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { resolveSafeDownloadPath } from '@/lib/paths';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ByteRange {
  start: number;
  end: number;
}

function parseSingleByteRange(
  rangeHeader: string,
  fileSize: number
): ByteRange | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) {
    return null;
  }

  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') {
    return null;
  }

  let start: number;
  let end: number;

  if (rawStart === '') {
    const suffixLength = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return null;
    }
    start = Math.max(0, fileSize - suffixLength);
    end = fileSize - 1;
  } else {
    start = Number.parseInt(rawStart, 10);
    end = rawEnd === '' ? fileSize - 1 : Number.parseInt(rawEnd, 10);
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= fileSize ||
    end < start
  ) {
    return null;
  }

  return {
    start,
    end: Math.min(end, fileSize - 1),
  };
}

/**
 * Envuelve un `fs.ReadStream` en un Web `ReadableStream` destruyendo el descriptor
 * inmediatamente al cancelarse el stream o dispararse `request.signal` (evita bloqueos
 * `EBUSY` en Windows al reemplazar el archivo MP3).
 */
function createSafeFileWebStream(
  filePath: string,
  options: { start?: number; end?: number },
  signal: AbortSignal
): ReadableStream<Uint8Array> {
  let fileStream: fsSync.ReadStream | null = null;
  let isFinished = false;
  let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;

  const cleanup = (): void => {
    if (isFinished) return;
    isFinished = true;
    signal.removeEventListener('abort', onAbort);
    if (fileStream) {
      if (!fileStream.destroyed) {
        fileStream.destroy();
      }
      fileStream = null;
    }
  };

  const onAbort = (): void => {
    const controller = streamController;
    cleanup();
    if (controller) {
      try {
        controller.close();
      } catch {
        // El controlador ya estaba cerrado o cancelado.
      }
    }
  };

  return new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller;

      if (signal.aborted) {
        isFinished = true;
        try {
          controller.close();
        } catch {
          // Stream ya cerrado.
        }
        return;
      }

      const stream = fsSync.createReadStream(filePath, {
        ...options,
        highWaterMark: 64 * 1024,
      });
      fileStream = stream;

      signal.addEventListener('abort', onAbort, { once: true });

      stream.on('data', (chunk: string | Buffer) => {
        if (isFinished) return;
        try {
          const bytes =
            typeof chunk === 'string'
              ? new TextEncoder().encode(chunk)
              : new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
          controller.enqueue(bytes);
          if ((controller.desiredSize ?? 0) <= 0) {
            stream.pause();
          }
        } catch {
          cleanup();
        }
      });

      stream.on('end', () => {
        if (isFinished) return;
        cleanup();
        try {
          controller.close();
        } catch {
          // Stream ya cerrado.
        }
      });

      stream.on('error', (err) => {
        if (isFinished) return;
        cleanup();
        try {
          controller.error(err);
        } catch {
          // Stream ya cerrado/cancelado.
        }
      });
    },
    pull() {
      if (fileStream && !fileStream.destroyed && fileStream.isPaused()) {
        fileStream.resume();
      }
    },
    cancel() {
      cleanup();
    },
  });
}

export async function GET(request: NextRequest): Promise<Response> {
  const rawPath = request.nextUrl.searchParams.get('path')?.trim() ?? '';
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
      { error: 'Solo se permite reproducir archivos con extensión .mp3.' },
      { status: 400 }
    );
  }

  const stat = await fs.stat(safePath).catch(() => null);
  if (!stat || !stat.isFile()) {
    return NextResponse.json(
      { error: 'No se encontró el archivo MP3 solicitado.' },
      { status: 404 }
    );
  }

  const fileSize = stat.size;
  const rangeHeader = request.headers.get('range');

  if (rangeHeader) {
    if (fileSize === 0) {
      return new Response(null, {
        status: 416,
        headers: {
          'Content-Range': 'bytes */0',
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
        },
      });
    }

    const parsedRange = parseSingleByteRange(rangeHeader, fileSize);
    if (!parsedRange) {
      return new Response(null, {
        status: 416,
        headers: {
          'Content-Range': `bytes */${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
        },
      });
    }

    const { start, end } = parsedRange;
    const chunkSize = end - start + 1;
    const body = createSafeFileWebStream(
      safePath,
      { start, end },
      request.signal
    );

    return new Response(body, {
      status: 206,
      headers: {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(chunkSize),
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  }

  const body = createSafeFileWebStream(safePath, {}, request.signal);
  return new Response(body, {
    status: 200,
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Length': String(fileSize),
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'no-store',
    },
  });
}
