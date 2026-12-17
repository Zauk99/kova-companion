'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LibraryTrackItem } from '@/types/kova';

export interface LibraryAudioPreviewState {
  activeTrack: LibraryTrackItem | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
  toggleTrack: (track: LibraryTrackItem) => void;
  togglePlayPause: () => void;
  seekTo: (seconds: number) => void;
  closePlayer: () => void;
  releaseTrackBeforeWrite: (relativePath: string) => Promise<void>;
  syncTrackMetadata: (updatedTracks: LibraryTrackItem[]) => void;
}

function buildStreamUrl(track: LibraryTrackItem): string {
  const version = Math.round(track.mtimeMs || Date.now());
  return `/api/library/stream?path=${encodeURIComponent(track.relativePath)}&v=${version}`;
}

export function useLibraryAudioPreview(): LibraryAudioPreviewState {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activePathRef = useRef<string | null>(null);

  const [activeTrack, setActiveTrack] = useState<LibraryTrackItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const ensureAudioElement = useCallback((): HTMLAudioElement => {
    if (audioRef.current) {
      return audioRef.current;
    }

    const audio = new Audio();
    audio.preload = 'metadata';

    audio.addEventListener('play', () => {
      setIsPlaying(true);
      setError(null);
    });
    audio.addEventListener('pause', () => {
      setIsPlaying(false);
      setIsBuffering(false);
    });
    audio.addEventListener('waiting', () => {
      setIsBuffering(true);
    });
    audio.addEventListener('canplay', () => {
      setIsBuffering(false);
    });
    audio.addEventListener('playing', () => {
      setIsBuffering(false);
      setIsPlaying(true);
    });
    audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    });
    audio.addEventListener('durationchange', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    });
    audio.addEventListener('timeupdate', () => {
      setCurrentTime(audio.currentTime || 0);
    });
    audio.addEventListener('ended', () => {
      setIsPlaying(false);
      setIsBuffering(false);
    });
    audio.addEventListener('error', () => {
      if (!activePathRef.current) return;
      setIsPlaying(false);
      setIsBuffering(false);
      setError('No se pudo reproducir este archivo MP3.');
    });

    audioRef.current = audio;
    return audio;
  }, []);

  const hardUnloadAudio = useCallback((): void => {
    const audio = audioRef.current;
    activePathRef.current = null;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.src = '';
      audio.load();
    }
    setActiveTrack(null);
    setIsPlaying(false);
    setIsBuffering(false);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
  }, []);

  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      activePathRef.current = null;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.src = '';
        audio.load();
      }
      audioRef.current = null;
    };
  }, []);

  const togglePlayPause = useCallback((): void => {
    const audio = audioRef.current;
    if (!audio || !activePathRef.current) return;

    if (audio.paused) {
      setError(null);
      void audio.play().catch(() => {
        setError('El navegador bloqueó la reproducción automática.');
      });
    } else {
      audio.pause();
    }
  }, []);

  const toggleTrack = useCallback(
    (track: LibraryTrackItem): void => {
      const audio = ensureAudioElement();
      const targetStreamUrl = buildStreamUrl(track);

      if (activePathRef.current === track.relativePath) {
        if (audio.src.endsWith(targetStreamUrl)) {
          togglePlayPause();
          return;
        }
      }

      activePathRef.current = track.relativePath;
      setActiveTrack(track);
      setCurrentTime(0);
      setDuration(0);
      setError(null);
      setIsBuffering(true);

      audio.pause();
      audio.src = targetStreamUrl;
      audio.load();
      void audio.play().catch(() => {
        setIsPlaying(false);
        setIsBuffering(false);
        setError('No se pudo iniciar la reproducción del audio.');
      });
    },
    [ensureAudioElement, togglePlayPause]
  );

  const seekTo = useCallback((seconds: number): void => {
    const audio = audioRef.current;
    if (!audio || !activePathRef.current) return;
    const maxDuration =
      Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const clamped = Math.max(0, maxDuration > 0 ? Math.min(seconds, maxDuration) : seconds);
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const closePlayer = useCallback((): void => {
    hardUnloadAudio();
  }, [hardUnloadAudio]);

  const releaseTrackBeforeWrite = useCallback(
    async (relativePath: string): Promise<void> => {
      if (activePathRef.current !== relativePath) {
        return;
      }

      hardUnloadAudio();
      // Pequeña espera para que el navegador cierre la conexión HTTP Range y Windows libere el descriptor.
      await new Promise((resolve) => setTimeout(resolve, 60));
    },
    [hardUnloadAudio]
  );

  const syncTrackMetadata = useCallback((updatedTracks: LibraryTrackItem[]): void => {
    const currentPath = activePathRef.current;
    if (!currentPath) return;
    const match = updatedTracks.find((item) => item.relativePath === currentPath);
    if (match) {
      setActiveTrack(match);
    }
  }, []);

  return {
    activeTrack,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    error,
    toggleTrack,
    togglePlayPause,
    seekTo,
    closePlayer,
    releaseTrackBeforeWrite,
    syncTrackMetadata,
  };
}
