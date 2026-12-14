import crypto from 'node:crypto';
import type {
  CompanionSettings,
  DownloadJob,
  JobStatus,
  QueueSnapshot,
  QueueStreamEvent,
  QueueSummary,
  TrackMetadata,
} from '@/types/kova';
import { resolveTrackCoverUrl } from '@/lib/audio/metadata';
import { downloadTrackAsMp3, searchYoutubeTrack } from '@/lib/audio/ytdlp';
import { DEFAULT_SETTINGS, readSettings } from '@/lib/settings';

export type QueueListener = (event: QueueStreamEvent) => void;

interface PendingDelay {
  timer: ReturnType<typeof setTimeout>;
  cancel: () => void;
}

const ACTIVE_STATUSES = new Set<JobStatus>([
  'resolving_metadata',
  'searching_youtube',
  'downloading',
  'tagging',
]);

function randomDelayBetween(minMs: number, maxMs: number): number {
  const safeMin = Math.max(0, Math.floor(minMs));
  const safeMax = Math.max(safeMin, Math.floor(maxMs));
  if (safeMax === safeMin) {
    return safeMin;
  }
  return safeMin + Math.floor(Math.random() * (safeMax - safeMin + 1));
}

function cloneJob(job: DownloadJob): DownloadJob {
  return {
    ...job,
    metadata: { ...job.metadata },
  };
}

export class JobManager {
  private jobs: DownloadJob[] = [];
  private isRunning = false;
  private isPaused = false;
  private activeWorkers = 0;
  private dispatchedInRun = 0;
  private currentSettings: CompanionSettings = { ...DEFAULT_SETTINGS };
  private listeners = new Set<QueueListener>();
  private pendingDelays = new Set<PendingDelay>();

  public subscribe(listener: QueueListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSummary(): QueueSummary {
    let queued = 0;
    let active = 0;
    let completed = 0;
    let error = 0;
    let paused = 0;

    for (const job of this.jobs) {
      if (job.status === 'queued') {
        queued += 1;
      } else if (job.status === 'completed') {
        completed += 1;
      } else if (job.status === 'error') {
        error += 1;
      } else if (job.status === 'paused') {
        paused += 1;
      } else if (ACTIVE_STATUSES.has(job.status)) {
        active += 1;
      }
    }

    return {
      total: this.jobs.length,
      queued,
      active,
      completed,
      error,
      paused,
    };
  }

  public getSnapshot(): QueueSnapshot {
    const summary = this.getSummary();
    return {
      isRunning: this.isRunning,
      isPaused: this.isPaused,
      activeCount: summary.active,
      summary,
      jobs: this.jobs.map(cloneJob),
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Añade un lote de pistas parseadas en estado `queued`.
   */
  public enqueueBatch(
    playlistName: string,
    tracks: TrackMetadata[]
  ): DownloadJob[] {
    const cleanPlaylistName = playlistName.trim() || 'Playlist de Exportify';
    const created: DownloadJob[] = tracks.map((track) => ({
      id: crypto.randomUUID(),
      playlistName: cleanPlaylistName,
      status: 'queued',
      progress: 0,
      metadata: { ...track },
    }));

    this.jobs.push(...created);
    this.emitSnapshot();

    if (this.isRunning && !this.isPaused) {
      this.pumpQueue();
    }

    return created.map(cloneJob);
  }

  /**
   * Inicia o reanuda la cola cargando los ajustes actuales desde `./data/settings.json`.
   */
  public async start(): Promise<QueueSnapshot> {
    this.currentSettings = await readSettings();
    this.isPaused = false;

    for (const job of this.jobs) {
      if (job.status === 'paused') {
        job.status = 'queued';
      }
    }

    if (!this.hasQueuedJobs() && this.getSummary().active === 0) {
      this.isRunning = false;
      this.emitSnapshot();
      return this.getSnapshot();
    }

    if (!this.isRunning) {
      this.dispatchedInRun = 0;
    }

    this.isRunning = true;
    this.emitSnapshot();
    this.pumpQueue();

    return this.getSnapshot();
  }

  /**
   * Pausa el envío de nuevas pistas sin interrumpir abruptamente las descargas ya activas.
   */
  public pause(): QueueSnapshot {
    this.isPaused = true;
    this.isRunning = false;
    this.cancelPendingDelays();
    this.emitSnapshot();
    return this.getSnapshot();
  }

  /**
   * Reintenta un trabajo individual fallido y arranca la cola automáticamente.
   */
  public async retryJob(jobId: string): Promise<QueueSnapshot> {
    const target = this.jobs.find((job) => job.id === jobId);
    if (!target) {
      throw new Error('No se encontró la pista solicitada en la cola.');
    }

    if (ACTIVE_STATUSES.has(target.status)) {
      return this.getSnapshot();
    }

    target.status = 'queued';
    target.progress = 0;
    target.errorMessage = undefined;
    target.youtubeUrl = undefined;
    target.youtubeTitle = undefined;

    this.emitJobUpdated(target);
    return this.start();
  }

  /**
   * Reintenta todas las pistas en estado `error` y arranca la cola.
   */
  public async retryAllFailed(): Promise<QueueSnapshot> {
    let resetCount = 0;
    for (const job of this.jobs) {
      if (job.status === 'error') {
        job.status = 'queued';
        job.progress = 0;
        job.errorMessage = undefined;
        job.youtubeUrl = undefined;
        job.youtubeTitle = undefined;
        resetCount += 1;
      }
    }

    if (resetCount === 0) {
      this.emitSnapshot();
      return this.getSnapshot();
    }

    return this.start();
  }

  /**
   * Elimina de la lista visible todas las pistas ya completadas.
   */
  public clearCompleted(): QueueSnapshot {
    this.jobs = this.jobs.filter((job) => job.status !== 'completed');
    this.emitSnapshot();
    return this.getSnapshot();
  }

  private hasQueuedJobs(): boolean {
    return this.jobs.some((job) => job.status === 'queued');
  }

  private takeNextQueuedJob(): DownloadJob | null {
    const next = this.jobs.find((job) => job.status === 'queued');
    if (!next) {
      return null;
    }
    next.status = 'resolving_metadata';
    next.progress = 5;
    next.errorMessage = undefined;
    return next;
  }

  private pumpQueue(): void {
    const maxConcurrency = Math.max(
      1,
      Math.min(3, this.currentSettings.maxConcurrency)
    );

    while (
      this.isRunning &&
      !this.isPaused &&
      this.activeWorkers < maxConcurrency &&
      this.hasQueuedJobs()
    ) {
      this.activeWorkers += 1;
      void this.runWorker();
    }
  }

  private async runWorker(): Promise<void> {
    try {
      while (this.isRunning && !this.isPaused) {
        const shouldWaitBeforeNext = this.dispatchedInRun > 0;
        if (shouldWaitBeforeNext) {
          const delayMs = randomDelayBetween(
            this.currentSettings.delayMinMs,
            this.currentSettings.delayMaxMs
          );
          const completedDelay = await this.waitInterruptibleDelay(delayMs);
          if (!completedDelay || !this.isRunning || this.isPaused) {
            break;
          }
        }

        const job = this.takeNextQueuedJob();
        if (!job) {
          break;
        }

        this.dispatchedInRun += 1;
        this.emitJobUpdated(job);

        await this.processJob(job, this.currentSettings);
      }
    } finally {
      this.activeWorkers = Math.max(0, this.activeWorkers - 1);

      if (this.activeWorkers === 0) {
        if (!this.hasQueuedJobs() || this.isPaused) {
          this.isRunning = false;
        }
        this.emitSnapshot();
      }
    }
  }

  private async processJob(
    job: DownloadJob,
    settings: CompanionSettings
  ): Promise<void> {
    try {
      // 1. Resolución de carátula 1000x1000 por ISRC o texto en Deezer (no bloqueante)
      const coverUrl = await resolveTrackCoverUrl(job.metadata);
      if (coverUrl) {
        job.metadata.coverUrl = coverUrl;
      }

      // 2. Búsqueda del mejor candidato en YouTube dentro de la tolerancia de duración
      job.status = 'searching_youtube';
      job.progress = 15;
      this.emitJobUpdated(job);

      const candidate = await searchYoutubeTrack(job.metadata, settings);
      job.youtubeUrl = candidate.url;
      job.youtubeTitle = candidate.title;

      // 3. Descarga y conversión a MP3 320 kbps sin normalizar
      job.status = 'downloading';
      job.progress = 20;
      this.emitJobUpdated(job);

      const downloadResult = await downloadTrackAsMp3({
        videoUrl: candidate.url,
        playlistName: job.playlistName,
        metadata: job.metadata,
        settings,
        onProgress: (downloadPercent) => {
          // Mapea el 0..100% de yt-dlp al rango 20..95% del trabajo
          const mapped = Math.min(95, 20 + Math.round((downloadPercent / 100) * 75));
          if (mapped !== job.progress) {
            job.progress = mapped;
            this.emitJobUpdated(job);
          }
        },
      });

      job.outputRelativePath = downloadResult.relativeMp3Path;

      // 4. Punto de extensión limpio para Fase 2 (tagging ID3v2.3 + ffprobe)
      await this.runPostDownloadStage(job, downloadResult.absoluteMp3Path);

      job.status = 'completed';
      job.progress = 100;
      job.errorMessage = undefined;
      this.emitJobUpdated(job);
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message.trim()
          : 'Error desconocido al procesar esta canción.';

      job.status = 'error';
      job.errorMessage = message;
      this.emitJobUpdated(job);
    }
  }

  /**
   * Hook reservado para Fase 2: aquí se integrará el estado `tagging`
   * (incrustación ID3v2.3 con `node-id3`, recorte 1:1 y lectura de duración con `ffprobe`).
   */
  private async runPostDownloadStage(
    _job: DownloadJob,
    _absoluteMp3Path: string
  ): Promise<void> {
    void _job;
    void _absoluteMp3Path;
  }

  private waitInterruptibleDelay(ms: number): Promise<boolean> {
    if (ms <= 0) {
      return Promise.resolve(true);
    }

    return new Promise((resolve) => {
      let settled = false;

      const entry: PendingDelay = {
        timer: setTimeout(() => {
          if (settled) return;
          settled = true;
          this.pendingDelays.delete(entry);
          resolve(true);
        }, ms),
        cancel: () => {
          if (settled) return;
          settled = true;
          clearTimeout(entry.timer);
          this.pendingDelays.delete(entry);
          resolve(false);
        },
      };

      this.pendingDelays.add(entry);
    });
  }

  private cancelPendingDelays(): void {
    const entries = [...this.pendingDelays];
    for (const entry of entries) {
      entry.cancel();
    }
  }

  private emitSnapshot(): void {
    const event: QueueStreamEvent = {
      type: 'snapshot',
      snapshot: this.getSnapshot(),
    };
    this.broadcast(event);
  }

  private emitJobUpdated(job: DownloadJob): void {
    const summary = this.getSummary();
    const event: QueueStreamEvent = {
      type: 'job_updated',
      job: cloneJob(job),
      isRunning: this.isRunning,
      isPaused: this.isPaused,
      activeCount: summary.active,
      summary,
      updatedAt: new Date().toISOString(),
    };
    this.broadcast(event);
  }

  private broadcast(event: QueueStreamEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        this.listeners.delete(listener);
      }
    }
  }
}

declare global {
  var __kovaJobManager: JobManager | undefined;
}

export function getJobManager(): JobManager {
  if (!globalThis.__kovaJobManager) {
    globalThis.__kovaJobManager = new JobManager();
  }
  return globalThis.__kovaJobManager;
}
