import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  CompanionSettings,
  TrackMetadata,
  YoutubeCandidate,
} from '@/types/kova';
import { checkCookiesFileExists } from '@/lib/audio/binaries';
import { extractYoutubeVideoId } from '@/lib/audio/id3';
import {
  COOKIES_FILE_PATH,
  resolveSafeDownloadPath,
  sanitizeWindowsName,
  toRelativeDownloadPath,
} from '@/lib/paths';

const SEARCH_TIMEOUT_MS = 40_000;
const DOWNLOAD_TIMEOUT_MS = 10 * 60_000;
const MAX_BASE_FILENAME_LENGTH = 150;

const DOWNLOAD_PROGRESS_REGEX = /\[download\]\s+(\d+(?:\.\d+)?)%/;
const TEMP_EXTENSIONS = [
  '.webm',
  '.m4a',
  '.part',
  '.opus',
  '.ogg',
  '.ytdl',
  '.temp',
  '.mkv',
  '.mp4',
  '.wav',
  '.flac',
];

export type { YoutubeCandidate };

export interface DownloadTrackResult {
  absoluteMp3Path: string;
  relativeMp3Path: string;
}

interface RawYtDlpThumbnail {
  url?: unknown;
}

interface RawYtDlpEntry {
  id?: unknown;
  title?: unknown;
  channel?: unknown;
  uploader?: unknown;
  webpage_url?: unknown;
  url?: unknown;
  duration?: unknown;
  thumbnail?: unknown;
  thumbnails?: unknown;
}

export function isValidYoutubeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }

    const host = parsed.hostname.toLowerCase();
    const isYoutubeHost =
      host === 'youtu.be' ||
      host.endsWith('.youtu.be') ||
      host === 'youtube.com' ||
      host.endsWith('.youtube.com');

    if (!isYoutubeHost) {
      return false;
    }

    return extractYoutubeVideoId(trimmed) !== null;
  } catch {
    return false;
  }
}

async function resolveCookiesArgs(settings: CompanionSettings): Promise<string[]> {
  if (!settings.useCookiesFile) {
    return [];
  }

  const exists = await checkCookiesFileExists();
  return exists ? ['--cookies', COOKIES_FILE_PATH] : [];
}

function parseCandidateLine(line: string): YoutubeCandidate | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('{')) {
    return null;
  }

  try {
    const parsed = JSON.parse(trimmed) as RawYtDlpEntry;
    const id = typeof parsed.id === 'string' ? parsed.id.trim() : '';
    const title =
      typeof parsed.title === 'string' && parsed.title.trim().length > 0
        ? parsed.title.trim()
        : 'Vídeo sin título';

    const rawWebpageUrl =
      typeof parsed.webpage_url === 'string' ? parsed.webpage_url.trim() : '';
    const rawUrl = typeof parsed.url === 'string' ? parsed.url.trim() : '';

    let resolvedUrl = '';
    if (rawWebpageUrl.startsWith('http')) {
      resolvedUrl = rawWebpageUrl;
    } else if (rawUrl.startsWith('http')) {
      resolvedUrl = rawUrl;
    } else if (id.length > 0) {
      resolvedUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
    }

    if (!resolvedUrl) {
      return null;
    }

    const channel =
      typeof parsed.channel === 'string' && parsed.channel.trim().length > 0
        ? parsed.channel.trim()
        : typeof parsed.uploader === 'string' && parsed.uploader.trim().length > 0
          ? parsed.uploader.trim()
          : 'Canal de YouTube';

    const durationSec =
      typeof parsed.duration === 'number' &&
      Number.isFinite(parsed.duration) &&
      parsed.duration > 0
        ? parsed.duration
        : undefined;

    let thumbnailUrl: string | undefined;
    if (typeof parsed.thumbnail === 'string' && parsed.thumbnail.startsWith('http')) {
      thumbnailUrl = parsed.thumbnail.trim();
    } else if (Array.isArray(parsed.thumbnails)) {
      const validThumbnails = (parsed.thumbnails as RawYtDlpThumbnail[]).filter(
        (thumb): thumb is { url: string } =>
          typeof thumb?.url === 'string' && thumb.url.startsWith('http')
      );
      if (validThumbnails.length > 0) {
        thumbnailUrl = validThumbnails[validThumbnails.length - 1].url.trim();
      }
    }

    if (!thumbnailUrl) {
      const videoId = extractYoutubeVideoId(resolvedUrl) ?? (id.length >= 6 ? id : null);
      if (videoId) {
        thumbnailUrl = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
      }
    }

    return {
      id: id || resolvedUrl,
      title,
      channel,
      url: resolvedUrl,
      durationSec,
      thumbnailUrl,
    };
  } catch {
    return null;
  }
}

function selectBestCandidate(
  candidates: YoutubeCandidate[],
  expectedDurationSec: number | undefined,
  toleranceSec: number
): YoutubeCandidate {
  if (expectedDurationSec === undefined || expectedDurationSec <= 0) {
    return candidates[0];
  }

  let bestInRange: YoutubeCandidate | null = null;
  let smallestDelta = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    if (candidate.durationSec === undefined) {
      continue;
    }

    const delta = Math.abs(candidate.durationSec - expectedDurationSec);
    if (delta <= toleranceSec && delta < smallestDelta) {
      smallestDelta = delta;
      bestInRange = candidate;
    }
  }

  return bestInRange ?? candidates[0];
}

function formatYtDlpError(stderr: string, code: number | null): string {
  const lines = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const errorLine =
    [...lines].reverse().find((line) => line.toLowerCase().includes('error:')) ??
    lines[lines.length - 1];

  if (!errorLine) {
    return `yt-dlp finalizó con un error inesperado (código ${String(code)}).`;
  }

  const normalized = errorLine.replace(/^ERROR:\s*/i, '');
  if (/sign in|bot|cookies|429|too many requests/i.test(normalized)) {
    return `YouTube bloqueó temporalmente la solicitud (${normalized}). Activa cookies.txt o aumenta las pausas en Ajustes.`;
  }

  return normalized;
}

/**
 * Ejecuta una búsqueda `ytsearchN:<texto>` en YouTube con `yt-dlp` (`spawn`, `shell: false`)
 * y devuelve hasta `limit` candidatos normalizados.
 */
export async function searchYoutubeCandidatesByQuery(
  rawQuery: string,
  settings: CompanionSettings,
  limit = 5
): Promise<YoutubeCandidate[]> {
  const safeLimit = Math.max(1, Math.min(10, Math.floor(limit)));
  const cleanQuery = rawQuery.replace(/\s+/g, ' ').trim();
  if (!cleanQuery) {
    throw new Error('La búsqueda de YouTube no puede estar vacía.');
  }

  const searchQuery = `ytsearch${safeLimit}:${cleanQuery}`;

  const cookiesArgs = await resolveCookiesArgs(settings);
  const args = [
    '--dump-json',
    '--flat-playlist',
    '--no-warnings',
    '--no-playlist',
    ...cookiesArgs,
    '--',
    searchQuery,
  ];

  const { stdout, stderr, exitCode } = await new Promise<{
    stdout: string;
    stderr: string;
    exitCode: number | null;
  }>((resolve, reject) => {
    let out = '';
    let err = '';
    let settled = false;

    const child = spawn('yt-dlp', args, {
      shell: false,
      windowsHide: true,
    });

    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error('Tiempo de espera agotado al buscar el vídeo en YouTube.'));
    }, SEARCH_TIMEOUT_MS);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (chunk: string) => {
      out += chunk;
    });

    child.stderr.on('data', (chunk: string) => {
      err += chunk;
    });

    child.on('error', (spawnError: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (spawnError.code === 'ENOENT') {
        reject(new Error('No se encontró "yt-dlp" en el PATH del sistema.'));
        return;
      }
      reject(new Error(`No se pudo ejecutar yt-dlp: ${spawnError.message}`));
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve({ stdout: out, stderr: err, exitCode: code });
    });
  });

  const candidates = stdout
    .split(/\r?\n/)
    .map(parseCandidateLine)
    .filter((entry): entry is YoutubeCandidate => entry !== null);

  if (candidates.length === 0) {
    if (exitCode !== 0 && stderr.trim().length > 0) {
      throw new Error(formatYtDlpError(stderr, exitCode));
    }
    throw new Error('No se encontraron resultados válidos en YouTube para esta pista.');
  }

  return candidates.slice(0, safeLimit);
}

/**
 * Devuelve hasta `limit` vídeos candidatos en YouTube (`ytsearch5:...`) para una pista.
 */
export async function searchYoutubeCandidates(
  metadata: TrackMetadata,
  settings: CompanionSettings,
  limit = 5
): Promise<YoutubeCandidate[]> {
  const primaryArtist =
    metadata.albumArtist && metadata.albumArtist !== 'Artista desconocido'
      ? metadata.albumArtist
      : metadata.artist;

  const query = `${primaryArtist} ${metadata.title} audio`
    .replace(/\s+/g, ' ')
    .trim();

  return searchYoutubeCandidatesByQuery(query, settings, limit);
}

/**
 * Busca hasta 5 candidatos en YouTube para una pista y elige el más cercano
 * dentro de la tolerancia de duración configurada (con fallback al primer válido).
 */
export async function searchYoutubeTrack(
  metadata: TrackMetadata,
  settings: CompanionSettings
): Promise<YoutubeCandidate> {
  const candidates = await searchYoutubeCandidates(metadata, settings, 5);

  return selectBestCandidate(
    candidates,
    metadata.expectedDurationSec,
    settings.durationToleranceSec
  );
}

export function buildSafeBaseFileName(metadata: TrackMetadata): string {
  const trackPrefix = String(metadata.trackNumber ?? 1).padStart(2, '0');
  const safeArtist = sanitizeWindowsName(metadata.artist, 'Artista');
  const safeTitle = sanitizeWindowsName(metadata.title, 'Pista');

  const combined = sanitizeWindowsName(
    `${trackPrefix} - ${safeArtist} - ${safeTitle}`,
    `${trackPrefix} - Pista`
  );

  if (combined.length <= MAX_BASE_FILENAME_LENGTH) {
    return combined;
  }

  return sanitizeWindowsName(
    combined.slice(0, MAX_BASE_FILENAME_LENGTH),
    `${trackPrefix} - Pista`
  );
}

function isTemporaryDownloadFile(fileName: string, baseFileName: string): boolean {
  const lower = fileName.toLowerCase();
  const targetMp3 = `${baseFileName}.mp3`.toLowerCase();

  if (lower === targetMp3) {
    return false;
  }

  if (!lower.startsWith(`${baseFileName.toLowerCase()}.`)) {
    return false;
  }

  return TEMP_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

async function cleanupTemporaryFiles(
  safePlaylistDir: string,
  playlistDirPath: string,
  baseFileName: string
): Promise<void> {
  try {
    const entries = await fs.readdir(playlistDirPath);
    const toRemove = entries.filter((entry) =>
      isTemporaryDownloadFile(entry, baseFileName)
    );

    await Promise.all(
      toRemove.map(async (entry) => {
        try {
          const safeFilePath = resolveSafeDownloadPath(safePlaylistDir, entry);
          await fs.unlink(safeFilePath);
        } catch {
          // Ignorar errores de limpieza puntual si el archivo ya fue eliminado.
        }
      })
    );
  } catch {
    // El directorio puede no existir aún si falló antes de crearse.
  }
}

/**
 * Descarga una pista desde YouTube y la convierte a MP3 320 kbps sin normalizar
 * dentro de `./downloads/<PlaylistSaneada>/<NN> - <ArtistaSaneado> - <TituloSaneado>.mp3`.
 */
export async function downloadTrackAsMp3(options: {
  videoUrl: string;
  playlistName: string;
  metadata: TrackMetadata;
  settings: CompanionSettings;
  onProgress?: (downloadPercent: number) => void;
}): Promise<DownloadTrackResult> {
  const { videoUrl, playlistName, metadata, settings, onProgress } = options;

  const safePlaylistDir = sanitizeWindowsName(playlistName, 'Playlist');
  const playlistDirPath = resolveSafeDownloadPath(safePlaylistDir);
  const baseFileName = buildSafeBaseFileName(metadata);

  const finalMp3Path = resolveSafeDownloadPath(
    safePlaylistDir,
    `${baseFileName}.mp3`
  );
  const outputTemplate = resolveSafeDownloadPath(
    safePlaylistDir,
    `${baseFileName}.%(ext)s`
  );

  await fs.mkdir(playlistDirPath, { recursive: true });
  const cookiesArgs = await resolveCookiesArgs(settings);

  // MP3 320 kbps constante sin normalización loudnorm.
  const args = [
    '--no-playlist',
    '--no-warnings',
    '--newline',
    '--progress',
    '--force-overwrites',
    '-x',
    '--audio-format',
    'mp3',
    '--audio-quality',
    '320K',
    '-o',
    outputTemplate,
    ...cookiesArgs,
    '--',
    videoUrl,
  ];

  try {
    await new Promise<void>((resolve, reject) => {
      let stderr = '';
      let stdoutBuffer = '';
      let lastReportedPercent = -1;
      let settled = false;

      const child = spawn('yt-dlp', args, {
        shell: false,
        windowsHide: true,
      });

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill();
        reject(new Error('Tiempo de espera agotado durante la descarga de audio.'));
      }, DOWNLOAD_TIMEOUT_MS);

      const handleLine = (line: string): void => {
        const match = DOWNLOAD_PROGRESS_REGEX.exec(line);
        if (match && onProgress) {
          const parsedPercent = Math.max(
            0,
            Math.min(100, Math.floor(Number(match[1])))
          );
          if (parsedPercent !== lastReportedPercent) {
            lastReportedPercent = parsedPercent;
            onProgress(parsedPercent);
          }
          return;
        }

        if (line.includes('[ExtractAudio]') && onProgress && lastReportedPercent < 99) {
          lastReportedPercent = 99;
          onProgress(99);
        }
      };

      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');

      child.stdout.on('data', (chunk: string) => {
        stdoutBuffer += chunk;
        const lines = stdoutBuffer.split(/\r?\n/);
        stdoutBuffer = lines.pop() ?? '';
        for (const line of lines) {
          handleLine(line);
        }
      });

      child.stderr.on('data', (chunk: string) => {
        stderr += chunk;
      });

      child.on('error', (spawnError: NodeJS.ErrnoException) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (spawnError.code === 'ENOENT') {
          reject(new Error('No se encontró "yt-dlp" en el PATH del sistema.'));
          return;
        }
        reject(new Error(`No se pudo iniciar yt-dlp: ${spawnError.message}`));
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);

        if (stdoutBuffer.trim().length > 0) {
          handleLine(stdoutBuffer);
        }

        if (code === 0) {
          resolve();
          return;
        }

        reject(new Error(formatYtDlpError(stderr, code)));
      });
    });

    const stat = await fs.stat(finalMp3Path).catch(() => null);
    if (!stat || !stat.isFile()) {
      throw new Error(
        `No se generó el archivo MP3 esperado (${path.basename(finalMp3Path)}). Comprueba que ffmpeg esté disponible.`
      );
    }

    return {
      absoluteMp3Path: finalMp3Path,
      relativeMp3Path: toRelativeDownloadPath(finalMp3Path),
    };
  } finally {
    await cleanupTemporaryFiles(safePlaylistDir, playlistDirPath, baseFileName);
  }
}

export interface TempMp3DownloadResult {
  absoluteTempMp3Path: string;
  cleanup: () => Promise<void>;
}

/**
 * Descarga un vídeo de YouTube a un archivo MP3 temporal (320 kbps sin normalizar)
 * dentro de la carpeta destino en `./downloads`, sin sobrescribir ningún archivo existente.
 * El llamador debe invocar `cleanup()` en `finally`.
 */
export async function downloadYoutubeUrlToTempMp3(options: {
  videoUrl: string;
  targetDirectoryAbsolute: string;
  settings: CompanionSettings;
}): Promise<TempMp3DownloadResult> {
  const { videoUrl, targetDirectoryAbsolute, settings } = options;

  const safeDirPath = resolveSafeDownloadPath(targetDirectoryAbsolute);
  const relativeDir = toRelativeDownloadPath(safeDirPath);
  const tempBaseName = `.__kova_tmp_${crypto.randomUUID().replace(/-/g, '')}`;
  const tempMp3Path = resolveSafeDownloadPath(safeDirPath, `${tempBaseName}.mp3`);
  const outputTemplate = resolveSafeDownloadPath(safeDirPath, `${tempBaseName}.%(ext)s`);

  await fs.mkdir(safeDirPath, { recursive: true });
  const cookiesArgs = await resolveCookiesArgs(settings);

  const cleanupAllForPrefix = async (): Promise<void> => {
    try {
      const entries = await fs.readdir(safeDirPath);
      const matching = entries.filter((name) =>
        name.toLowerCase().startsWith(`${tempBaseName.toLowerCase()}.`)
      );
      await Promise.all(
        matching.map(async (name) => {
          try {
            const safeEntry = resolveSafeDownloadPath(safeDirPath, name);
            await fs.unlink(safeEntry);
          } catch {
            // Ignorar si ya fue renombrado o eliminado.
          }
        })
      );
    } catch {
      // Ignorar si el directorio ya no está accesible.
    }
  };

  const args = [
    '--no-playlist',
    '--no-warnings',
    '--force-overwrites',
    '-x',
    '--audio-format',
    'mp3',
    '--audio-quality',
    '320K',
    '-o',
    outputTemplate,
    ...cookiesArgs,
    '--',
    videoUrl,
  ];

  try {
    await new Promise<void>((resolve, reject) => {
      let stderr = '';
      let settled = false;

      const child = spawn('yt-dlp', args, {
        shell: false,
        windowsHide: true,
      });

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill();
        reject(new Error('Tiempo de espera agotado durante la descarga de audio.'));
      }, DOWNLOAD_TIMEOUT_MS);

      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (chunk: string) => {
        stderr += chunk;
      });

      child.on('error', (spawnError: NodeJS.ErrnoException) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (spawnError.code === 'ENOENT') {
          reject(new Error('No se encontró "yt-dlp" en el PATH del sistema.'));
          return;
        }
        reject(new Error(`No se pudo iniciar yt-dlp: ${spawnError.message}`));
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (code === 0) {
          resolve();
          return;
        }
        reject(new Error(formatYtDlpError(stderr, code)));
      });
    });

    await cleanupTemporaryFiles(relativeDir, safeDirPath, tempBaseName);

    const stat = await fs.stat(tempMp3Path).catch(() => null);
    if (!stat || !stat.isFile()) {
      throw new Error(
        'No se generó el archivo MP3 temporal esperado. Comprueba que ffmpeg esté disponible.'
      );
    }

    return {
      absoluteTempMp3Path: tempMp3Path,
      cleanup: cleanupAllForPrefix,
    };
  } catch (error) {
    await cleanupAllForPrefix();
    throw error;
  }
}
