'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type {
  CreateShareSessionResponse,
  ShareExportMode,
} from '@/types/kova';

export interface QrShareTarget {
  playlistFolder: string;
  playlistName?: string;
  initialMode?: ShareExportMode;
  incrementalFiles?: string[];
}

function revokeTokenInBackground(token: string): void {
  void fetch(`/api/share/${encodeURIComponent(token)}`, {
    method: 'DELETE',
    keepalive: true,
  }).catch(() => undefined);
}

export function useQrShareSession(target: QrShareTarget) {
  const incrementalFiles = useMemo(
    () => target.incrementalFiles ?? [],
    [target.incrementalFiles]
  );
  const canToggleIncremental = incrementalFiles.length > 0;
  const resolvedInitialMode: ShareExportMode =
    target.initialMode === 'incremental' && canToggleIncremental
      ? 'incremental'
      : 'full';

  const [exportMode, setExportModeState] =
    useState<ShareExportMode>(resolvedInitialMode);
  const [session, setSession] = useState<CreateShareSessionResponse | null>(null);
  const [selectedIp, setSelectedIp] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copied, setCopied] = useState(false);
  const [nonce, setNonce] = useState(0);

  const activeTokenRef = useRef<string | null>(null);
  const targetFolder = target.playlistFolder;
  const targetName = target.playlistName;

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const createSession = async (): Promise<void> => {
      if (activeTokenRef.current) {
        revokeTokenInBackground(activeTokenRef.current);
        activeTokenRef.current = null;
      }

      try {
        const response = await fetch('/api/share/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playlistFolder: targetFolder,
            playlistName: targetName,
            exportMode,
            selectedFiles:
              exportMode === 'incremental' ? incrementalFiles : undefined,
          }),
          signal: controller.signal,
        });

        const payload = (await response.json()) as CreateShareSessionResponse & {
          error?: string;
        };

        if (cancelled) {
          if (response.ok && payload.token) {
            revokeTokenInBackground(payload.token);
          }
          return;
        }

        if (!response.ok) {
          setErrorMessage(
            payload.error ?? 'No se pudo generar la sesión de envío por QR.'
          );
          return;
        }

        activeTokenRef.current = payload.token;
        setSession(payload);
        setSelectedIp((prev) =>
          prev && payload.ips.includes(prev)
            ? prev
            : payload.ips[0] ??
              (typeof window !== 'undefined' ? window.location.hostname : 'localhost')
        );
        setNowMs(Date.now());
      } catch (error) {
        if (
          cancelled ||
          (error instanceof DOMException && error.name === 'AbortError')
        ) {
          return;
        }
        setErrorMessage('Error de conexión al crear la sesión de envío local.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void createSession();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [targetFolder, targetName, exportMode, incrementalFiles, nonce]);

  useEffect(() => {
    return () => {
      if (activeTokenRef.current) {
        revokeTokenInBackground(activeTokenRef.current);
        activeTokenRef.current = null;
      }
    };
  }, []);

  const shareUrl = useMemo(() => {
    if (!session) return '';
    const protocol =
      typeof window !== 'undefined' && window.location.protocol === 'https:'
        ? 'https:'
        : 'http:';
    const host = selectedIp || session.ips[0] || 'localhost';
    const portSuffix =
      (protocol === 'http:' && session.port === 80) ||
      (protocol === 'https:' && session.port === 443)
        ? ''
        : `:${session.port}`;
    return `${protocol}//${host}${portSuffix}/share/${encodeURIComponent(session.token)}`;
  }, [session, selectedIp]);

  useEffect(() => {
    if (!shareUrl) return;

    let cancelled = false;
    void QRCode.toDataURL(shareUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0B0A0B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  useEffect(() => {
    if (!session) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session]);

  const revokeActiveSession = useCallback((): void => {
    if (activeTokenRef.current) {
      revokeTokenInBackground(activeTokenRef.current);
      activeTokenRef.current = null;
    }
  }, []);

  const copyShareUrl = useCallback((): void => {
    if (!shareUrl) return;
    void navigator.clipboard
      ?.writeText(shareUrl)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => undefined);
  }, [shareUrl]);

  const regenerate = useCallback((): void => {
    setIsLoading(true);
    setErrorMessage(null);
    setSession(null);
    setQrDataUrl(null);
    setCopied(false);
    setNonce((n) => n + 1);
  }, []);

  const setExportMode = useCallback(
    (nextMode: ShareExportMode): void => {
      if (nextMode === exportMode) return;
      if (nextMode === 'incremental' && !canToggleIncremental) return;
      setIsLoading(true);
      setErrorMessage(null);
      setSession(null);
      setQrDataUrl(null);
      setCopied(false);
      setExportModeState(nextMode);
    },
    [exportMode, canToggleIncremental]
  );

  const remainingMs = session ? Math.max(0, session.expiresAt - nowMs) : 0;
  const isExpired = Boolean(session && remainingMs <= 0);

  return {
    session,
    exportMode,
    setExportMode,
    canToggleIncremental,
    incrementalFilesCount: incrementalFiles.length,
    selectedIp,
    setSelectedIp,
    shareUrl,
    qrDataUrl: shareUrl ? qrDataUrl : null,
    isLoading,
    errorMessage,
    remainingMs,
    isExpired,
    copied,
    copyShareUrl,
    regenerate,
    revokeActiveSession,
  };
}
