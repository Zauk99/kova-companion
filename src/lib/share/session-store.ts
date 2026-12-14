import crypto from 'node:crypto';
import os from 'node:os';
import type {
  LocalNetworkIpInfo,
  ShareExportMode,
  ShareSessionInfo,
} from '@/types/kova';

export const SHARE_SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutos
const MAX_EXPIRED_HISTORY = 200;

export type ShareSessionLookupResult =
  | { status: 'active'; session: ShareSessionInfo }
  | { status: 'expired' }
  | { status: 'not_found' };

const VIRTUAL_INTERFACE_PATTERN =
  /vethernet|wsl|docker|virtualbox|vbox|vmware|hyper-v|tailscale|zerotier|hamachi|wireguard|nordlynx|loopback|podman|radmin|bridge|^br-|^tun|^tap|^utun|vpn/i;

const PREFERRED_PHYSICAL_PATTERN = /wi-?fi|wlan|ethernet|^en\d+$|^eth\d+$/i;

function isPrivateIpv4(address: string): boolean {
  const parts = address.split('.').map((segment) => Number.parseInt(segment, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }

  const [a, b] = parts;
  if (a === 192 && b === 168) return true;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

function getPrivateRangeRank(address: string): number {
  if (address.startsWith('192.168.')) return 0;
  if (address.startsWith('10.')) return 1;
  return 2; // 172.16.0.0/12
}

function isVirtualAdapter(interfaceName: string, address: string): boolean {
  if (VIRTUAL_INTERFACE_PATTERN.test(interfaceName)) {
    return true;
  }
  // Subred Host-Only por defecto de VirtualBox
  if (address.startsWith('192.168.56.')) {
    return true;
  }
  return false;
}

function scoreNetworkCandidate(candidate: LocalNetworkIpInfo): number {
  let score = 0;
  // Adaptadores reales siempre por delante de virtuales (WSL, Docker, VirtualBox)
  score += candidate.isVirtual ? 100 : 0;
  // Prioriza 192.168.x.x > 10.x.x.x > 172.16-31.x.x
  score += getPrivateRangeRank(candidate.address) * 10;
  // Preferencia ligera a Wi-Fi / Ethernet sobre nombres genéricos
  if (!candidate.isVirtual && PREFERRED_PHYSICAL_PATTERN.test(candidate.interfaceName)) {
    score -= 2;
  }
  return score;
}

/**
 * Devuelve las interfaces IPv4 privadas no internas disponibles con su nombre
 * y clasificación (real vs virtual), ordenadas por prioridad de red local.
 */
export function getLocalNetworkIpDetails(): LocalNetworkIpInfo[] {
  const interfaces = os.networkInterfaces();
  const candidates: LocalNetworkIpInfo[] = [];

  for (const [interfaceName, entries] of Object.entries(interfaces)) {
    if (!entries) continue;

    for (const entry of entries) {
      const family = String(entry.family);
      if (family !== 'IPv4' && family !== '4') continue;
      if (entry.internal) continue;
      if (!isPrivateIpv4(entry.address)) continue;

      candidates.push({
        address: entry.address,
        interfaceName,
        isVirtual: isVirtualAdapter(interfaceName, entry.address),
      });
    }
  }

  candidates.sort((a, b) => {
    const scoreDiff = scoreNetworkCandidate(a) - scoreNetworkCandidate(b);
    if (scoreDiff !== 0) return scoreDiff;
    return a.address.localeCompare(b.address, 'en', { numeric: true });
  });

  const seen = new Set<string>();
  const unique: LocalNetworkIpInfo[] = [];
  for (const item of candidates) {
    if (seen.has(item.address)) continue;
    seen.add(item.address);
    unique.push(item);
  }

  return unique;
}

/**
 * Devuelve todas las direcciones IPv4 privadas no internas disponibles,
 * ordenando primero las interfaces reales de red local (`192.168.x.x`, `10.x.x.x`)
 * por delante de adaptadores virtuales (WSL, Docker, VirtualBox).
 */
export function getLocalNetworkIps(): string[] {
  return getLocalNetworkIpDetails().map((item) => item.address);
}

export class ShareSessionStore {
  private sessions = new Map<string, ShareSessionInfo>();
  private expiredTokens = new Set<string>();

  public purgeExpired(now = Date.now()): void {
    for (const [token, session] of this.sessions.entries()) {
      if (session.expiresAt <= now) {
        this.sessions.delete(token);
        this.recordExpiredToken(token);
      }
    }
  }

  private cloneSession(session: ShareSessionInfo): ShareSessionInfo {
    return {
      ...session,
      includedFiles: session.includedFiles ? [...session.includedFiles] : undefined,
    };
  }

  public createSession(options: {
    playlistFolder: string;
    playlistName?: string;
    exportMode?: ShareExportMode;
    includedFiles?: string[];
    totalPlaylistTracks: number;
    ttlMs?: number;
  }): ShareSessionInfo {
    const now = Date.now();
    this.purgeExpired(now);

    const token = crypto.randomBytes(18).toString('base64url');
    const ttl = Math.max(60_000, options.ttlMs ?? SHARE_SESSION_TTL_MS);
    const exportMode: ShareExportMode =
      options.exportMode === 'incremental' ? 'incremental' : 'full';
    const session: ShareSessionInfo = {
      token,
      playlistFolder: options.playlistFolder,
      playlistName: options.playlistName?.trim() || options.playlistFolder,
      createdAt: now,
      expiresAt: now + ttl,
      exportMode,
      includedFiles:
        exportMode === 'incremental' && options.includedFiles
          ? [...options.includedFiles]
          : undefined,
      totalPlaylistTracks: Math.max(0, Math.floor(options.totalPlaylistTracks)),
    };

    this.sessions.set(token, session);
    return this.cloneSession(session);
  }

  public inspectSession(token: string): ShareSessionLookupResult {
    const cleanToken = token.trim();
    if (!cleanToken) {
      return { status: 'not_found' };
    }

    const now = Date.now();
    this.purgeExpired(now);

    const found = this.sessions.get(cleanToken);
    if (found) {
      return { status: 'active', session: this.cloneSession(found) };
    }

    if (this.expiredTokens.has(cleanToken)) {
      return { status: 'expired' };
    }

    return { status: 'not_found' };
  }

  public getSession(token: string): ShareSessionInfo | null {
    const lookup = this.inspectSession(token);
    return lookup.status === 'active' ? lookup.session : null;
  }

  public revokeSession(token: string): boolean {
    const cleanToken = token.trim();
    if (!cleanToken) return false;

    this.purgeExpired();
    const existed = this.sessions.delete(cleanToken);
    if (existed) {
      this.recordExpiredToken(cleanToken);
    }
    return existed;
  }

  private recordExpiredToken(token: string): void {
    this.expiredTokens.add(token);
    if (this.expiredTokens.size > MAX_EXPIRED_HISTORY) {
      const oldest = this.expiredTokens.values().next().value;
      if (oldest !== undefined) {
        this.expiredTokens.delete(oldest);
      }
    }
  }
}

declare global {
  var __kovaShareSessionStore: ShareSessionStore | undefined;
}

export function getShareSessionStore(): ShareSessionStore {
  if (!globalThis.__kovaShareSessionStore) {
    globalThis.__kovaShareSessionStore = new ShareSessionStore();
  }
  return globalThis.__kovaShareSessionStore;
}
