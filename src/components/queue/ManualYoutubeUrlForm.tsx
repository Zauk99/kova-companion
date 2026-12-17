'use client';

import { type FormEvent, useState } from 'react';
import { Link2, Loader2 } from 'lucide-react';

interface ManualYoutubeUrlFormProps {
  disabled: boolean;
  isSubmitting: boolean;
  submitLabel?: string;
  onSubmitUrl: (url: string) => void;
}

export function ManualYoutubeUrlForm({
  disabled,
  isSubmitting,
  submitLabel = 'Re-descargar y etiquetar',
  onSubmitUrl,
}: ManualYoutubeUrlFormProps) {
  const [url, setUrl] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
    onSubmitUrl(trimmed);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-[var(--border-subtle)] bg-[var(--bg-base)] px-5 py-4"
    >
      <label
        htmlFor="manual-youtube-url"
        className="block font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]"
      >
        O pega una URL directa de YouTube
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Link2
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
            aria-hidden="true"
          />
          <input
            id="manual-youtube-url"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            disabled={disabled}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-3.5 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={disabled || url.trim().length === 0}
          className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-foreground)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          <span>{submitLabel}</span>
        </button>
      </div>
    </form>
  );
}
