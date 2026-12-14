import { NextRequest, NextResponse } from 'next/server';
import { searchDeezerCovers } from '@/lib/audio/metadata';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const query = request.nextUrl.searchParams.get('q')?.trim() ?? '';
  if (query.length < 2) {
    return NextResponse.json(
      { error: 'Escribe al menos 2 caracteres para buscar portadas en Deezer.' },
      { status: 400 }
    );
  }

  try {
    const results = await searchDeezerCovers(query, 6);
    return NextResponse.json(
      { query, results },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'No se pudo consultar el catálogo de portadas en Deezer.' },
      { status: 502 }
    );
  }
}
