'use client';

export type QueueFilterKey = 'all' | 'new' | 'skipped' | 'error';

export interface QueueFilterCounts {
  all: number;
  new: number;
  skipped: number;
  error: number;
}

interface QueueFilterTabsProps {
  activeFilter: QueueFilterKey;
  counts: QueueFilterCounts;
  onChangeFilter: (filter: QueueFilterKey) => void;
}

const FILTER_OPTIONS: { key: QueueFilterKey; label: string }[] = [
  { key: 'all', label: 'Todas' },
  { key: 'new', label: 'Nuevas' },
  { key: 'skipped', label: 'Omitidas' },
  { key: 'error', label: 'Errores' },
];

export function QueueFilterTabs({
  activeFilter,
  counts,
  onChangeFilter,
}: QueueFilterTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Filtrar pistas en la cola"
      className="flex flex-wrap items-center gap-2"
    >
      {FILTER_OPTIONS.map((option) => {
        const isActive = activeFilter === option.key;
        const count = counts[option.key];

        return (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChangeFilter(option.key)}
            className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors ${
              isActive
                ? 'border-[var(--accent)]/60 bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{option.label}</span>
            <span
              className={`rounded-lg px-1.5 py-0.5 font-mono text-[11px] ${
                isActive
                  ? 'bg-[var(--bg-base)] text-[var(--accent)]'
                  : 'bg-[var(--bg-base)] text-[var(--text-secondary)]'
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
