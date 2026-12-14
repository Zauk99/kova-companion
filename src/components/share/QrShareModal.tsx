'use client';

import { useCallback, useEffect } from 'react';
import { Loader2, QrCode, RefreshCw, X } from 'lucide-react';
import { QrShareBody } from '@/components/share/QrShareBody';
import {
  useQrShareSession,
  type QrShareTarget,
} from '@/components/share/useQrShareSession';

export type { QrShareTarget };

interface QrShareModalProps {
  target: QrShareTarget | null;
  onClose: () => void;
}

function QrShareDialog({
  target,
  onClose,
}: {
  target: QrShareTarget;
  onClose: () => void;
}) {
  const {
    session,
    exportMode,
    setExportMode,
    canToggleIncremental,
    incrementalFilesCount,
    selectedIp,
    setSelectedIp,
    shareUrl,
    qrDataUrl,
    isLoading,
    errorMessage,
    remainingMs,
    isExpired,
    copied,
    copyShareUrl,
    regenerate,
    revokeActiveSession,
  } = useQrShareSession(target);

  const handleCloseAndRevoke = useCallback((): void => {
    revokeActiveSession();
    onClose();
  }, [revokeActiveSession, onClose]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        handleCloseAndRevoke();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleCloseAndRevoke]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-share-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleCloseAndRevoke();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:rounded-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)]">
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Transferencia Wi-Fi local</span>
            </p>
            <h2
              id="qr-share-modal-title"
              className="mt-0.5 truncate font-display text-2xl font-normal text-[var(--text-primary)]"
            >
              {session?.playlistName ?? target.playlistName ?? target.playlistFolder}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleCloseAndRevoke}
            aria-label="Cerrar ventana de envío por QR"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="scroll-area flex-1 overflow-y-auto px-5 py-4">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-base)] py-14 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" aria-hidden="true" />
              <span>Preparando sesión efímera y código QR…</span>
            </div>
          ) : errorMessage ? (
            <div className="space-y-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-base)] p-4 text-xs text-[var(--accent)]">
              <p role="alert">{errorMessage}</p>
              <button
                type="button"
                onClick={regenerate}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-medium text-[var(--text-primary)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reintentar</span>
              </button>
            </div>
          ) : session ? (
            <QrShareBody
              session={session}
              exportMode={exportMode}
              canToggleIncremental={canToggleIncremental}
              incrementalFilesCount={incrementalFilesCount}
              selectedIp={selectedIp}
              shareUrl={shareUrl}
              qrDataUrl={qrDataUrl}
              remainingMs={remainingMs}
              isExpired={isExpired}
              copied={copied}
              onChangeExportMode={setExportMode}
              onSelectIp={setSelectedIp}
              onCopyUrl={copyShareUrl}
              onRegenerate={regenerate}
            />
          ) : null}
        </div>

        <footer className="flex items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] px-5 py-3.5">
          <button
            type="button"
            onClick={handleCloseAndRevoke}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
          >
            Cerrar sesión
          </button>
        </footer>
      </div>
    </div>
  );
}

export function QrShareModal({ target, onClose }: QrShareModalProps) {
  if (!target) return null;
  const targetKey = `${target.playlistFolder}:${target.initialMode ?? 'full'}:${(target.incrementalFiles ?? []).join('|')}`;
  return (
    <QrShareDialog
      key={targetKey}
      target={target}
      onClose={onClose}
    />
  );
}
