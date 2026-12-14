import { NextRequest } from 'next/server';
import type { QueueStreamEvent } from '@/types/kova';
import { getJobManager } from '@/lib/queue/job-manager';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEEP_ALIVE_INTERVAL_MS = 15_000;

export async function GET(request: NextRequest): Promise<Response> {
  const manager = getJobManager();
  const encoder = new TextEncoder();

  let cleanupRef: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const safeEnqueue = (payload: string): void => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(payload));
        } catch {
          cleanup();
        }
      };

      const sendEvent = (event: QueueStreamEvent): void => {
        safeEnqueue(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      };

      const unsubscribe = manager.subscribe((event) => {
        sendEvent(event);
      });

      const keepAliveTimer = setInterval(() => {
        safeEnqueue(': ping\n\n');
      }, KEEP_ALIVE_INTERVAL_MS);

      const cleanup = (): void => {
        if (closed) return;
        closed = true;
        clearInterval(keepAliveTimer);
        unsubscribe();
        request.signal.removeEventListener('abort', onAbort);
        try {
          controller.close();
        } catch {
          // El controlador ya estaba cerrado por el cliente.
        }
      };

      const onAbort = (): void => {
        cleanup();
      };

      cleanupRef = cleanup;
      request.signal.addEventListener('abort', onAbort, { once: true });

      // Configura reconexión automática del cliente y envía estado inicial completo
      safeEnqueue('retry: 3000\n\n');
      sendEvent({
        type: 'snapshot',
        snapshot: manager.getSnapshot(),
      });
    },
    cancel() {
      cleanupRef?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
