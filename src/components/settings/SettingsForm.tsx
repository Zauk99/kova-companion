'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Save, SlidersHorizontal } from 'lucide-react';
import type { CompanionSettings } from '@/types/kova';

const INITIAL_FORM: CompanionSettings = {
  maxConcurrency: 2,
  delayMinMs: 1500,
  delayMaxMs: 3500,
  useCookiesFile: false,
  durationToleranceSec: 15,
};

const INPUT_CLASS =
  'min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';

export function SettingsForm() {
  const [form, setForm] = useState<CompanionSettings>(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadSettings() {
      try {
        const res = await fetch('/api/system/settings', { cache: 'no-store' });
        if (!res.ok) throw new Error('No se pudieron cargar los ajustes actuales.');
        const data = (await res.json()) as CompanionSettings;
        if (active) setForm(data);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Error al leer los ajustes.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadSettings();
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSavedMessage(null);

    if (form.delayMaxMs < form.delayMinMs) {
      setError('La pausa máxima debe ser mayor o igual que la pausa mínima.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/system/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const payload = (await res.json()) as CompanionSettings | { error?: string };
      if (!res.ok) {
        const msg =
          'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : 'No se pudieron guardar los ajustes.';
        throw new Error(msg);
      }
      setForm(payload as CompanionSettings);
      setSavedMessage('Ajustes guardados en ./data/settings.json.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar los ajustes.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="settings-form-heading"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] pb-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
          <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 id="settings-form-heading" className="text-base font-medium text-[var(--text-primary)]">
            Parámetros de descarga y protección anti-bloqueo
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Se guardan localmente en <span className="font-mono">./data/settings.json</span>.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2.5 py-8 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Cargando configuración guardada…
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-6">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-[var(--text-primary)]">
              Descargas simultáneas (concurrencia)
            </legend>
            <p className="text-xs text-[var(--text-secondary)]">
              Para playlists de más de 200 pistas se recomienda mantener 2 hilos.
            </p>
            <div className="grid max-w-xs grid-cols-3 gap-2">
              {[1, 2, 3].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, maxConcurrency: value }))}
                  className={`min-h-[44px] rounded-xl border font-mono text-sm transition-colors ${
                    form.maxConcurrency === value
                      ? 'border-[var(--accent)] bg-[var(--accent)] font-medium text-[var(--accent-foreground)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  {value} {value === 1 ? 'hilo' : 'hilos'}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[var(--text-primary)]">Pausa mínima (ms)</span>
              <input
                type="number"
                min={0}
                max={60000}
                step={100}
                value={form.delayMinMs}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, delayMinMs: Number.parseInt(e.target.value || '0', 10) }))
                }
                className={INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[var(--text-primary)]">Pausa máxima (ms)</span>
              <input
                type="number"
                min={0}
                max={120000}
                step={100}
                value={form.delayMaxMs}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, delayMaxMs: Number.parseInt(e.target.value || '0', 10) }))
                }
                className={INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[var(--text-primary)]">Tolerancia de duración (s)</span>
              <input
                type="number"
                min={1}
                max={120}
                step={1}
                value={form.durationToleranceSec}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, durationToleranceSec: Number.parseInt(e.target.value || '1', 10) }))
                }
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-4">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Usar <span className="font-mono">./cookies.txt</span> si existe
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Pasa el archivo de cookies a yt-dlp para evitar límites en sesiones muy largas.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.useCookiesFile}
              aria-label="Usar archivo cookies.txt si existe"
              onClick={() => setForm((prev) => ({ ...prev, useCookiesFile: !prev.useCookiesFile }))}
              className={`relative inline-flex h-11 w-16 shrink-0 items-center rounded-xl border p-1 transition-colors ${
                form.useCookiesFile
                  ? 'border-[var(--accent)] bg-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
              }`}
            >
              <span
                className={`block h-8 w-7 rounded-lg transition-transform ${
                  form.useCookiesFile
                    ? 'translate-x-6 bg-[var(--accent-foreground)]'
                    : 'translate-x-0 bg-[var(--text-secondary)]'
                }`}
              />
            </button>
          </div>

          {error ? (
            <p role="alert" className="rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-base)] px-4 py-3 text-sm text-[var(--accent)]">
              {error}
            </p>
          ) : null}

          {savedMessage ? (
            <p role="status" className="flex items-center gap-2 rounded-xl border border-[var(--status-ok)]/30 bg-[var(--bg-base)] px-4 py-3 text-sm text-[var(--status-ok)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {savedMessage}
            </p>
          ) : null}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-foreground)] transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
              Guardar ajustes
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
