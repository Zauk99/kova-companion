'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  DownloadJob,
  QueueAction,
  QueueSnapshot,
  QueueStreamEvent,
} from '@/types/kova';
import { ChangeVideoModal } from '@/components/queue/ChangeVideoModal';
import {
  CompletedPlaylistsShareBar,
  type CompletedPlaylistEntry,
} from '@/components/queue/CompletedPlaylistsShareBar';
import { CsvDropzone } from '@/components/queue/CsvDropzone';
import { QueueControlsBar } from '@/components/queue/QueueControlsBar';
import { QueueEmptyState } from '@/components/queue/QueueEmptyState';
import { QueueJobRow } from '@/components/queue/QueueJobRow';
import { QrShareModal, type QrShareTarget } from '@/components/share/QrShareModal';

const EMPTY_SNAPSHOT: QueueSnapshot = {
  isRunning: false,
  isPaused: false,
  activeCount: 0,
  summary: {
    total: 0,
    queued: 0,
    active: 0,
    completed: 0,
    error: 0,
    paused: 0,
  },
  jobs: [],
  updatedAt: '',
};

export function QueueWorkspace() {
  const [snapshot, setSnapshot] = useState<QueueSnapshot>(EMPTY_SNAPSHOT);
  const [isConnected, setIsConnected] = useState(false);
  const [pendingAction, setPendingAction] = useState<QueueAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [videoModalJobId, setVideoModalJobId] = useState<string | null>(null);
  const [shareTarget, setShareTarget] = useState<QrShareTarget | null>(null);

  useEffect(() => {
    const eventSource = new EventSource('/api/jobs/stream');

    const handleSnapshot = (event: MessageEvent<string>): void => {
      try {
        const payload = JSON.parse(event.data) as Extract<
          QueueStreamEvent,
          { type: 'snapshot' }
        >;
        setSnapshot(payload.snapshot);
      } catch {
        // Ignorar eventos malformados puntuales.
      }
    };

    const handleJobUpdated = (event: MessageEvent<string>): void => {
      try {
        const payload = JSON.parse(event.data) as Extract<
          QueueStreamEvent,
          { type: 'job_updated' }
        >;
        setSnapshot((prev) => {
          const index = prev.jobs.findIndex((item) => item.id === payload.job.id);
          const nextJobs =
            index === -1
              ? [...prev.jobs, payload.job]
              : prev.jobs.map((item, i) => (i === index ? payload.job : item));

          return {
            isRunning: payload.isRunning,
            isPaused: payload.isPaused,
            activeCount: payload.activeCount,
            summary: payload.summary,
            jobs: nextJobs,
            updatedAt: payload.updatedAt,
          };
        });
      } catch {
        // Ignorar eventos malformados puntuales.
      }
    };

    eventSource.onopen = () => {
      setIsConnected(true);
    };

    eventSource.onerror = () => {
      setIsConnected(false);
    };

    eventSource.addEventListener('snapshot', handleSnapshot as EventListener);
    eventSource.addEventListener('job_updated', handleJobUpdated as EventListener);

    return () => {
      eventSource.removeEventListener('snapshot', handleSnapshot as EventListener);
      eventSource.removeEventListener('job_updated', handleJobUpdated as EventListener);
      eventSource.close();
    };
  }, []);

  const dispatchQueueAction = useCallback(
    async (action: QueueAction, jobId?: string): Promise<void> => {
      setPendingAction(action);
      setActionError(null);

      try {
        const response = await fetch('/api/jobs/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(jobId ? { action, jobId } : { action }),
        });

        const payload = (await response.json()) as {
          snapshot?: QueueSnapshot;
          error?: string;
        };

        if (!response.ok) {
          setActionError(
            payload.error ?? 'No se pudo aplicar la acción sobre la cola.'
          );
          return;
        }

        if (payload.snapshot) {
          setSnapshot(payload.snapshot);
        }
      } catch {
        setActionError('Error de conexión con el motor de cola local.');
      } finally {
        setPendingAction(null);
      }
    },
    []
  );

  const handleRetryJob = useCallback(
    (jobId: string): void => {
      void dispatchQueueAction('retry', jobId);
    },
    [dispatchQueueAction]
  );

  const handleControlAction = useCallback(
    (action: QueueAction): void => {
      void dispatchQueueAction(action);
    },
    [dispatchQueueAction]
  );

  const handleOpenChangeVideo = useCallback((job: DownloadJob): void => {
    setVideoModalJobId(job.id);
  }, []);

  const handleCloseChangeVideo = useCallback((): void => {
    setVideoModalJobId(null);
  }, []);

  const selectedJobForVideo =
    videoModalJobId !== null
      ? snapshot.jobs.find((item) => item.id === videoModalJobId) ?? null
      : null;

  const completedPlaylists = useMemo<CompletedPlaylistEntry[]>(() => {
    const grouped = new Map<string, CompletedPlaylistEntry>();
    for (const job of snapshot.jobs) {
      if (job.status !== 'completed' || !job.outputRelativePath) continue;
      const folder = job.outputRelativePath.split('/')[0]?.trim();
      if (!folder) continue;
      const existing = grouped.get(folder);
      if (existing) {
        existing.completedCount += 1;
      } else {
        grouped.set(folder, {
          playlistFolder: folder,
          playlistName: job.playlistName || folder,
          completedCount: 1,
        });
      }
    }
    return [...grouped.values()];
  }, [snapshot.jobs]);

  return (
    <div className="space-y-6">
      <CsvDropzone onImported={setSnapshot} />

      <QueueControlsBar
        isRunning={snapshot.isRunning}
        isPaused={snapshot.isPaused}
        isConnected={isConnected}
        pendingAction={pendingAction}
        summary={snapshot.summary}
        onAction={handleControlAction}
      />

      <CompletedPlaylistsShareBar
        playlists={completedPlaylists}
        onOpenShare={setShareTarget}
      />

      {actionError && (
        <p
          role="alert"
          className="rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--accent)]"
        >
          {actionError}
        </p>
      )}

      {snapshot.jobs.length > 0 ? (
        <section aria-labelledby="active-queue-title" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="active-queue-title"
              className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-secondary)]"
            >
              Pistas en cola
            </h2>
            <span className="font-mono text-xs text-[var(--text-secondary)]">
              {snapshot.jobs.length}{' '}
              {snapshot.jobs.length === 1 ? 'pista' : 'pistas'}
            </span>
          </div>

          <div className="space-y-2.5 [touch-action:pan-y]">
            {snapshot.jobs.map((job) => (
              <QueueJobRow
                key={job.id}
                job={job}
                onRetry={handleRetryJob}
                onChangeVideo={handleOpenChangeVideo}
              />
            ))}
          </div>
        </section>
      ) : (
        <QueueEmptyState />
      )}

      <ChangeVideoModal
        job={selectedJobForVideo}
        onClose={handleCloseChangeVideo}
        onReplaced={setSnapshot}
      />

      <QrShareModal
        target={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </div>
  );
}
