import Link from 'next/link';
import { FolderOpen, Image as ImageIcon, QrCode, Tag } from 'lucide-react';

const PLANNED_CAPABILITIES = [
  {
    title: 'Explorador de playlists locales',
    description:
      'Inspecciona cada carpeta descargada en ./downloads con duración real medida por ffprobe.',
    icon: FolderOpen,
  },
  {
    title: 'Editor ID3v2.3 integrado',
    description:
      'Edita título, artista, álbum, año o género de forma individual o en lote sin salir del navegador.',
    icon: Tag,
  },
  {
    title: 'Carátulas cuadradas 1:1 y QR Wi-Fi',
    description:
      'Sustituye portadas al vuelo y genera un código QR para pasar el ZIP y el JSON directo a Kova.',
    icon: ImageIcon,
  },
];

export default function LibraryPage() {
  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-secondary)]">
            Estudio local · Biblioteca
          </p>
          <h1 className="mt-1 font-display text-3xl font-normal tracking-tight text-[var(--text-primary)] sm:text-4xl">
            Biblioteca y editor ID3
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Organiza tus playlists descargadas, afina etiquetas ID3v2.3 y envíalas
            al teléfono sin cables.
          </p>
        </div>

        <span className="inline-flex w-fit items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-xs text-[var(--text-secondary)]">
          ./downloads/
        </span>
      </header>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <span className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--accent)]">
              Disponible en la Fase 2
            </span>
            <h2 className="font-display text-2xl font-normal text-[var(--text-primary)]">
              Tu colección local aparecerá aquí
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
              Cuando completes las primeras descargas desde la Cola, esta vista te
              permitirá revisar cada pista, ajustar sus metadatos estilo Mp3tag y
              compartir la playlist por QR.
            </p>
          </div>

          <Link
            href="/"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
          >
            <QrCode className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            Volver a la cola
          </Link>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {PLANNED_CAPABILITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-4"
              >
                <Icon className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
