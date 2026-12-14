'use client';

import {
  Check,
  Clock,
  Copy,
  RefreshCw,
  ShieldAlert,
  Wifi,
} from 'lucide-react';
import type {
  CreateShareSessionResponse,
  ShareExportMode,
} from '@/types/kova';
import { formatBytes, formatCountdownMs } from '@/lib/share/format';
import { ShareExportModeToggle } from '@/components/share/ShareExportModeToggle';

interface QrShareBodyProps {
  session: CreateShareSessionResponse;
  exportMode: ShareExportMode;
  canToggleIncremental: boolean;
  incrementalFilesCount: number;
  selectedIp: string;
  shareUrl: string;
  qrDataUrl: string | null;
  remainingMs: number;
  isExpired: boolean;
  copied: boolean;
  onChangeExportMode: (mode: ShareExportMode) => void;
  onSelectIp: (ip: string) => void;
  onCopyUrl: () => void;
  onRegenerate: () => void;
}

export function QrShareBody({
  session,
  exportMode,
  canToggleIncremental,
  incrementalFilesCount,
  selectedIp,
  shareUrl,
  qrDataUrl,
  remainingMs,
  isExpired,
  copied,
  onChangeExportMode,
  onSelectIp,
  onCopyUrl,
  onRegenerate,
}: QrShareBodyProps) {
  const hasMultipleIps = session.ips.length > 1;
  const noLanIpDetected = session.ips.length === 0;
  const isIncremental = session.exportMode === 'incremental';

  return (
    <div className="space-y-4">
      {canToggleIncremental && (
        <ShareExportModeToggle
          exportMode={exportMode}
          incrementalCount={incrementalFilesCount}
          totalPlaylistTracks={session.totalPlaylistTracks}
          disabled={false}
          onChangeMode={onChangeExportMode}
        />
      )}

      {/* Resumen de playlist y cuenta atrás */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[var(--text-secondary)]">
          <span className="text-[var(--text-primary)]">
            {isIncremental
              ? `${session.trackCount} MP3 ${session.trackCount === 1 ? 'nuevo' : 'nuevos'} · JSON ${session.totalPlaylistTracks}`
              : `${session.trackCount} ${session.trackCount === 1 ? 'pista' : 'pistas'} + JSON`}
          </span>
          <span className="opacity-50">·</span>
          <span>{formatBytes(session.totalSizeBytes)}</span>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 font-mono ${
            isExpired
              ? 'text-[var(--accent)]'
              : remainingMs <= 120_000
                ? 'text-[var(--status-warn)]'
                : 'text-[var(--status-ok)]'
          }`}
        >
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {isExpired
              ? 'Sesión caducada'
              : `Caduca en ${formatCountdownMs(remainingMs)}`}
          </span>
        </div>
      </div>

      {/* Código QR sobre fondo blanco nítido o estado caducado */}
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-4 py-5">
        {isExpired ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Este enlace QR ha caducado por seguridad (15 min)
            </p>
            <p className="max-w-xs text-xs leading-relaxed text-[var(--text-secondary)]">
              Genera un código nuevo para volver a habilitar la descarga desde tu móvil.
            </p>
            <button
              type="button"
              onClick={onRegenerate}
              className="mt-1 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-foreground)] transition-transform active:scale-[0.98]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Generar nuevo QR</span>
            </button>
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-white/15 bg-white p-3.5 shadow-sm">
              {qrDataUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={qrDataUrl}
                  alt={`Código QR para transferir ${session.playlistName}`}
                  width={232}
                  height={232}
                  className="block h-[232px] w-[232px] [image-rendering:pixelated]"
                />
              ) : (
                <div className="flex h-[232px] w-[232px] items-center justify-center text-xs text-neutral-600">
                  Generando código QR…
                </div>
              )}
            </div>
            <p className="mt-3 text-center text-xs text-[var(--text-secondary)]">
              {isIncremental
                ? `Entrega solo ${session.trackCount} MP3 ${session.trackCount === 1 ? 'nuevo' : 'nuevos'} junto con el JSON completo de ${session.totalPlaylistTracks} pistas`
                : 'Escanea con la cámara de tu móvil para descargar todos los MP3 y el JSON de Kova'}
            </p>
          </>
        )}
      </div>

      {hasMultipleIps && !isExpired && (
        <div className="space-y-1.5">
          <label
            htmlFor="share-ip-select"
            className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]"
          >
            <Wifi className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span>Dirección IP de red local</span>
          </label>
          <select
            id="share-ip-select"
            value={selectedIp}
            onChange={(event) => onSelectIp(event.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          >
            {session.ipDetails.map((item) => (
              <option key={item.address} value={item.address}>
                {item.address} — {item.interfaceName}
                {item.isVirtual ? ' (virtual)' : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {!isExpired && (
        <div className="space-y-1.5">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]">
            Enlace directo en LAN
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Enlace de descarga en red local"
              onFocus={(event) => event.currentTarget.select()}
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 font-mono text-xs text-[var(--text-primary)] outline-none"
            />
            <button
              type="button"
              onClick={onCopyUrl}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[var(--status-ok)]" aria-hidden="true" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3.5 py-3 text-xs leading-relaxed text-[var(--text-secondary)]">
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warn)]"
          aria-hidden="true"
        />
        <p>
          {noLanIpDetected
            ? 'No se detectó una IP privada LAN activa. Conecta el PC y el móvil al mismo Wi-Fi y vuelve a abrir el QR.'
            : 'Asegúrate de que el PC y el móvil estén en el mismo Wi-Fi y de haber aceptado el acceso en Redes privadas en Windows Defender.'}
        </p>
      </div>
    </div>
  );
}
