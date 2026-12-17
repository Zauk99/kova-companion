'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LibraryPlaylistSummary, LibraryTrackItem } from '@/types/kova';

interface LibraryApiResponse {
  playlists?: LibraryPlaylistSummary[];
  selectedPlaylist?: string | null;
  query?: string;
  tracks?: LibraryTrackItem[];
  error?: string;
}

const SEARCH_DEBOUNCE_MS = 250;

export function useLibraryData() {
  const [playlists, setPlaylists] = useState<LibraryPlaylistSummary[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<string | null>(null);
  const [tracks, setTracks] = useState<LibraryTrackItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(true);
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const selectedPlaylistRef = useRef<string | null>(null);
  const debouncedQueryRef = useRef('');
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    selectedPlaylistRef.current = selectedPlaylist;
  }, [selectedPlaylist]);

  useEffect(() => {
    debouncedQueryRef.current = debouncedQuery;
  }, [debouncedQuery]);

  const cancelPendingSearch = useCallback((): void => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
      searchAbortRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingSearch();
    };
  }, [cancelPendingSearch]);

  const loadPlaylistTracks = useCallback(async (playlistName: string): Promise<void> => {
    setIsLoadingTracks(true);
    setLoadError(null);
    setSelectedPlaylist(playlistName);

    try {
      const response = await fetch(
        `/api/library?playlist=${encodeURIComponent(playlistName)}`,
        { cache: 'no-store' }
      );
      const payload = (await response.json()) as LibraryApiResponse;

      if (!response.ok) {
        setLoadError(payload.error ?? 'No se pudieron cargar las pistas de la playlist.');
        setTracks([]);
        return;
      }

      if (Array.isArray(payload.playlists)) {
        setPlaylists(payload.playlists);
      }
      setTracks(Array.isArray(payload.tracks) ? payload.tracks : []);
    } catch {
      setLoadError('Error de conexión al leer las canciones locales.');
      setTracks([]);
    } finally {
      setIsLoadingTracks(false);
    }
  }, []);

  const runGlobalSearch = useCallback(
    async (query: string, signal?: AbortSignal): Promise<void> => {
      setIsLoadingTracks(true);
      setLoadError(null);

      try {
        const response = await fetch(
          `/api/library?q=${encodeURIComponent(query)}`,
          { cache: 'no-store', signal }
        );
        const payload = (await response.json()) as LibraryApiResponse;
        if (signal?.aborted) return;

        if (!response.ok) {
          setLoadError(payload.error ?? 'No se pudo completar la búsqueda global.');
          setTracks([]);
          return;
        }

        if (Array.isArray(payload.playlists)) {
          setPlaylists(payload.playlists);
        }
        setTracks(Array.isArray(payload.tracks) ? payload.tracks : []);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setLoadError('Error de conexión al buscar en la biblioteca local.');
        setTracks([]);
      } finally {
        if (!signal?.aborted) {
          setIsLoadingTracks(false);
        }
      }
    },
    []
  );

  // Carga inicial de playlists y primera carpeta.
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const fetchInitial = async (): Promise<void> => {
      try {
        const response = await fetch('/api/library', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const payload = (await response.json()) as LibraryApiResponse;
        if (cancelled) return;

        if (!response.ok) {
          setLoadError(payload.error ?? 'No se pudo explorar ./downloads.');
          setPlaylists([]);
          setTracks([]);
          return;
        }

        const list = Array.isArray(payload.playlists) ? payload.playlists : [];
        setPlaylists(list);

        if (list.length === 0) {
          setSelectedPlaylist(null);
          setTracks([]);
          return;
        }

        const firstPlaylist = list[0].name;
        setSelectedPlaylist(firstPlaylist);
        setIsLoadingTracks(true);

        const tracksRes = await fetch(
          `/api/library?playlist=${encodeURIComponent(firstPlaylist)}`,
          { cache: 'no-store', signal: controller.signal }
        );
        const tracksPayload = (await tracksRes.json()) as LibraryApiResponse;
        if (cancelled) return;

        if (!tracksRes.ok) {
          setLoadError(
            tracksPayload.error ?? 'No se pudieron cargar las pistas de la playlist.'
          );
          setTracks([]);
        } else {
          setTracks(Array.isArray(tracksPayload.tracks) ? tracksPayload.tracks : []);
        }
      } catch (error) {
        if (cancelled || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setLoadError('Error de conexión con la biblioteca local.');
      } finally {
        if (!cancelled) {
          setIsLoadingPlaylists(false);
          setIsLoadingTracks(false);
        }
      }
    };

    void fetchInitial();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const updateSearchQuery = useCallback(
    (nextValue: string): void => {
      setSearchQuery(nextValue);
      cancelPendingSearch();

      const trimmed = nextValue.trim();
      if (trimmed.length === 0) {
        const wasSearching = debouncedQueryRef.current.length > 0;
        setDebouncedQuery('');
        if (wasSearching && selectedPlaylistRef.current) {
          void loadPlaylistTracks(selectedPlaylistRef.current);
        }
        return;
      }

      searchTimerRef.current = setTimeout(() => {
        searchTimerRef.current = null;
        const controller = new AbortController();
        searchAbortRef.current = controller;
        setDebouncedQuery(trimmed);
        void runGlobalSearch(trimmed, controller.signal);
      }, SEARCH_DEBOUNCE_MS);
    },
    [cancelPendingSearch, loadPlaylistTracks, runGlobalSearch]
  );

  const refreshCurrentView = useCallback(async (): Promise<void> => {
    if (debouncedQueryRef.current.length > 0) {
      cancelPendingSearch();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      await runGlobalSearch(debouncedQueryRef.current, controller.signal);
      return;
    }

    setIsLoadingPlaylists(true);
    setLoadError(null);
    try {
      const response = await fetch('/api/library', { cache: 'no-store' });
      const payload = (await response.json()) as LibraryApiResponse;

      if (!response.ok) {
        setLoadError(payload.error ?? 'No se pudo explorar ./downloads.');
        setPlaylists([]);
        setTracks([]);
        return;
      }

      const list = Array.isArray(payload.playlists) ? payload.playlists : [];
      setPlaylists(list);

      if (list.length === 0) {
        setSelectedPlaylist(null);
        setTracks([]);
        return;
      }

      const current = selectedPlaylistRef.current;
      const nextPlaylist =
        current && list.some((item) => item.name === current)
          ? current
          : list[0].name;
      await loadPlaylistTracks(nextPlaylist);
    } catch {
      setLoadError('Error de conexión con la biblioteca local.');
    } finally {
      setIsLoadingPlaylists(false);
    }
  }, [cancelPendingSearch, loadPlaylistTracks, runGlobalSearch]);

  const selectPlaylistAndClearSearch = useCallback(
    (playlistName: string): void => {
      cancelPendingSearch();
      setSearchQuery('');
      setDebouncedQuery('');
      void loadPlaylistTracks(playlistName);
    },
    [cancelPendingSearch, loadPlaylistTracks]
  );

  return {
    playlists,
    selectedPlaylist,
    tracks,
    setTracks,
    searchQuery,
    setSearchQuery: updateSearchQuery,
    debouncedQuery,
    isSearchMode: debouncedQuery.length > 0,
    isLoadingPlaylists,
    isLoadingTracks,
    loadError,
    refreshCurrentView,
    selectPlaylistAndClearSearch,
  };
}
