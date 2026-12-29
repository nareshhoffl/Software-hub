import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';

export interface SessionRecord {
  token: string;
  username: string;
  createdAt: number;
  expiresAt: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, keyBuf.length);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function createSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function resolveSafeFilePath(baseDir: string, fileName: string): string | null {
  if (!fileName || fileName.includes('\0') || fileName.includes('/') || fileName.includes('\\')) {
    return null;
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, fileName);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

export function sanitizeDownloadFilename(rawName: string): string {
  const base = path.basename(rawName || 'download.bin');
  const clean = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_{2,}/g, '_');
  return clean.slice(0, 120) || 'download.bin';
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (normalized === '::1' || normalized === '0.0.0.0' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80:')) {
    return true;
  }
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(normalized.slice('::ffff:'.length));
  }
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  return false;
}

export function validateExternalHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host === 'metadata.google.internal'
    ) {
      return null;
    }
    if (net.isIP(host) && isPrivateOrReservedIp(host)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function checkRemoteUrlHealth(rawUrl: string): Promise<{
  status: 'ok' | 'redirect' | 'broken' | 'blocked' | 'timeout';
  httpCode?: number;
  message: string;
}> {
  const parsed = validateExternalHttpUrl(rawUrl);
  if (!parsed) {
    return { status: 'blocked', message: 'Invalid or disallowed URL target.' };
  }

  try {
    const addresses = await dns.lookup(parsed.hostname, { all: true });
    if (addresses.length === 0 || addresses.some((entry) => isPrivateOrReservedIp(entry.address))) {
      return { status: 'blocked', message: 'Target resolves to a restricted network address.' };
    }
  } catch {
    return { status: 'broken', message: 'Domain name could not be resolved.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(parsed.toString(), {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'User-Agent': 'SoftwareHub-LinkCheck/1.0' },
    });
    if (response.status >= 200 && response.status < 300) {
      return { status: 'ok', httpCode: response.status, message: 'Link reachable.' };
    }
    if (response.status >= 300 && response.status < 400) {
      return { status: 'redirect', httpCode: response.status, message: 'Redirects to destination.' };
    }
    return {
      status: 'broken',
      httpCode: response.status,
      message: `Returned HTTP ${response.status}.`,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { status: 'timeout', message: 'Connection timed out.' };
    }
    return { status: 'broken', message: 'Host unreachable.' };
  } finally {
    clearTimeout(timeout);
  }
}

export class LoginRateLimiter {
  private readonly maxAttempts: number;
  private readonly windowMs: number;
  private readonly buckets = new Map<string, number[]>();

  constructor(maxAttempts = 5, windowMs = 15 * 60 * 1000) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
  }

  private prune(key: string, now: number): number[] {
    const entries = (this.buckets.get(key) ?? []).filter((ts) => now - ts < this.windowMs);
    if (entries.length === 0) {
      this.buckets.delete(key);
    } else {
      this.buckets.set(key, entries);
    }
    return entries;
  }

  check(key: string, now = Date.now()): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const entries = this.prune(key, now);
    if (entries.length >= this.maxAttempts) {
      const oldest = entries[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((this.windowMs - (now - oldest)) / 1000));
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }
    return {
      allowed: true,
      remaining: Math.max(0, this.maxAttempts - entries.length),
      retryAfterSeconds: 0,
    };
  }

  recordFailure(key: string, now = Date.now()): void {
    const entries = this.prune(key, now);
    entries.push(now);
    this.buckets.set(key, entries);
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

export const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
export const ALLOWED_INSTALLER_EXTENSIONS = new Set([
  '.zip',
  '.exe',
  '.msi',
  '.apk',
  '.dmg',
  '.pkg',
  '.tar',
  '.gz',
  '.deb',
  '.rpm',
  '.appimage',
  '.7z',
  '.iso',
  '.pdf',
  '.txt',
]);
