import fs from 'node:fs';
import path from 'node:path';
import type {
  Banner,
  Category,
  ContactMessage,
  DownloadEvent,
  SiteSettings,
  SoftwareItem,
} from '../src/types.ts';
import {
  SEED_BANNERS,
  SEED_CATEGORIES,
  SEED_DOWNLOAD_EVENTS,
  SEED_SETTINGS,
  SEED_SOFTWARE,
} from './seedData.ts';

export interface AdminAccountRecord {
  username: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseSchema {
  schemaVersion: number;
  adminAccount: AdminAccountRecord | null;
  settings: SiteSettings;
  banners: Banner[];
  categories: Category[];
  software: SoftwareItem[];
  downloadEvents: DownloadEvent[];
  contactMessages: ContactMessage[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function createInitialStore(): DatabaseSchema {
  return {
    schemaVersion: 1,
    adminAccount: null,
    settings: { ...SEED_SETTINGS },
    banners: SEED_BANNERS.map((b) => ({ ...b })),
    categories: SEED_CATEGORIES.map((c) => ({ ...c })),
    software: SEED_SOFTWARE.map((s) => ({
      ...s,
      osList: [...s.osList],
      features: [...s.features],
      screenshots: [...s.screenshots],
      requirements: { ...s.requirements },
      linkStatus: s.linkStatus ? { ...s.linkStatus } : undefined,
    })),
    downloadEvents: [...SEED_DOWNLOAD_EVENTS],
    contactMessages: [],
  };
}

let cachedStore: DatabaseSchema | null = null;

export function loadStore(): DatabaseSchema {
  ensureDirectories();
  if (cachedStore) return cachedStore;

  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialStore();
    saveStore(initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const initial = createInitialStore();
    cachedStore = {
      schemaVersion: 1,
      adminAccount: parsed.adminAccount ?? null,
      settings: parsed.settings ? { ...initial.settings, ...parsed.settings } : initial.settings,
      banners: Array.isArray(parsed.banners) ? parsed.banners : initial.banners,
      categories: Array.isArray(parsed.categories) ? parsed.categories : initial.categories,
      software: Array.isArray(parsed.software) ? parsed.software : initial.software,
      downloadEvents: Array.isArray(parsed.downloadEvents) ? parsed.downloadEvents : [],
      contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
    };
    return cachedStore;
  } catch (error) {
    console.error('Failed to read store.json, initializing fresh catalog:', error);
    const initial = createInitialStore();
    saveStore(initial);
    return initial;
  }
}

export function saveStore(next: DatabaseSchema): void {
  ensureDirectories();
  cachedStore = next;
  const tempPath = `${STORE_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}
