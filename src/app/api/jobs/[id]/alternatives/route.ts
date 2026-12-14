import { NextRequest, NextResponse } from 'next/server';
import { searchYoutubeCandidates } from '@/lib/audio/ytdlp';
import { getJobManager } from '@/lib/queue/job-manager';
import { readSettings } from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const { id } = await context.params;
  const cleanId = id.trim();

  if (!cleanId) {
    return NextResponse.json(
      { error: 'Identificador de pista no válido.' },
      { status: 400 }
    );
  }

  const job = getJobManager().getJobById(cleanId);
  if (!job) {
    return NextResponse.json(
      { error: 'No se encontró la pista solicitada en la cola activa.' },
      { status: 404 }
    );
  }

  try {
    const settings = await readSettings();
    const candidates = await searchYoutubeCandidates(job.metadata, settings, 5);

    return NextResponse.json(
      {
        jobId: job.id,
        expectedDurationSec: job.metadata.expectedDurationSec,
        currentYoutubeUrl: job.youtubeUrl,
        candidates,
      },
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
        : 'No se pudieron buscar vídeos alternativos en YouTube.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
