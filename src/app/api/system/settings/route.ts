import { NextRequest, NextResponse } from 'next/server';
import {
  readSettings,
  validateCompanionSettings,
  writeSettings,
} from '@/lib/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  try {
    const settings = await readSettings();
    return NextResponse.json(settings, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'No se pudieron leer los ajustes locales.';
    return NextResponse.json(
      { error: message },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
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

  const validation = validateCompanionSettings(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const saved = await writeSettings(validation.data);
    return NextResponse.json(saved, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'No se pudieron guardar los ajustes en disco.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
