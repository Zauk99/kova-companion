import type { DeezerCoverSuggestion, TrackMetadata } from '@/types/kova';

const DEEZER_API_BASE = 'https://api.deezer.com';
const DEEZER_TIMEOUT_MS = 8_000;

interface DeezerAlbumPayload {
  id?: unknown;
  title?: unknown;
  cover_xl?: unknown;
  cover_big?: unknown;
}

interface DeezerArtistPayload {
  name?: unknown;
}

interface DeezerTrackPayload {
  id?: unknown;
  title?: unknown;
  artist?: DeezerArtistPayload;
  album?: DeezerAlbumPayload;
  error?: unknown;
}

interface DeezerSearchPayload {
  data?: DeezerTrackPayload[];
  error?: unknown;
}

function extractValidCoverUrl(track: DeezerTrackPayload | undefined): string | undefined {
  if (!track || track.error || !track.album) {
    return undefined;
  }

  const xl = track.album.cover_xl;
  if (typeof xl === 'string' && xl.startsWith('http')) {
    return xl;
  }

  const big = track.album.cover_big;
  if (typeof big === 'string' && big.startsWith('http')) {
    return big;
  }

  return undefined;
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, DEEZER_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as T;
    return payload;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchCoverByIsrc(isrc: string): Promise<string | undefined> {
  const cleanedIsrc = isrc.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (cleanedIsrc.length < 8) {
    return undefined;
  }

  const url = `${DEEZER_API_BASE}/track/isrc:${encodeURIComponent(cleanedIsrc)}`;
  const payload = await fetchJsonWithTimeout<DeezerTrackPayload>(url);
  if (!payload) {
    return undefined;
  }

  return extractValidCoverUrl(payload);
}

async function fetchCoverByTextQuery(
  artist: string,
  title: string
): Promise<string | undefined> {
  const query = `${artist} ${title}`.replace(/\s+/g, ' ').trim();
  if (!query) {
    return undefined;
  }

  const url = `${DEEZER_API_BASE}/search?q=${encodeURIComponent(query)}&limit=5`;
  const payload = await fetchJsonWithTimeout<DeezerSearchPayload>(url);
  if (!payload || payload.error || !Array.isArray(payload.data)) {
    return undefined;
  }

  for (const candidate of payload.data) {
    const coverUrl = extractValidCoverUrl(candidate);
    if (coverUrl) {
      return coverUrl;
    }
  }

  return undefined;
}

/**
 * Resuelve la carátula 1000x1000 px en Deezer priorizando el código ISRC
 * y usando búsqueda por texto (`artist + title`) como respaldo seguro.
 * Nunca lanza excepciones para no interrumpir la descarga de la pista.
 */
export async function resolveTrackCoverUrl(
  metadata: TrackMetadata
): Promise<string | undefined> {
  if (metadata.coverUrl && metadata.coverUrl.startsWith('http')) {
    return metadata.coverUrl;
  }

  if (metadata.isrc) {
    const byIsrc = await fetchCoverByIsrc(metadata.isrc);
    if (byIsrc) {
      return byIsrc;
    }
  }

  const primaryArtist =
    metadata.albumArtist && metadata.albumArtist !== 'Artista desconocido'
      ? metadata.albumArtist
      : metadata.artist;

  return fetchCoverByTextQuery(primaryArtist, metadata.title);
}

/**
 * Busca hasta `limit` portadas cuadradas 1000x1000 px en Deezer para el selector del editor ID3.
 */
export async function searchDeezerCovers(
  query: string,
  limit = 6
): Promise<DeezerCoverSuggestion[]> {
  const cleaned = query.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return [];
  }

  const maxResults = Math.max(1, Math.min(12, Math.floor(limit)));
  const url = `${DEEZER_API_BASE}/search?q=${encodeURIComponent(cleaned)}&limit=18`;
  const payload = await fetchJsonWithTimeout<DeezerSearchPayload>(url);

  if (!payload || payload.error || !Array.isArray(payload.data)) {
    return [];
  }

  const seenCovers = new Set<string>();
  const suggestions: DeezerCoverSuggestion[] = [];

  for (const item of payload.data) {
    const coverUrl = extractValidCoverUrl(item);
    if (!coverUrl || seenCovers.has(coverUrl)) {
      continue;
    }

    seenCovers.add(coverUrl);

    const trackTitle =
      typeof item.title === 'string' && item.title.trim().length > 0
        ? item.title.trim()
        : 'Sin título';
    const artistName =
      typeof item.artist?.name === 'string' && item.artist.name.trim().length > 0
        ? item.artist.name.trim()
        : 'Artista desconocido';
    const albumTitle =
      typeof item.album?.title === 'string' && item.album.title.trim().length > 0
        ? item.album.title.trim()
        : trackTitle;
    const rawId =
      item.album?.id !== undefined
        ? String(item.album.id)
        : item.id !== undefined
          ? String(item.id)
          : coverUrl;

    suggestions.push({
      id: rawId,
      title: trackTitle,
      artist: artistName,
      album: albumTitle,
      coverUrl,
    });

    if (suggestions.length >= maxResults) {
      break;
    }
  }

  return suggestions;
}
