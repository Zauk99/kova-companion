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
import {
  QueueFilterTabs,
  type QueueFilterCounts,
  type QueueFilterKey,
} from '@/components/queue/QueueFilterTabs';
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
    skipped: 0,
    error: 0,
    paused: 0,
  },
  jobs: [],
  updatedAt: '',
};

function isNewJob(job: DownloadJob): boolean {
  return job.status !== 'skipped' && job.isNewInBatch !== false;
}

function isPendingJob(job: DownloadJob): boolean {
  return (
    job.status === 'queued' ||
    job.status === 'paused' ||
    job.status === 'resolving_metadata' ||
    job.status === 'searching_youtube' ||
    job.status === 'downloading' ||
    job.status === 'tagging'
  );
}

export function QueueWorkspace() {
  const [snapshot, setSnapshot] = useState<QueueSnapshot>(EMPTY_SNAPSHOT);
  const [isConnected, setIsConnected] = useState(false);
  const [pendingAction, setPendingAction] = useState<QueueAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [videoModalJobId, setVideoModalJobId] = useState<string | null>(null);
  const [shareTarget, setShareTarget] = useState<QrShareTarget | null>(null);
  const [activeFilter, setActiveFilter] = useState<QueueFilterKey>('all');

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

    eventSource.onopen = () => setIsConnected(true);
    eventSource.onerror = () => setIsConnected(false);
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

  const handleForceRedownload = useCallback(
    (jobId: string): void => {
      void dispatchQueueAction('force_redownload', jobId);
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

  const filterCounts = useMemo<QueueFilterCounts>(() => {
    let newCount = 0;
    let skippedCount = 0;
    let errorCount = 0;
    for (const job of snapshot.jobs) {
      if (isNewJob(job)) newCount += 1;
      if (job.status === 'skipped') skippedCount += 1;
      if (job.status === 'error') errorCount += 1;
    }
    return {
      all: snapshot.jobs.length,
      new: newCount,
      skipped: skippedCount,
      error: errorCount,
    };
  }, [snapshot.jobs]);

  const filteredJobs = useMemo(() => {
    switch (activeFilter) {
      case 'new':
        return snapshot.jobs.filter(isNewJob);
      case 'skipped':
        return snapshot.jobs.filter((job) => job.status === 'skipped');
      case 'error':
        return snapshot.jobs.filter((job) => job.status === 'error');
      default:
        return snapshot.jobs;
    }
  }, [snapshot.jobs, activeFilter]);

  const completedPlaylists = useMemo<CompletedPlaylistEntry[]>(() => {
    const grouped = new Map<string, CompletedPlaylistEntry>();
    const pendingByPlaylistName = new Set<string>();

    for (const job of snapshot.jobs) {
      if (isPendingJob(job)) {
        pendingByPlaylistName.add(job.playlistName.trim().toLowerCase());
      }
    }

    for (const job of snapshot.jobs) {
      if (
        (job.status !== 'completed' && job.status !== 'skipped') ||
        !job.outputRelativePath
      ) {
        continue;
      }
      const parts = job.outputRelativePath.split('/');
      const folder = parts[0]?.trim();
      const fileName = parts[parts.length - 1]?.trim();
      if (!folder || !fileName) continue;

      let entry = grouped.get(folder);
      if (!entry) {
        entry = {
          playlistFolder: folder,
          playlistName: job.playlistName || folder,
          completedCount: 0,
          skippedCount: 0,
          newBatchFiles: [],
          hasPendingJobs:
            pendingByPlaylistName.has((job.playlistName || folder).trim().toLowerCase()) ||
            pendingByPlaylistName.has(folder.toLowerCase()),
        };
        grouped.set(folder, entry);
      }

      if (job.status === 'completed') {
        entry.completedCount += 1;
        if (job.isNewInBatch && !entry.newBatchFiles.includes(fileName)) {
          entry.newBatchFiles.push(fileName);
        }
      } else if (job.status === 'skipped') {
        entry.skippedCount += 1;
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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <h2
                id="active-queue-title"
                className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-secondary)]"
              >
                Pistas en cola
              </h2>
              <span className="font-mono text-xs text-[var(--text-secondary)]">
                {filteredJobs.length} de {snapshot.jobs.length}
              </span>
            </div>

            <QueueFilterTabs
              activeFilter={activeFilter}
              counts={filterCounts}
              onChangeFilter={setActiveFilter}
            />
          </div>

          {filteredJobs.length > 0 ? (
            <div className="space-y-2.5 [touch-action:pan-y]">
              {filteredJobs.map((job) => (
                <QueueJobRow
                  key={job.id}
                  job={job}
                  onRetry={handleRetryJob}
                  onForceRedownload={handleForceRedownload}
                  onChangeVideo={handleOpenChangeVideo}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-secondary)]">
              No hay pistas que coincidan con el filtro seleccionado.
            </div>
          )}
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
