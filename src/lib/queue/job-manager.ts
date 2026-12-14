import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import type {
  CompanionSettings,
  DownloadJob,
  DuplicateMatch,
  JobStatus,
  QueueSnapshot,
  QueueStreamEvent,
  QueueSummary,
  TrackMetadata,
} from '@/types/kova';
import { writeTrackId3Tags } from '@/lib/audio/id3';
import { resolveTrackCoverUrl } from '@/lib/audio/metadata';
import { probeAudioDurationSec } from '@/lib/audio/probe';
import {
  buildSafeBaseFileName,
  downloadTrackAsMp3,
  isValidYoutubeUrl,
  searchYoutubeTrack,
} from '@/lib/audio/ytdlp';
import { upsertLibraryIndexEntry } from '@/lib/library/scanner';
import {
  resolveSafeDownloadPath,
  sanitizeWindowsName,
  toRelativeDownloadPath,
} from '@/lib/paths';
import { DEFAULT_SETTINGS, readSettings } from '@/lib/settings';

export type QueueListener = (event: QueueStreamEvent) => void;

export interface EnqueueJobInput {
  metadata: TrackMetadata;
  status?: 'queued' | 'skipped';
  progress?: number;
  outputRelativePath?: string;
  duplicateMatch?: DuplicateMatch;
  reusedFromLibrary?: boolean;
  isNewInBatch?: boolean;
}

export interface EnqueueBatchOptions {
  replaceExistingPlaylistJobs?: boolean;
}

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
    duplicateMatch: job.duplicateMatch ? { ...job.duplicateMatch } : undefined,
  };
}

export class JobManager {
  private jobs: DownloadJob[] = [];
  private isRunning = false;
  private isPaused = false;
  private activeWorkers = 0;
  private youtubeDispatchedInRun = 0;
  private currentSettings: CompanionSettings = { ...DEFAULT_SETTINGS };
  private listeners = new Set<QueueListener>();
  private pendingDelays = new Set<PendingDelay>();
  private manualYoutubeJobIds = new Set<string>();
  private forceYoutubeJobIds = new Set<string>();

  public getJobById(jobId: string): DownloadJob | null {
    const found = this.jobs.find((job) => job.id === jobId);
    return found ? cloneJob(found) : null;
  }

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
    let skipped = 0;
    let error = 0;
    let paused = 0;

    for (const job of this.jobs) {
      if (job.status === 'queued') {
        queued += 1;
      } else if (job.status === 'completed') {
        completed += 1;
      } else if (job.status === 'skipped') {
        skipped += 1;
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
      skipped,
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
   * Añade un lote de pistas parseadas (o ya clasificadas frente a la biblioteca local).
   */
  public enqueueBatch(
    playlistName: string,
    items: TrackMetadata[] | EnqueueJobInput[],
    options?: EnqueueBatchOptions
  ): DownloadJob[] {
    const cleanPlaylistName = playlistName.trim() || 'Playlist de Exportify';
    const targetFolderKey = sanitizeWindowsName(cleanPlaylistName, 'Playlist').toLowerCase();

    if (options?.replaceExistingPlaylistJobs) {
      this.jobs = this.jobs.filter((existing) => {
        const existingFolderKey = sanitizeWindowsName(
          existing.playlistName,
          'Playlist'
        ).toLowerCase();
        if (existingFolderKey !== targetFolderKey) {
          return true;
        }
        return ACTIVE_STATUSES.has(existing.status);
      });
    } else {
      for (const existing of this.jobs) {
        const existingFolderKey = sanitizeWindowsName(
          existing.playlistName,
          'Playlist'
        ).toLowerCase();
        if (existingFolderKey === targetFolderKey) {
          existing.isNewInBatch = false;
        }
      }
    }

    const created: DownloadJob[] = items.map((entry) => {
      const normalized: EnqueueJobInput =
        'metadata' in entry
          ? entry
          : {
              metadata: entry,
              status: 'queued',
              progress: 0,
              isNewInBatch: true,
            };

      const initialStatus = normalized.status ?? 'queued';
      return {
        id: crypto.randomUUID(),
        playlistName: cleanPlaylistName,
        status: initialStatus,
        progress: normalized.progress ?? (initialStatus === 'skipped' ? 100 : 0),
        metadata: { ...normalized.metadata },
        outputRelativePath: normalized.outputRelativePath,
        duplicateMatch: normalized.duplicateMatch
          ? { ...normalized.duplicateMatch }
          : undefined,
        reusedFromLibrary: normalized.reusedFromLibrary,
        isNewInBatch: normalized.isNewInBatch ?? initialStatus !== 'skipped',
      };
    });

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
      this.youtubeDispatchedInRun = 0;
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
    target.youtubeThumbnailUrl = undefined;
    this.manualYoutubeJobIds.delete(target.id);

    this.emitJobUpdated(target);
    return this.start();
  }

  /**
   * Reemplaza el vídeo de YouTube asociado a una pista (desde la lista de candidatos o URL pegada),
   * re-descarga el MP3 320k sustituyendo el anterior y vuelve a aplicar el etiquetado ID3v2.3.
   */
  public async replaceJobVideo(options: {
    jobId: string;
    youtubeUrl: string;
    youtubeTitle?: string;
    youtubeThumbnailUrl?: string;
  }): Promise<QueueSnapshot> {
    const target = this.jobs.find((job) => job.id === options.jobId);
    if (!target) {
      throw new Error('No se encontró la pista solicitada en la cola.');
    }

    if (ACTIVE_STATUSES.has(target.status)) {
      throw new Error(
        'Esta pista se está procesando ahora mismo. Espera a que termine antes de cambiar el vídeo.'
      );
    }

    const cleanUrl = options.youtubeUrl.trim();
    if (!isValidYoutubeUrl(cleanUrl)) {
      throw new Error(
        'La URL proporcionada no parece ser un vídeo válido de YouTube.'
      );
    }

    target.status = 'queued';
    target.progress = 0;
    target.errorMessage = undefined;
    target.youtubeUrl = cleanUrl;
    target.youtubeTitle = options.youtubeTitle?.trim() || undefined;
    target.youtubeThumbnailUrl = options.youtubeThumbnailUrl?.trim() || undefined;
    target.duplicateMatch = undefined;
    target.reusedFromLibrary = false;
    target.isNewInBatch = true;
    this.manualYoutubeJobIds.add(target.id);
    this.forceYoutubeJobIds.add(target.id);

    this.emitJobUpdated(target);
    return this.start();
  }

  /**
   * Fuerza la descarga desde YouTube de cualquier pista marcada como `skipped` (o ya existente),
   * sobrescribiendo la pista en la carpeta de la playlist y actualizando el índice local.
   */
  public async forceRedownloadJob(jobId: string): Promise<QueueSnapshot> {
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
    target.duplicateMatch = undefined;
    target.reusedFromLibrary = false;
    target.isNewInBatch = true;
    target.youtubeUrl = undefined;
    target.youtubeTitle = undefined;
    target.youtubeThumbnailUrl = undefined;
    this.manualYoutubeJobIds.delete(target.id);
    this.forceYoutubeJobIds.add(target.id);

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
        job.youtubeThumbnailUrl = undefined;
        this.manualYoutubeJobIds.delete(job.id);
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

  private isLocalReuseJob(job: DownloadJob): boolean {
    return (
      job.duplicateMatch?.kind === 'other_playlist' &&
      !this.manualYoutubeJobIds.has(job.id) &&
      !this.forceYoutubeJobIds.has(job.id)
    );
  }

  private async runWorker(): Promise<void> {
    try {
      while (this.isRunning && !this.isPaused) {
        const job = this.takeNextQueuedJob();
        if (!job) {
          break;
        }

        const localReuse = this.isLocalReuseJob(job);
        if (!localReuse && this.youtubeDispatchedInRun > 0) {
          const delayMs = randomDelayBetween(
            this.currentSettings.delayMinMs,
            this.currentSettings.delayMaxMs
          );
          const completedDelay = await this.waitInterruptibleDelay(delayMs);
          if (!completedDelay || !this.isRunning || this.isPaused) {
            job.status = 'queued';
            job.progress = 0;
            this.emitJobUpdated(job);
            break;
          }
        }

        if (!localReuse) {
          this.youtubeDispatchedInRun += 1;
        }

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

  private async tryReuseFromOtherPlaylist(job: DownloadJob): Promise<boolean> {
    if (!this.isLocalReuseJob(job) || !job.duplicateMatch) {
      return false;
    }

    const sourcePath = resolveSafeDownloadPath(job.duplicateMatch.existingRelativePath);
    const sourceStat = await fs.stat(sourcePath).catch(() => null);
    if (!sourceStat || !sourceStat.isFile()) {
      // El archivo origen ya no existe en disco; se continuará con descarga normal.
      job.duplicateMatch = undefined;
      return false;
    }

    job.status = 'tagging';
    job.progress = 60;
    this.emitJobUpdated(job);

    const safePlaylistDir = sanitizeWindowsName(job.playlistName, 'Playlist');
    const playlistDirPath = resolveSafeDownloadPath(safePlaylistDir);
    await fs.mkdir(playlistDirPath, { recursive: true });

    const baseFileName = buildSafeBaseFileName(job.metadata);
    const destPath = resolveSafeDownloadPath(safePlaylistDir, `${baseFileName}.mp3`);

    if (sourcePath.toLowerCase() !== destPath.toLowerCase()) {
      await fs.copyFile(sourcePath, destPath);
    }

    const measuredDuration = await probeAudioDurationSec(destPath).catch(() => 0);
    if (measuredDuration > 0) {
      job.actualDurationSec = measuredDuration;
    }

    await upsertLibraryIndexEntry(destPath).catch(() => undefined);

    job.outputRelativePath = toRelativeDownloadPath(destPath);
    job.reusedFromLibrary = true;
    job.isNewInBatch = true;
    job.status = 'completed';
    job.progress = 100;
    job.errorMessage = undefined;
    this.emitJobUpdated(job);
    return true;
  }

  private async processJob(
    job: DownloadJob,
    settings: CompanionSettings
  ): Promise<void> {
    try {
      // 0. Reutilización local desde otra playlist (cero llamadas a yt-dlp)
      const reused = await this.tryReuseFromOtherPlaylist(job);
      if (reused) {
        return;
      }

      // 1. Resolución de carátula 1000x1000 por ISRC o texto en Deezer (no bloqueante)
      const coverUrl = await resolveTrackCoverUrl(job.metadata);
      if (coverUrl) {
        job.metadata.coverUrl = coverUrl;
      }

      // 2. Búsqueda del mejor candidato en YouTube (o uso directo si el usuario eligió vídeo)
      const useManualYoutubeUrl =
        this.manualYoutubeJobIds.has(job.id) && Boolean(job.youtubeUrl);
      this.manualYoutubeJobIds.delete(job.id);
      this.forceYoutubeJobIds.delete(job.id);

      let targetVideoUrl: string;
      if (useManualYoutubeUrl && job.youtubeUrl) {
        targetVideoUrl = job.youtubeUrl;
      } else {
        job.status = 'searching_youtube';
        job.progress = 15;
        this.emitJobUpdated(job);

        const candidate = await searchYoutubeTrack(job.metadata, settings);
        targetVideoUrl = candidate.url;
        job.youtubeUrl = candidate.url;
        job.youtubeTitle = candidate.title;
        job.youtubeThumbnailUrl = candidate.thumbnailUrl;
      }

      // 3. Descarga y conversión a MP3 320 kbps sin normalizar
      job.status = 'downloading';
      job.progress = 20;
      this.emitJobUpdated(job);

      const downloadResult = await downloadTrackAsMp3({
        videoUrl: targetVideoUrl,
        playlistName: job.playlistName,
        metadata: job.metadata,
        settings,
        onProgress: (downloadPercent) => {
          // Mapea el 0..100% de yt-dlp al rango 20..92% del trabajo
          const mapped = Math.min(92, 20 + Math.round((downloadPercent / 100) * 72));
          if (mapped !== job.progress) {
            job.progress = mapped;
            this.emitJobUpdated(job);
          }
        },
      });

      job.outputRelativePath = downloadResult.relativeMp3Path;

      // 4. Etiquetado ID3v2.3 sin recodificar + carátula 1:1 (Deezer o recorte ffmpeg)
      await this.runPostDownloadStage(job, downloadResult.absoluteMp3Path);

      // 5. Actualiza el índice local de biblioteca con el nuevo MP3 etiquetado
      await upsertLibraryIndexEntry(downloadResult.absoluteMp3Path).catch(() => undefined);

      job.reusedFromLibrary = false;
      job.isNewInBatch = true;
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
   * Fase 2: incrusta metadatos ID3v2.3 y carátula cuadrada 1:1 (Deezer o recorte ffmpeg)
   * sin recodificar el audio.
   */
  private async runPostDownloadStage(
    job: DownloadJob,
    absoluteMp3Path: string
  ): Promise<void> {
    job.status = 'tagging';
    job.progress = 96;
    this.emitJobUpdated(job);

    await writeTrackId3Tags(absoluteMp3Path, job.metadata, {
      youtubeUrl: job.youtubeUrl,
      youtubeThumbnailUrl: job.youtubeThumbnailUrl,
    });

    const measuredDuration = await probeAudioDurationSec(absoluteMp3Path);
    if (measuredDuration > 0) {
      job.actualDurationSec = measuredDuration;
    }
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
