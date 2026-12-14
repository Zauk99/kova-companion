import { NextRequest, NextResponse } from 'next/server';
import type { QueueAction } from '@/types/kova';
import { getJobManager } from '@/lib/queue/job-manager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_ACTIONS = new Set<QueueAction>([
  'start',
  'pause',
  'retry',
  'retry_all',
  'clear_completed',
  'replace_video',
  'force_redownload',
]);

function isQueueAction(value: unknown): value is QueueAction {
  return typeof value === 'string' && VALID_ACTIONS.has(value as QueueAction);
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

  const record = body as Record<string, unknown>;
  const { action, jobId, youtubeUrl, youtubeTitle, youtubeThumbnailUrl } = record;

  if (!isQueueAction(action)) {
    return NextResponse.json(
      {
        error:
          'Acción de cola no válida. Usa: start, pause, retry, retry_all, clear_completed, replace_video o force_redownload.',
      },
      { status: 400 }
    );
  }

  const manager = getJobManager();

  try {
    let snapshot;

    switch (action) {
      case 'start':
        snapshot = await manager.start();
        break;
      case 'pause':
        snapshot = manager.pause();
        break;
      case 'retry':
        if (typeof jobId !== 'string' || jobId.trim().length === 0) {
          return NextResponse.json(
            { error: 'Debes indicar el identificador de la pista para reintentar.' },
            { status: 400 }
          );
        }
        snapshot = await manager.retryJob(jobId.trim());
        break;
      case 'retry_all':
        snapshot = await manager.retryAllFailed();
        break;
      case 'clear_completed':
        snapshot = manager.clearCompleted();
        break;
      case 'replace_video':
        if (typeof jobId !== 'string' || jobId.trim().length === 0) {
          return NextResponse.json(
            { error: 'Debes indicar el identificador de la pista para cambiar el vídeo.' },
            { status: 400 }
          );
        }
        if (typeof youtubeUrl !== 'string' || youtubeUrl.trim().length === 0) {
          return NextResponse.json(
            { error: 'Debes proporcionar una URL válida de YouTube.' },
            { status: 400 }
          );
        }
        snapshot = await manager.replaceJobVideo({
          jobId: jobId.trim(),
          youtubeUrl: youtubeUrl.trim(),
          youtubeTitle:
            typeof youtubeTitle === 'string' ? youtubeTitle.trim() : undefined,
          youtubeThumbnailUrl:
            typeof youtubeThumbnailUrl === 'string'
              ? youtubeThumbnailUrl.trim()
              : undefined,
        });
        break;
      case 'force_redownload':
        if (typeof jobId !== 'string' || jobId.trim().length === 0) {
          return NextResponse.json(
            { error: 'Debes indicar el identificador de la pista para forzar la descarga.' },
            { status: 400 }
          );
        }
        snapshot = await manager.forceRedownloadJob(jobId.trim());
        break;
    }

    return NextResponse.json(
      { ok: true, snapshot },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'No se pudo ejecutar la acción solicitada sobre la cola.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
