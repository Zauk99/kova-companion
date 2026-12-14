export type JobStatus =
  | 'queued'
  | 'resolving_metadata'
  | 'searching_youtube'
  | 'downloading'
  | 'tagging'
  | 'completed'
  | 'error'
  | 'paused';

export interface SystemBinaryStatus {
  name: 'yt-dlp' | 'ffmpeg' | 'ffprobe';
  available: boolean;
  version?: string;
  error?: string;
}

export interface SystemHealthResponse {
  binaries: SystemBinaryStatus[];
  cookiesFileExists: boolean;
  allAvailable: boolean;
  checkedAt: string;
}

export interface CompanionSettings {
  maxConcurrency: number; // 1 a 3 (por defecto 2)
  delayMinMs: number; // Pausa mínima entre pistas (por defecto 1500 ms)
  delayMaxMs: number; // Pausa máxima entre pistas (por defecto 3500 ms)
  useCookiesFile: boolean; // Usa ./cookies.txt si existe
  durationToleranceSec: number; // Tolerancia contra Duration (ms) del CSV (por defecto 15)
}

export interface TrackMetadata {
  title: string;
  artist: string; // Artistas separados por ", " (ej: "Kanye West, Dwele")
  albumArtist: string; // Primer artista principal
  album: string;
  year?: string; // 4 dígitos (YYYY)
  trackNumber?: number;
  genre?: string;
  isrc?: string;
  expectedDurationSec?: number; // Desde Duration (ms) / 1000
  coverUrl?: string; // URL 1000x1000 (Deezer) o DataURL custom
}

export interface DownloadJob {
  id: string;
  playlistName: string;
  status: JobStatus;
  progress: number; // 0..100
  metadata: TrackMetadata;
  youtubeUrl?: string;
  youtubeTitle?: string;
  youtubeThumbnailUrl?: string;
  outputRelativePath?: string; // Relativo a ./downloads
  actualDurationSec?: number; // Medido por ffprobe tras generar el MP3
  errorMessage?: string;
}

export interface YoutubeCandidate {
  id: string;
  title: string;
  channel: string;
  url: string;
  durationSec?: number;
  thumbnailUrl?: string;
}

export type QueueAction =
  | 'start'
  | 'pause'
  | 'retry'
  | 'retry_all'
  | 'clear_completed'
  | 'replace_video';

export interface Mp3TagData {
  title: string;
  artist: string;
  albumArtist: string;
  album: string;
  year: string;
  trackNumber?: number;
  genre: string;
  coverDataUrl?: string;
}

export interface LibraryPlaylistSummary {
  name: string;
  trackCount: number;
}

export interface LibraryTrackItem {
  relativePath: string;
  fileName: string;
  playlistName: string;
  sizeBytes: number;
  updatedAt: string;
  tags: Mp3TagData;
}

export interface DeezerCoverSuggestion {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
}

export interface LibraryTagsUpdateRequest {
  relativePaths: string[];
  tags: {
    title?: string;
    artist?: string;
    albumArtist?: string;
    album?: string;
    year?: string;
    trackNumber?: number | null;
    genre?: string;
    coverDataUrl?: string;
    coverUrl?: string;
  };
}

export interface QueueSummary {
  total: number;
  queued: number;
  active: number;
  completed: number;
  error: number;
  paused: number;
}

export interface QueueSnapshot {
  isRunning: boolean;
  isPaused: boolean;
  activeCount: number;
  summary: QueueSummary;
  jobs: DownloadJob[];
  updatedAt: string;
}

export type QueueStreamEvent =
  | {
      type: 'snapshot';
      snapshot: QueueSnapshot;
    }
  | {
      type: 'job_updated';
      job: DownloadJob;
      isRunning: boolean;
      isPaused: boolean;
      activeCount: number;
      summary: QueueSummary;
      updatedAt: string;
    };

// Esquema exacto compatible con el importador de Kova
export interface KovaTrackExport {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // Segundos reales con decimales (ffprobe)
}

export interface KovaPlaylistExport {
  id: string;
  name: string;
  createdAt: number;
  tracks: KovaTrackExport[];
}

export interface KovaBackupExport {
  schemaVersion: 1;
  app: 'kova';
  exportedAt: string; // ISO-8601
  favorites: [];
  playlists: KovaPlaylistExport[];
}

export interface LocalNetworkIpInfo {
  address: string;
  interfaceName: string;
  isVirtual: boolean;
}

export interface ShareSessionInfo {
  token: string;
  playlistFolder: string;
  playlistName: string;
  createdAt: number;
  expiresAt: number;
}

export interface CreateShareSessionResponse {
  token: string;
  expiresAt: number;
  ips: string[];
  ipDetails: LocalNetworkIpInfo[];
  port: number;
  trackCount: number;
  totalSizeBytes: number;
  playlistFolder: string;
  playlistName: string;
}

export interface ShareTrackSummary {
  fileName: string;
  title: string;
  artist: string;
  sizeBytes: number;
}
