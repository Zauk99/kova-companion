'use client';

interface TagFieldInputProps {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  disabled?: boolean;
  isBatchMode: boolean;
  batchEnabled?: boolean;
  inputMode?: 'text' | 'numeric';
  maxLength?: number;
  helperText?: string;
  onToggleBatch?: (enabled: boolean) => void;
  onChange: (value: string) => void;
}

export function TagFieldInput({
  id,
  label,
  value,
  placeholder,
  disabled = false,
  isBatchMode,
  batchEnabled = true,
  inputMode = 'text',
  maxLength,
  helperText,
  onToggleBatch,
  onChange,
}: TagFieldInputProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className={`text-xs font-medium ${
            disabled ? 'text-[var(--text-secondary)]/60' : 'text-[var(--text-secondary)]'
          }`}
        >
          {label}
        </label>

        {isBatchMode && !disabled && onToggleBatch && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={batchEnabled}
              onChange={(event) => onToggleBatch(event.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--accent)]"
            />
            <span>Aplicar</span>
          </label>
        )}
      </div>

      <input
        id={id}
        type="text"
        inputMode={inputMode}
        maxLength={maxLength}
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
      />

      {helperText && (
        <p className="text-[11px] text-[var(--text-secondary)]/80">{helperText}</p>
      )}
    </div>
  );
}
