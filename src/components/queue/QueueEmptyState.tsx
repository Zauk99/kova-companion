import { Disc3, FileSpreadsheet, QrCode } from 'lucide-react';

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
      'Busca portadas 1000×1000 px en Deezer y descarga audio a 320 kbps sin normalizar con pausas anti-bloqueo.',
    icon: Disc3,
  },
  {
    step: '03',
    title: 'Listo para etiquetar y enviar',
    description:
      'Las descargas se ordenan por playlist en ./downloads listas para el etiquetado ID3 y el envío por QR.',
    icon: QrCode,
  },
];

export function QueueEmptyState() {
  return (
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
  );
}
