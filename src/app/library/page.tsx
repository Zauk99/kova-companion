import { LibraryWorkspace } from '@/components/library/LibraryWorkspace';

export default function LibraryPage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-secondary)]">
            Estudio local · Biblioteca
          </p>
          <h1 className="mt-1 font-display text-3xl font-normal tracking-tight text-[var(--text-primary)] sm:text-4xl">
            Biblioteca y editor ID3
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            Explora tus playlists descargadas en disco y edita etiquetas ID3v2.3 o
            carátulas 1:1 de forma individual o en lote sin recodificar el audio.
          </p>
        </div>

        <span className="inline-flex w-fit items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 font-mono text-xs text-[var(--text-secondary)]">
          ./downloads/
        </span>
      </header>

      <LibraryWorkspace />
    </div>
  );
}
