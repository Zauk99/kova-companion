'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import type { SystemHealthResponse } from '@/types/kova';

export function BinaryHealthBadge() {
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadHealth() {
      try {
        const response = await fetch('/api/system/health', { cache: 'no-store' });
        if (!response.ok) {
          throw new Error('Error al consultar salud del sistema');
        }
        const data = (await response.json()) as SystemHealthResponse;
        if (active) {
          setHealth(data);
        }
      } catch {
        if (active) {
          setFailed(true);
        }
      }
    }

    void loadHealth();
    return () => {
      active = false;
    };
  }, []);

  if (failed) {
    return (
      <Link
        href="/settings"
        className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
      >
        <AlertTriangle className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
        <span>No se pudo comprobar el estado de binarios</span>
      </Link>
    );
  }

  if (!health) {
    return (
      <div className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--text-secondary)]" aria-hidden="true" />
        <span>Comprobando binarios…</span>
      </div>
    );
  }

  const readyCount = health.binaries.filter((bin) => bin.available).length;
  const totalCount = health.binaries.length;

  return (
    <Link
      href="/settings"
      className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs transition-colors hover:bg-[var(--bg-surface-hover)]"
    >
      {health.allAvailable ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-ok)]" aria-hidden="true" />
      ) : (
        <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
      )}
      <span className="text-[var(--text-primary)]">
        {health.allAvailable ? 'Binarios listos' : 'Revisa los binarios'}
      </span>
      <span className="rounded-lg bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
        {readyCount}/{totalCount}
      </span>
    </Link>
  );
}
