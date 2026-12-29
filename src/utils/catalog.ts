import type { SoftwareItem } from '../types.ts';

export type SortOption = 'latest' | 'popular' | 'name';

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 96);
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  return new Intl.NumberFormat('en-US').format(Math.floor(value));
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.floor(value));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(size >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

export function formatDate(iso: string): string {
  if (!iso) return 'Unknown';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return null;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface FilterOptions {
  query?: string;
  categoryId?: string;
  os?: string;
  publishedOnly?: boolean;
  sortBy?: SortOption;
}

export function filterAndSortSoftware(
  items: SoftwareItem[],
  options: FilterOptions = {},
): SoftwareItem[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const categoryId = options.categoryId && options.categoryId !== 'all' ? options.categoryId : null;
  const os = options.os && options.os !== 'all' ? options.os.toLowerCase() : null;
  const publishedOnly = options.publishedOnly ?? true;
  const sortBy = options.sortBy ?? 'latest';

  const filtered = items.filter((item) => {
    if (publishedOnly && !item.published) return false;
    if (categoryId && item.categoryId !== categoryId) return false;
    if (os && !item.osList.some((entry) => entry.toLowerCase().includes(os))) return false;
    if (q) {
      const haystack = [
        item.name,
        item.developer,
        item.summary,
        item.description,
        item.version,
        ...item.osList,
        ...item.features,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'popular') {
      return b.downloadCount - a.downloadCount || b.uploadedAt.localeCompare(a.uploadedAt);
    }
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name);
    }
    return b.uploadedAt.localeCompare(a.uploadedAt) || b.downloadCount - a.downloadCount;
  });
}

export interface PaginationResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export function paginate<T>(items: T[], requestedPage: number, pageSize: number): PaginationResult<T> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage || 1)), totalPages);
  const start = (page - 1) * safePageSize;
  return {
    items: items.slice(start, start + safePageSize),
    page,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    hasPrev: page > 1,
    hasNext: page < totalPages,
  };
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function hasDownloadTarget(item: SoftwareItem): boolean {
  if (item.uploadedFileName && item.uploadedFileName.trim().length > 0) return true;
  return Boolean(sanitizeExternalUrl(item.externalDownloadUrl));
}
