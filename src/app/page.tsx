import Link from 'next/link';
import {
  Disc3,
  FileSpreadsheet,
  QrCode,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BinaryHealthBadge } from '@/components/layout/BinaryHealthBadge';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Importa tu CSV de Exportify',
    description:
      'Normaliza artistas múltiples, extrae el año y lee el ISRC de cada canción automáticamente.',
    icon: FileSpreadsheet,
  },
  {
    step: '02',
    title: 'MP3 320 kbps y carátula 1:1',
    description:
      'Descarga audio sin normalizar, incrusta etiquetas ID3v2.3 y busca carátulas oficiales 1000×1000 px.',
    icon: Disc3,
  },
  {
    step: '03',
    title: 'Envía por QR Wi-Fi a Kova',
    description:
      'Empaqueta tus MP3 junto con el respaldo JSON exacto de la playlist listo para abrir en el móvil.',
    icon: QrCode,
  },
];

export default function QueuePage() {
  return (
    <div className="space-y-8">
      {/* Cabecera editorial + estado de binarios */}
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-secondary)]">
            Estudio local · Cola
          </p>
          <h1 className="mt-1 font-display text-3xl font-normal tracking-tight text-[var(--text-primary)] sm:text-4xl">
            Cola de descarga
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Convierte listas de Exportify en carpetas MP3 a 320 kbps con metadatos
            ID3v2.3 listos para tu biblioteca de Kova.
          </p>
        </div>

        <div className="shrink-0">
          <BinaryHealthBadge />
        </div>
      </header>

      {/* Zona visual de carga CSV (lista para Fase 1) */}
      <section
        aria-labelledby="csv-dropzone-title"
        className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-10"
      >
        <div className="mx-auto flex max-w-lg flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
            <Upload className="h-6 w-6" aria-hidden="true" />
          </div>

          <span className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            Preparado para la Fase 1
          </span>

          <h2
            id="csv-dropzone-title"
            className="mt-3 font-display text-2xl font-normal text-[var(--text-primary)]"
          >
            Zona de importación CSV de Exportify
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            Aquí podrás arrastrar tus archivos <span className="font-mono text-[var(--text-primary)]">.csv</span>{' '}
            exportados desde Spotify. El motor de cola procesará listas largas con
            pausas anti-bloqueo y progreso en tiempo real.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled
              className="inline-flex min-h-[44px] cursor-not-allowed items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-foreground)] opacity-60"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Seleccionar archivo CSV
            </button>

            <Link
              href="/settings"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              Revisar binarios y ajustes
            </Link>
          </div>
        </div>
      </section>

      {/* Estado vacío limpio de la cola */}
      <section aria-labelledby="empty-queue-title" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2
            id="empty-queue-title"
            className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-secondary)]"
          >
            Cola activa
          </h2>
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            0 pistas en espera
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.step}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs text-[var(--text-secondary)]">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-4 text-sm font-medium text-[var(--text-primary)]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {item.description}
                </p>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
