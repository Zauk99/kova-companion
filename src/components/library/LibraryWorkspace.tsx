'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { LibraryPlaylistSummary, LibraryTrackItem } from '@/types/kova';
import { LibraryTrackList } from '@/components/library/LibraryTrackList';
import { PlaylistSelectorBar } from '@/components/library/PlaylistSelectorBar';
import { TagEditorPanel } from '@/components/library/TagEditorPanel';
import { QrShareModal, type QrShareTarget } from '@/components/share/QrShareModal';

interface LibraryApiResponse {
  playlists?: LibraryPlaylistSummary[];
  selectedPlaylist?: string | null;
  tracks?: LibraryTrackItem[];
  error?: string;
}

export function LibraryWorkspace() {
  const [playlists, setPlaylists] = useState<LibraryPlaylistSummary[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<string | null>(null);
  const [tracks, setTracks] = useState<LibraryTrackItem[]>([]);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(true);
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [mobileEditorOpen, setMobileEditorOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<QrShareTarget | null>(null);

  const loadPlaylistTracks = useCallback(async (playlistName: string): Promise<void> => {
    setIsLoadingTracks(true);
    setLoadError(null);
    setSelectedPlaylist(playlistName);
    setSelectedPaths(new Set());
    setMobileEditorOpen(false);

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

  const loadLibrary = useCallback(
    async (preferredPlaylist?: string | null): Promise<void> => {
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
          setSelectedPaths(new Set());
          return;
        }

        const nextPlaylist =
          preferredPlaylist && list.some((item) => item.name === preferredPlaylist)
            ? preferredPlaylist
            : list[0].name;

        await loadPlaylistTracks(nextPlaylist);
      } catch {
        setLoadError('Error de conexión con la biblioteca local.');
      } finally {
        setIsLoadingPlaylists(false);
      }
    },
    [loadPlaylistTracks]
  );

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const fetchInitialLibrary = async (): Promise<void> => {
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

    void fetchInitialLibrary();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!saveNotice) return;
    const timer = setTimeout(() => setSaveNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [saveNotice]);

  const handleToggleTrack = useCallback((relativePath: string): void => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(relativePath)) next.delete(relativePath);
      else next.add(relativePath);
      return next;
    });
  }, []);

  const handleFocusTrack = useCallback((relativePath: string): void => {
    setSelectedPaths(new Set([relativePath]));
    setMobileEditorOpen(true);
  }, []);

  const handleToggleSelectAll = useCallback((): void => {
    setSelectedPaths((prev) => {
      if (prev.size === tracks.length) return new Set();
      return new Set(tracks.map((item) => item.relativePath));
    });
  }, [tracks]);

  const handleSavedTags = useCallback((updatedTracks: LibraryTrackItem[]): void => {
    const byPath = new Map(updatedTracks.map((item) => [item.relativePath, item]));
    setTracks((prev) => prev.map((item) => byPath.get(item.relativePath) ?? item));
    setSaveNotice(
      updatedTracks.length === 1
        ? `Etiquetas guardadas en "${updatedTracks[0].tags.title}".`
        : `Etiquetas actualizadas en ${updatedTracks.length} archivos MP3.`
    );
    setMobileEditorOpen(false);
  }, []);

  const selectedTracks = useMemo(
    () => tracks.filter((item) => selectedPaths.has(item.relativePath)),
    [tracks, selectedPaths]
  );

  const editorKey = useMemo(
    () => selectedTracks.map((item) => `${item.relativePath}:${item.updatedAt}`).join('|'),
    [selectedTracks]
  );

  return (
    <div className="space-y-5">
      <PlaylistSelectorBar
        playlists={playlists}
        selectedPlaylist={selectedPlaylist}
        selectedTrackCount={selectedTracks.length}
        canShareSelected={Boolean(selectedPlaylist) && tracks.length > 0}
        isLoading={isLoadingPlaylists || isLoadingTracks}
        onSelectPlaylist={(name) => void loadPlaylistTracks(name)}
        onRefresh={() => void loadLibrary(selectedPlaylist)}
        onOpenShare={() => {
          if (selectedPlaylist && tracks.length > 0) {
            setShareTarget({
              playlistFolder: selectedPlaylist,
              playlistName: selectedPlaylist,
              initialMode: 'full',
              incrementalFiles:
                selectedTracks.length > 0
                  ? selectedTracks.map((item) => item.fileName)
                  : undefined,
            });
          }
        }}
        onOpenIncrementalShare={() => {
          if (selectedPlaylist && selectedTracks.length > 0) {
            setShareTarget({
              playlistFolder: selectedPlaylist,
              playlistName: selectedPlaylist,
              initialMode: 'incremental',
              incrementalFiles: selectedTracks.map((item) => item.fileName),
            });
          }
        }}
      />

      {loadError && (
        <p role="alert" className="rounded-xl border border-[var(--accent)]/40 bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--accent)]">
          {loadError}
        </p>
      )}

      {saveNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[var(--status-ok)]/35 bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--status-ok)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{saveNotice}</span>
        </div>
      )}

      {playlists.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start">
          <LibraryTrackList
            playlistName={selectedPlaylist}
            tracks={tracks}
            selectedPaths={selectedPaths}
            isLoading={isLoadingTracks}
            onToggleTrack={handleToggleTrack}
            onFocusTrack={handleFocusTrack}
            onToggleSelectAll={handleToggleSelectAll}
            onOpenMobileEditor={() => setMobileEditorOpen(true)}
          />

          <div className="hidden lg:sticky lg:top-0 lg:block">
            <TagEditorPanel
              key={editorKey}
              selectedTracks={selectedTracks}
              onSaved={handleSavedTags}
            />
          </div>
        </div>
      )}

      {mobileEditorOpen && selectedTracks.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Editor de etiquetas ID3v2.3"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 lg:hidden"
          onClick={(event) => {
            if (event.target === event.currentTarget) setMobileEditorOpen(false);
          }}
        >
          <div className="scroll-area max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl bg-[var(--bg-base)] p-3">
            <TagEditorPanel
              key={`mobile-${editorKey}`}
              selectedTracks={selectedTracks}
              onSaved={handleSavedTags}
              onCloseMobile={() => setMobileEditorOpen(false)}
            />
          </div>
        </div>
      )}
      <QrShareModal
        target={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </div>
  );
}
