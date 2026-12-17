'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { LibraryReplaceAudioResponse, LibraryTrackItem } from '@/types/kova';
import { LibraryChangeVideoModal } from '@/components/library/LibraryChangeVideoModal';
import { LibraryPreviewPlayer } from '@/components/library/LibraryPreviewPlayer';
import { LibrarySearchBar } from '@/components/library/LibrarySearchBar';
import { LibraryTrackList } from '@/components/library/LibraryTrackList';
import { PlaylistSelectorBar } from '@/components/library/PlaylistSelectorBar';
import { TagEditorPanel } from '@/components/library/TagEditorPanel';
import { useLibraryAudioPreview } from '@/components/library/useLibraryAudioPreview';
import { useLibraryData } from '@/components/library/useLibraryData';
import { QrShareModal, type QrShareTarget } from '@/components/share/QrShareModal';

export function LibraryWorkspace() {
  const {
    playlists,
    selectedPlaylist,
    tracks,
    setTracks,
    searchQuery,
    setSearchQuery,
    debouncedQuery,
    isSearchMode,
    isLoadingPlaylists,
    isLoadingTracks,
    loadError,
    refreshCurrentView,
    selectPlaylistAndClearSearch,
  } = useLibraryData();

  const preview = useLibraryAudioPreview();
  const { syncTrackMetadata } = preview;
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [mobileEditorOpen, setMobileEditorOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<QrShareTarget | null>(null);
  const [changeVideoTrack, setChangeVideoTrack] = useState<LibraryTrackItem | null>(null);

  useEffect(() => {
    if (!saveNotice) return;
    const timer = setTimeout(() => setSaveNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [saveNotice]);

  const handleSelectPlaylist = useCallback(
    (name: string): void => {
      setSelectedPaths(new Set());
      setMobileEditorOpen(false);
      selectPlaylistAndClearSearch(name);
    },
    [selectPlaylistAndClearSearch]
  );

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

  const handleSavedTags = useCallback(
    (updatedTracks: LibraryTrackItem[]): void => {
      const byPath = new Map(updatedTracks.map((item) => [item.relativePath, item]));
      setTracks((prev) => prev.map((item) => byPath.get(item.relativePath) ?? item));
      syncTrackMetadata(updatedTracks);
      setSaveNotice(
        updatedTracks.length === 1
          ? `Etiquetas guardadas en «${updatedTracks[0].tags.title}».`
          : `Etiquetas actualizadas en ${updatedTracks.length} archivos MP3.`
      );
      setMobileEditorOpen(false);
    },
    [syncTrackMetadata, setTracks]
  );

  const handleAudioReplaced = useCallback(
    (track: LibraryTrackItem, result: LibraryReplaceAudioResponse): void => {
      setTracks((prev) =>
        prev.map((item) =>
          item.relativePath === result.relativePath
            ? {
                ...item,
                mtimeMs: result.mtimeMs,
                updatedAt: result.updatedAt,
                sizeBytes: result.sizeBytes,
              }
            : item
        )
      );
      setSaveNotice(
        `Audio cambiado en «${track.tags.title}» conservando intactas tus etiquetas ID3v2.3 y carátula.`
      );
    },
    [setTracks]
  );

  const selectedTracks = useMemo(
    () => tracks.filter((item) => selectedPaths.has(item.relativePath)),
    [tracks, selectedPaths]
  );

  const editorKey = useMemo(
    () => selectedTracks.map((item) => `${item.relativePath}:${item.updatedAt}`).join('|'),
    [selectedTracks]
  );

  const canShareCurrentPlaylist =
    !isSearchMode && Boolean(selectedPlaylist) && tracks.length > 0;

  return (
    <div className={`space-y-5 ${preview.activeTrack ? 'pb-36 md:pb-28' : ''}`}>
      <LibrarySearchBar
        value={searchQuery}
        isSearching={isLoadingTracks && searchQuery.trim().length > 0}
        resultCount={isSearchMode ? tracks.length : null}
        onChange={setSearchQuery}
        onClear={() => {
          setSearchQuery('');
          setSelectedPaths(new Set());
        }}
      />

      <PlaylistSelectorBar
        playlists={playlists}
        selectedPlaylist={isSearchMode ? null : selectedPlaylist}
        selectedTrackCount={isSearchMode ? 0 : selectedTracks.length}
        canShareSelected={canShareCurrentPlaylist}
        isLoading={isLoadingPlaylists || isLoadingTracks}
        onSelectPlaylist={handleSelectPlaylist}
        onRefresh={() => void refreshCurrentView()}
        onOpenShare={() => {
          if (selectedPlaylist && canShareCurrentPlaylist) {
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
          if (selectedPlaylist && canShareCurrentPlaylist && selectedTracks.length > 0) {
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
            searchQuery={debouncedQuery}
            isSearchMode={isSearchMode}
            tracks={tracks}
            selectedPaths={selectedPaths}
            playingPath={preview.activeTrack?.relativePath ?? null}
            isAudioPlaying={preview.isPlaying}
            isLoading={isLoadingTracks}
            onToggleTrack={handleToggleTrack}
            onFocusTrack={handleFocusTrack}
            onTogglePlay={preview.toggleTrack}
            onOpenChangeVideo={setChangeVideoTrack}
            onToggleSelectAll={handleToggleSelectAll}
            onOpenMobileEditor={() => setMobileEditorOpen(true)}
          />

          <div className="hidden lg:sticky lg:top-0 lg:block">
            <TagEditorPanel
              key={editorKey}
              selectedTracks={selectedTracks}
              onSaved={handleSavedTags}
              onOpenChangeVideo={setChangeVideoTrack}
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
              onOpenChangeVideo={(track) => {
                setMobileEditorOpen(false);
                setChangeVideoTrack(track);
              }}
              onCloseMobile={() => setMobileEditorOpen(false)}
            />
          </div>
        </div>
      )}

      <LibraryPreviewPlayer
        track={preview.activeTrack}
        isPlaying={preview.isPlaying}
        isBuffering={preview.isBuffering}
        currentTime={preview.currentTime}
        duration={preview.duration}
        error={preview.error}
        onTogglePlayPause={preview.togglePlayPause}
        onSeek={preview.seekTo}
        onClose={preview.closePlayer}
      />

      {changeVideoTrack && (
        <LibraryChangeVideoModal
          key={changeVideoTrack.relativePath}
          track={changeVideoTrack}
          onClose={() => setChangeVideoTrack(null)}
          onBeforeReplace={preview.releaseTrackBeforeWrite}
          onReplaced={handleAudioReplaced}
        />
      )}

      <QrShareModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </div>
  );
}
