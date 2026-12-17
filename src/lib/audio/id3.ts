import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import NodeID3 from 'node-id3';
import type { Mp3TagData, TrackMetadata } from '@/types/kova';
import { resolveSafeDownloadPath } from '@/lib/paths';

const IMAGE_FETCH_TIMEOUT_MS = 12_000;
const FFMPEG_CROP_TIMEOUT_MS = 30_000;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB

type SupportedImageMime = 'image/jpeg' | 'image/png';

interface EncodedCoverImage {
  buffer: Buffer;
  mime: SupportedImageMime;
}

interface RawDownloadedImage {
  buffer: Buffer;
  mime: string;
}

export interface Mp3TagPatch {
  title?: string;
  artist?: string;
  albumArtist?: string;
  album?: string;
  year?: string;
  trackNumber?: number | null;
  genre?: string;
  coverDataUrl?: string;
  coverUrl?: string;
}

function detectImageMime(buffer: Buffer, contentTypeHeader?: string): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  const normalizedHeader = contentTypeHeader?.split(';')[0]?.trim().toLowerCase();
  if (
    normalizedHeader === 'image/jpeg' ||
    normalizedHeader === 'image/jpg'
  ) {
    return 'image/jpeg';
  }
  if (normalizedHeader === 'image/png' || normalizedHeader === 'image/webp') {
    return normalizedHeader;
  }

  return null;
}

function extensionFromMime(mime: string): string {
  if (mime === 'image/png') return '.png';
  if (mime === 'image/webp') return '.webp';
  return '.jpg';
}

function normalizeYear(rawYear: string | undefined): string | undefined {
  if (!rawYear) return undefined;
  const match = /(\d{4})/.exec(rawYear.trim());
  return match ? match[1] : undefined;
}

function parseTrackNumber(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const firstSegment = raw.split('/')[0]?.trim() ?? '';
  const parsed = Number.parseInt(firstSegment, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }
  return parsed;
}

export function extractYoutubeVideoId(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();

    if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
      const candidate = parsed.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
      return /^[A-Za-z0-9_-]{6,20}$/.test(candidate) ? candidate : null;
    }

    if (host.includes('youtube.com')) {
      const watchId = parsed.searchParams.get('v');
      if (watchId && /^[A-Za-z0-9_-]{6,20}$/.test(watchId)) {
        return watchId;
      }

      const pathParts = parsed.pathname.split('/').filter(Boolean);
      if (
        pathParts.length >= 2 &&
        (pathParts[0] === 'shorts' || pathParts[0] === 'embed' || pathParts[0] === 'live')
      ) {
        const candidate = pathParts[1] ?? '';
        return /^[A-Za-z0-9_-]{6,20}$/.test(candidate) ? candidate : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchRemoteImage(url: string): Promise<RawDownloadedImage | null> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url.trim());
  } catch {
    return null;
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, IMAGE_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(parsedUrl.toString(), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const declaredBytes = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredBytes) && declaredBytes > MAX_IMAGE_BYTES) {
        return null;
      }
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
      return null;
    }

    const buffer = Buffer.from(arrayBuffer);
    const mime = detectImageMime(buffer, response.headers.get('content-type') ?? undefined);
    if (!mime) {
      return null;
    }

    return { buffer, mime };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function parseCoverDataUrl(dataUrl: string): RawDownloadedImage | null {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) {
    return null;
  }

  const rawMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64Data = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Data, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    return null;
  }

  const verifiedMime = detectImageMime(buffer, rawMime);
  if (!verifiedMime) {
    return null;
  }

  return { buffer, mime: verifiedMime };
}

/**
 * Recorta una imagen en cuadrado 1:1 centrado y la escala a 1000x1000 px en JPEG
 * utilizando `ffmpeg` mediante `spawn` (`shell: false`), limpiando temporales en `finally`.
 */
export async function cropImageBufferToSquare1000(
  inputBuffer: Buffer,
  inputMime: string
): Promise<EncodedCoverImage> {
  const tempDir = path.join(os.tmpdir(), `kova-cover-${crypto.randomUUID()}`);
  const inputPath = path.join(tempDir, `input${extensionFromMime(inputMime)}`);
  const outputPath = path.join(tempDir, 'cover.jpg');

  await fs.mkdir(tempDir, { recursive: true });

  try {
    await fs.writeFile(inputPath, inputBuffer);

    const args = [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      inputPath,
      '-vf',
      'crop=min(iw\\,ih):min(iw\\,ih),scale=1000:1000:flags=lanczos',
      '-frames:v',
      '1',
      '-q:v',
      '2',
      outputPath,
    ];

    await new Promise<void>((resolve, reject) => {
      let stderr = '';
      let settled = false;

      const child = spawn('ffmpeg', args, {
        shell: false,
        windowsHide: true,
      });

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill();
        reject(new Error('Tiempo de espera agotado al recortar la carátula con ffmpeg.'));
      }, FFMPEG_CROP_TIMEOUT_MS);

      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (chunk: string) => {
        stderr += chunk;
      });

      child.on('error', (error: NodeJS.ErrnoException) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        reject(
          new Error(
            error.code === 'ENOENT'
              ? 'No se encontró "ffmpeg" en el PATH para recortar la carátula.'
              : `No se pudo ejecutar ffmpeg: ${error.message}`
          )
        );
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (code === 0) {
          resolve();
          return;
        }
        reject(
          new Error(
            stderr.trim() || `ffmpeg falló al recortar la carátula (código ${String(code)}).`
          )
        );
      });
    });

    const outputBuffer = await fs.readFile(outputPath);
    if (outputBuffer.length === 0) {
      throw new Error('ffmpeg generó una carátula vacía.');
    }

    return {
      buffer: outputBuffer,
      mime: 'image/jpeg',
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function normalizeCoverForId3(
  raw: RawDownloadedImage,
  forceSquareCrop: boolean
): Promise<EncodedCoverImage | null> {
  if (forceSquareCrop || (raw.mime !== 'image/jpeg' && raw.mime !== 'image/png')) {
    try {
      return await cropImageBufferToSquare1000(raw.buffer, raw.mime);
    } catch {
      if (raw.mime === 'image/jpeg' || raw.mime === 'image/png') {
        return { buffer: raw.buffer, mime: raw.mime };
      }
      return null;
    }
  }

  return {
    buffer: raw.buffer,
    mime: raw.mime,
  };
}

async function resolveCoverImageForTrack(options: {
  coverUrl?: string;
  youtubeUrl?: string;
  youtubeThumbnailUrl?: string;
}): Promise<EncodedCoverImage | null> {
  const { coverUrl, youtubeUrl, youtubeThumbnailUrl } = options;

  // Plan A: carátula oficial de Deezer (1000x1000) o DataURL custom.
  if (coverUrl) {
    if (coverUrl.startsWith('data:image/')) {
      const parsed = parseCoverDataUrl(coverUrl);
      if (parsed) {
        const normalized = await normalizeCoverForId3(parsed, false);
        if (normalized) return normalized;
      }
    } else if (coverUrl.startsWith('http://') || coverUrl.startsWith('https://')) {
      const downloaded = await fetchRemoteImage(coverUrl);
      if (downloaded) {
        const normalized = await normalizeCoverForId3(downloaded, false);
        if (normalized) return normalized;
      }
    }
  }

  // Plan B: miniatura de YouTube recortada a cuadrado 1:1 centrado (1000x1000) con ffmpeg.
  const fallbackUrls: string[] = [];
  if (youtubeThumbnailUrl && youtubeThumbnailUrl.startsWith('http')) {
    fallbackUrls.push(youtubeThumbnailUrl);
  }

  const videoId = extractYoutubeVideoId(youtubeUrl);
  if (videoId) {
    fallbackUrls.push(
      `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
      `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`,
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    );
  }

  const uniqueFallbackUrls = [...new Set(fallbackUrls)];
  for (const candidateUrl of uniqueFallbackUrls) {
    const downloaded = await fetchRemoteImage(candidateUrl);
    if (!downloaded) {
      continue;
    }

    const cropped = await normalizeCoverForId3(downloaded, true);
    if (cropped) {
      return cropped;
    }
  }

  return null;
}

function buildId3ImageFrame(cover: EncodedCoverImage): NonNullable<NodeID3.Tags['image']> {
  return {
    mime: cover.mime,
    type: {
      id: 3,
      name: 'front cover',
    },
    description: 'Cover',
    imageBuffer: cover.buffer,
  };
}

/**
 * Escribe etiquetas ID3v2.3 completas (texto + carátula 1:1) en un MP3 existente
 * sin recodificar el flujo de audio.
 */
export async function writeTrackId3Tags(
  absolutePath: string,
  metadata: TrackMetadata,
  options?: {
    youtubeUrl?: string;
    youtubeThumbnailUrl?: string;
  }
): Promise<{ embeddedCover: boolean }> {
  const safePath = resolveSafeDownloadPath(absolutePath);
  const cover = await resolveCoverImageForTrack({
    coverUrl: metadata.coverUrl,
    youtubeUrl: options?.youtubeUrl,
    youtubeThumbnailUrl: options?.youtubeThumbnailUrl,
  });

  const tags: NodeID3.Tags = {
    title: metadata.title.trim() || path.basename(safePath, path.extname(safePath)),
    artist: metadata.artist.trim() || 'Artista desconocido',
    performerInfo: metadata.albumArtist.trim() || metadata.artist.trim() || 'Artista desconocido',
    album: metadata.album.trim() || 'Álbum desconocido',
  };

  const normalizedYear = normalizeYear(metadata.year);
  if (normalizedYear) {
    tags.year = normalizedYear;
  }

  if (metadata.trackNumber !== undefined && Number.isFinite(metadata.trackNumber) && metadata.trackNumber > 0) {
    tags.trackNumber = String(Math.floor(metadata.trackNumber));
  }

  if (metadata.genre && metadata.genre.trim().length > 0) {
    tags.genre = metadata.genre.trim();
  }

  if (metadata.isrc && metadata.isrc.trim().length > 0) {
    tags.ISRC = metadata.isrc.trim().toUpperCase();
  }

  if (cover) {
    tags.image = buildId3ImageFrame(cover);
  }

  await NodeID3.Promise.write(tags, safePath);
  return { embeddedCover: cover !== null };
}

/**
 * Lee los metadatos ID3v2.3 actuales de un archivo MP3 dentro de `./downloads`,
 * devolviendo la carátula incrustada en formato DataURL si existe.
 */
export async function readMp3Tags(
  absolutePath: string,
  options?: { includeCover?: boolean }
): Promise<Mp3TagData> {
  const safePath = resolveSafeDownloadPath(absolutePath);
  const fallbackTitle = path.basename(safePath, path.extname(safePath));
  const includeCover = options?.includeCover ?? true;

  const tags = await NodeID3.Promise.read(
    safePath,
    includeCover ? undefined : { exclude: ['APIC'] }
  );

  let coverDataUrl: string | undefined;
  if (
    includeCover &&
    tags.image &&
    typeof tags.image === 'object' &&
    Buffer.isBuffer(tags.image.imageBuffer)
  ) {
    const detectedMime =
      detectImageMime(tags.image.imageBuffer, tags.image.mime) ?? 'image/jpeg';
    const base64 = tags.image.imageBuffer.toString('base64');
    coverDataUrl = `data:${detectedMime};base64,${base64}`;
  }

  const rawFrames = tags.raw as Record<string, unknown> | undefined;
  const rawTsrc =
    typeof rawFrames?.TSRC === 'string' && rawFrames.TSRC.trim().length > 0
      ? rawFrames.TSRC.trim()
      : undefined;
  const isrc =
    typeof tags.ISRC === 'string' && tags.ISRC.trim().length > 0
      ? tags.ISRC.trim()
      : rawTsrc;

  return {
    title: typeof tags.title === 'string' && tags.title.trim().length > 0
      ? tags.title.trim()
      : fallbackTitle,
    artist: typeof tags.artist === 'string' ? tags.artist.trim() : '',
    albumArtist: typeof tags.performerInfo === 'string' ? tags.performerInfo.trim() : '',
    album: typeof tags.album === 'string' ? tags.album.trim() : '',
    year: normalizeYear(typeof tags.year === 'string' ? tags.year : undefined) ?? '',
    trackNumber: parseTrackNumber(
      typeof tags.trackNumber === 'string' ? tags.trackNumber : undefined
    ),
    genre: typeof tags.genre === 'string' ? tags.genre.trim() : '',
    isrc,
    coverDataUrl,
  };
}

/**
 * Resuelve una carátula enviada por el usuario (DataURL o URL remota) a Buffer JPEG/PNG
 * una única vez para poder aplicarla de forma eficiente en ediciones en lote.
 */
export async function resolveUserCoverImage(options: {
  coverDataUrl?: string;
  coverUrl?: string;
}): Promise<EncodedCoverImage | null> {
  if (options.coverDataUrl && options.coverDataUrl.trim().length > 0) {
    const parsed = parseCoverDataUrl(options.coverDataUrl);
    if (!parsed) {
      throw new Error(
        'La imagen subida no es válida. Usa un archivo JPG, PNG o WebP de hasta 15 MB.'
      );
    }
    const normalized = await normalizeCoverForId3(parsed, false);
    if (!normalized) {
      throw new Error('No se pudo procesar la imagen seleccionada para incrustarla en el MP3.');
    }
    return normalized;
  }

  if (options.coverUrl && options.coverUrl.trim().length > 0) {
    const downloaded = await fetchRemoteImage(options.coverUrl);
    if (!downloaded) {
      throw new Error(
        'No se pudo descargar la portada desde la URL indicada. Comprueba que el enlace apunte a una imagen pública.'
      );
    }
    const normalized = await normalizeCoverForId3(downloaded, false);
    if (!normalized) {
      throw new Error('No se pudo convertir la imagen remota a JPEG/PNG.');
    }
    return normalized;
  }

  return null;
}

/**
 * Actualiza únicamente los campos ID3v2.3 especificados en `patch` preservando
 * el resto de frames y el flujo de audio original.
 */
export async function updateMp3Tags(
  absolutePath: string,
  patch: Mp3TagPatch,
  preResolvedCover?: EncodedCoverImage | null
): Promise<Mp3TagData> {
  const safePath = resolveSafeDownloadPath(absolutePath);
  const tagsUpdate: NodeID3.Tags = {};
  let hasChanges = false;

  if (patch.title !== undefined) {
    const cleaned = patch.title.trim();
    if (cleaned.length > 0) {
      tagsUpdate.title = cleaned;
      hasChanges = true;
    }
  }

  if (patch.artist !== undefined) {
    tagsUpdate.artist = patch.artist.trim();
    hasChanges = true;
  }

  if (patch.albumArtist !== undefined) {
    tagsUpdate.performerInfo = patch.albumArtist.trim();
    hasChanges = true;
  }

  if (patch.album !== undefined) {
    tagsUpdate.album = patch.album.trim();
    hasChanges = true;
  }

  if (patch.year !== undefined) {
    const normalizedYear = normalizeYear(patch.year);
    tagsUpdate.year = normalizedYear ?? '';
    hasChanges = true;
  }

  if (patch.trackNumber !== undefined) {
    if (patch.trackNumber === null || patch.trackNumber <= 0) {
      tagsUpdate.trackNumber = '';
    } else {
      tagsUpdate.trackNumber = String(Math.floor(patch.trackNumber));
    }
    hasChanges = true;
  }

  if (patch.genre !== undefined) {
    tagsUpdate.genre = patch.genre.trim();
    hasChanges = true;
  }

  const cover =
    preResolvedCover !== undefined
      ? preResolvedCover
      : patch.coverDataUrl || patch.coverUrl
        ? await resolveUserCoverImage({
            coverDataUrl: patch.coverDataUrl,
            coverUrl: patch.coverUrl,
          })
        : null;

  if (cover) {
    tagsUpdate.image = buildId3ImageFrame(cover);
    hasChanges = true;
  }

  if (hasChanges) {
    await NodeID3.Promise.update(tagsUpdate, safePath);
  }

  return readMp3Tags(safePath);
}

const STRING_TAG_KEYS = [
  'title',
  'artist',
  'performerInfo',
  'album',
  'year',
  'trackNumber',
  'genre',
  'partOfSet',
  'composer',
  'bpm',
  'date',
  'originalYear',
  'publisher',
  'copyright',
  'subtitle',
  'contentGroup',
  'language',
  'initialKey',
  'mood',
  'encodedBy',
  'encodingTechnology',
] as const;

type StringTagKey = (typeof STRING_TAG_KEYS)[number];

function cloneRawTagsForWrite(source: NodeID3.Tags): NodeID3.Tags {
  const cloned: NodeID3.Tags = {};

  for (const key of STRING_TAG_KEYS) {
    const value = source[key];
    if (typeof value === 'string' && value.length > 0) {
      (cloned as Record<StringTagKey, string | undefined>)[key] = value;
    }
  }

  const rawFrames = (source as { raw?: Record<string, unknown> }).raw;
  const rawTsrc =
    typeof rawFrames?.TSRC === 'string' && rawFrames.TSRC.trim().length > 0
      ? rawFrames.TSRC.trim()
      : undefined;
  const isrcValue =
    typeof source.ISRC === 'string' && source.ISRC.trim().length > 0
      ? source.ISRC.trim()
      : rawTsrc;
  if (isrcValue) {
    cloned.ISRC = isrcValue;
  }

  if (
    source.comment &&
    typeof source.comment === 'object' &&
    typeof source.comment.text === 'string'
  ) {
    cloned.comment = {
      language: source.comment.language || 'eng',
      text: source.comment.text,
    };
  }

  if (
    source.unsynchronisedLyrics &&
    typeof source.unsynchronisedLyrics === 'object' &&
    typeof source.unsynchronisedLyrics.text === 'string'
  ) {
    cloned.unsynchronisedLyrics = {
      language: source.unsynchronisedLyrics.language || 'eng',
      text: source.unsynchronisedLyrics.text,
    };
  }

  if (Array.isArray(source.userDefinedText) && source.userDefinedText.length > 0) {
    cloned.userDefinedText = source.userDefinedText
      .filter(
        (item): item is { description: string; value: string } =>
          typeof item?.description === 'string' && typeof item?.value === 'string'
      )
      .map((item) => ({ description: item.description, value: item.value }));
  }

  if (
    source.image &&
    typeof source.image === 'object' &&
    Buffer.isBuffer(source.image.imageBuffer) &&
    source.image.imageBuffer.length > 0
  ) {
    const detectedMime =
      detectImageMime(source.image.imageBuffer, source.image.mime) ??
      source.image.mime ??
      'image/jpeg';

    cloned.image = {
      mime: detectedMime,
      type: {
        id: typeof source.image.type?.id === 'number' ? source.image.type.id : 3,
        name: source.image.type?.name ?? 'front cover',
      },
      description:
        typeof source.image.description === 'string' ? source.image.description : 'Cover',
      imageBuffer: Buffer.from(source.image.imageBuffer),
    };
  }

  return cloned;
}

/**
 * Lee y clona en memoria el objeto completo de etiquetas ID3v2.3 de un MP3
 * dentro de `./downloads`, incluyendo el `Buffer` exacto de la carátula `APIC` y el `ISRC`.
 */
export async function readRawMp3Tags(absolutePath: string): Promise<NodeID3.Tags> {
  const safePath = resolveSafeDownloadPath(absolutePath);
  const rawTags = await NodeID3.Promise.read(safePath);
  return cloneRawTagsForWrite(rawTags);
}

/**
 * Reescribe un objeto completo de etiquetas ID3v2.3 (y su carátula `Buffer`)
 * sobre un archivo MP3 dentro de `./downloads` sin recodificar el audio.
 */
export async function writeRawMp3Tags(
  absolutePath: string,
  tags: NodeID3.Tags
): Promise<void> {
  const safePath = resolveSafeDownloadPath(absolutePath);
  const payload = cloneRawTagsForWrite(tags);
  if (Object.keys(payload).length === 0) {
    return;
  }
  await NodeID3.Promise.write(payload, safePath);
}
