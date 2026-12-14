import { NextRequest, NextResponse } from 'next/server';
import { getShareSessionStore } from '@/lib/share/session-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
): Promise<NextResponse> {
  const { token } = await context.params;
  const cleanToken = token.trim();

  if (!cleanToken) {
    return NextResponse.json(
      { error: 'Token de sesión no válido.' },
      { status: 400 }
    );
  }

  const revoked = getShareSessionStore().revokeSession(cleanToken);
  return NextResponse.json(
    { revoked },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
