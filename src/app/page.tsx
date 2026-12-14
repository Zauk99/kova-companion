import { BinaryHealthBadge } from '@/components/layout/BinaryHealthBadge';
import { QueueWorkspace } from '@/components/queue/QueueWorkspace';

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
            Importa tus listas de Exportify, busca carátulas 1000×1000 px en Deezer
            y descarga MP3 a 320 kbps sin normalizar con control anti-bloqueo.
          </p>
        </div>

        <div className="shrink-0">
          <BinaryHealthBadge />
        </div>
      </header>

      <QueueWorkspace />
    </div>
  );
}
