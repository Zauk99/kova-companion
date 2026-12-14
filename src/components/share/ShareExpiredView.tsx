import { Clock, Disc3, QrCode } from 'lucide-react';

interface ShareExpiredViewProps {
  reason: 'expired' | 'not_found' | 'empty';
}

export function ShareExpiredView({ reason }: ShareExpiredViewProps) {
  const title =
    reason === 'expired'
      ? 'Enlace QR caducado'
      : reason === 'empty'
        ? 'Playlist no disponible'
        : 'Sesión no encontrada';

  const description =
    reason === 'expired'
      ? 'Esta sesión de transferencia caducó tras 15 minutos o fue cerrada manualmente desde el ordenador.'
      : reason === 'empty'
        ? 'Los archivos MP3 de esta playlist ya no están disponibles en la carpeta local del ordenador.'
        : 'Este enlace no corresponde a ninguna sesión activa de Kova Companion.';

  return (
    <section className="flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center py-8">
      <div className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent)]">
          <Clock className="h-6 w-6" aria-hidden="true" />
        </div>

        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
          Transferencia Wi-Fi local
        </p>
        <h1 className="mt-1 font-display text-3xl font-normal text-[var(--text-primary)]">
          {title}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          {description}
        </p>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3.5 text-left text-xs leading-relaxed text-[var(--text-secondary)]">
          <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <p>
            Vuelve a Kova Companion en tu PC, abre tu playlist en{' '}
            <span className="text-[var(--text-primary)]">Biblioteca</span> o{' '}
            <span className="text-[var(--text-primary)]">Cola</span> y pulsa{' '}
            <span className="text-[var(--text-primary)]">Enviar al móvil (QR)</span>{' '}
            para generar un nuevo código.
          </p>
        </div>
      </div>

      <p className="mt-6 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
        <Disc3 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
        <span>Kova Companion</span>
      </p>
    </section>
  );
}
