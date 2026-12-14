'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cookie,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import type { SystemHealthResponse } from '@/types/kova';

export function SystemDiagnosticsCard() {
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const requestHealth = useCallback(async (): Promise<SystemHealthResponse> => {
    const response = await fetch('/api/system/health', { cache: 'no-store' });
    const data = (await response.json()) as SystemHealthResponse | { error?: string };
    if (!response.ok) {
      const message =
        'error' in data && typeof data.error === 'string'
          ? data.error
          : 'No se pudo obtener el diagnóstico del sistema.';
      throw new Error(message);
    }
    return data as SystemHealthResponse;
  }, []);

  const handleRecheck = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await requestHealth();
      setHealth(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Error de conexión al comprobar binarios.'
      );
    } finally {
      setLoading(false);
    }
  }, [requestHealth]);

  useEffect(() => {
    let active = true;

    async function loadInitial() {
      try {
        const data = await requestHealth();
        if (active) {
          setHealth(data);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Error de conexión al comprobar binarios.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadInitial();
    return () => {
      active = false;
    };
  }, [requestHealth]);

  return (
    <section
      aria-labelledby="diagnostics-heading"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
            <Terminal className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="diagnostics-heading"
              className="text-base font-medium text-[var(--text-primary)]"
            >
              Diagnóstico de binarios y cookies
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Comprobación directa en el PATH del sistema sin usar shell.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleRecheck()}
          disabled={loading}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Re-comprobar
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-base)] px-4 py-3 text-sm text-[var(--text-primary)]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(health?.binaries ?? []).map((binary) => (
          <div
            key={binary.name}
            className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-medium text-[var(--text-primary)]">
                {binary.name}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-[11px] ${
                  binary.available
                    ? 'bg-[var(--status-ok)]/15 text-[var(--status-ok)]'
                    : 'bg-[var(--accent)]/15 text-[var(--accent)]'
                }`}
              >
                {binary.available ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Disponible
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    No encontrado
                  </>
                )}
              </span>
            </div>

            <p className="truncate font-mono text-xs text-[var(--text-secondary)]" title={binary.version ?? binary.error}>
              {binary.available
                ? binary.version ?? 'Detectado en PATH'
                : binary.error ?? 'Instala el binario y añádelo al PATH.'}
            </p>
          </div>
        ))}

        {/* Estado de ./cookies.txt */}
        <div className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-mono text-sm font-medium text-[var(--text-primary)]">
              <Cookie className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              ./cookies.txt
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-[11px] ${
                health?.cookiesFileExists
                  ? 'bg-[var(--status-ok)]/15 text-[var(--status-ok)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              {health?.cookiesFileExists ? 'Detectado' : 'Opcional (ausente)'}
            </span>
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            {health?.cookiesFileExists
              ? 'Archivo encontrado en la raíz del proyecto. Actívalo abajo si quieres usarlo.'
              : 'Coloca un archivo cookies.txt en la raíz si YouTube solicita verificación en listas largas.'}
          </p>
        </div>
      </div>

      {health?.checkedAt ? (
        <p className="mt-4 font-mono text-[11px] text-[var(--text-secondary)]">
          Última comprobación:{' '}
          {new Date(health.checkedAt).toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })}
        </p>
      ) : null}
    </section>
  );
}
