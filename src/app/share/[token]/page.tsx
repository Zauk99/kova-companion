import { listShareTrackSummaries } from '@/lib/share/kova-json';
import { getShareSessionStore } from '@/lib/share/session-store';
import { MobileShareView } from '@/components/share/MobileShareView';
import { ShareExpiredView } from '@/components/share/ShareExpiredView';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function MobileSharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const lookup = getShareSessionStore().inspectSession(token);

  if (lookup.status !== 'active') {
    return <ShareExpiredView reason={lookup.status} />;
  }

  const { session } = lookup;

  let summary: Awaited<ReturnType<typeof listShareTrackSummaries>> | null = null;
  try {
    summary = await listShareTrackSummaries(session.playlistFolder);
  } catch {
    summary = null;
  }

  if (!summary || summary.tracks.length === 0) {
    return <ShareExpiredView reason="empty" />;
  }

  const totalPlaylistTracks = summary.tracks.length;
  const isIncremental =
    session.exportMode === 'incremental' &&
    Array.isArray(session.includedFiles) &&
    session.includedFiles.length > 0;

  let displayedTracks = summary.tracks;
  let displayedSizeBytes = summary.totalSizeBytes;

  if (isIncremental && session.includedFiles) {
    const allowed = new Set(session.includedFiles.map((name) => name.toLowerCase()));
    displayedTracks = summary.tracks.filter((track) =>
      allowed.has(track.fileName.toLowerCase())
    );
    displayedSizeBytes = displayedTracks.reduce(
      (acc, track) => acc + track.sizeBytes,
      0
    );

    if (displayedTracks.length === 0) {
      return <ShareExpiredView reason="empty" />;
    }
  }

  return (
    <MobileShareView
      token={session.token}
      playlistName={session.playlistName}
      expiresAt={session.expiresAt}
      exportMode={isIncremental ? 'incremental' : 'full'}
      totalPlaylistTracks={totalPlaylistTracks}
      totalSizeBytes={displayedSizeBytes}
      tracks={displayedTracks}
    />
  );
}
