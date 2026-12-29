import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_INSTALLER_EXTENSIONS,
  LoginRateLimiter,
  checkRemoteUrlHealth,
  createSessionToken,
  hashPassword,
  resolveSafeFilePath,
  sanitizeDownloadFilename,
  timingSafeStringEqual,
  verifyPassword,
  type SessionRecord,
} from './server/security.ts';
import { UPLOADS_DIR, loadStore, saveStore } from './server/store.ts';
import { formatBytes, sanitizeExternalUrl, slugify } from './src/utils/catalog.ts';
import type { Banner, Category, SoftwareItem } from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const sessions = new Map<string, SessionRecord>();
const loginLimiter = new LoginRateLimiter(5, 15 * 60 * 1000);
const contactLimiter = new LoginRateLimiter(8, 15 * 60 * 1000);

function getEnvAdminCredentials(): { username: string; password: string } | null {
  const username = (process.env.ADMIN_USERNAME || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (username && password) {
    return { username, password };
  }
  return null;
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function getValidSession(req: Request): SessionRecord | null {
  const token = getBearerToken(req);
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return session;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = getValidSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  (req as Request & { adminSession?: SessionRecord }).adminSession = session;
  next();
}

function issueSession(username: string): SessionRecord {
  const now = Date.now();
  const record: SessionRecord = {
    token: createSessionToken(),
    username,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(record.token, record);
  return record;
}

// Validation schemas
const safeOptionalUrlSchema = z
  .string()
  .max(1000)
  .transform((val) => val.trim())
  .refine((val) => val === '' || sanitizeExternalUrl(val) !== null, {
    message: 'URL must start with http://, https://, or a local path.',
  });

const requirementsSchema = z.object({
  os: z.string().trim().min(1).max(200),
  processor: z.string().trim().min(1).max(200),
  memory: z.string().trim().min(1).max(200),
  storage: z.string().trim().min(1).max(200),
  graphics: z.string().trim().max(200).optional().default(''),
});

const softwarePayloadSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(120).optional(),
  developer: z.string().trim().min(1).max(100),
  categoryId: z.string().trim().min(1).max(128),
  version: z.string().trim().min(1).max(40),
  fileSize: z.string().trim().min(1).max(40),
  osList: z.array(z.string().trim().min(1).max(40)).min(1).max(10),
  summary: z.string().trim().min(5).max(300),
  description: z.string().trim().min(10).max(5000),
  features: z.array(z.string().trim().min(1).max(240)).max(25).default([]),
  requirements: requirementsSchema,
  logoUrl: safeOptionalUrlSchema.default(''),
  screenshots: z.array(safeOptionalUrlSchema).max(12).default([]),
  externalDownloadUrl: safeOptionalUrlSchema.default(''),
  uploadedFileName: z.string().trim().max(180).optional(),
  uploadedOriginalName: z.string().trim().max(180).optional(),
  uploadedFileSizeBytes: z.number().nonnegative().optional(),
  officialWebsite: safeOptionalUrlSchema.default(''),
  published: z.boolean().default(true),
  featured: z.boolean().default(false),
});

const categoryPayloadSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().max(80).optional(),
  description: z.string().trim().max(300).default(''),
  sortOrder: z.number().int().min(0).max(10000).default(10),
});

const bannerPayloadSchema = z.object({
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(260).default(''),
  ctaText: z.string().trim().min(1).max(40).default('Explore'),
  ctaUrl: safeOptionalUrlSchema
    .or(z.string().regex(/^#[a-zA-Z0-9_-]+$/))
    .default('#latest'),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(1000).default(1),
});

const settingsPayloadSchema = z.object({
  siteName: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(200).default(''),
  logoUrl: safeOptionalUrlSchema.default(''),
  heroHeadline: z.string().trim().min(4).max(160),
  heroSubtitle: z.string().trim().max(400).default(''),
  aboutContent: z.string().trim().max(8000).default(''),
  contactEmail: z.string().trim().email().max(200).or(z.literal('')).default(''),
  contactContent: z.string().trim().max(4000).default(''),
  privacyContent: z.string().trim().max(10000).default(''),
  termsContent: z.string().trim().max(10000).default(''),
});

const contactPayloadSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(180),
  subject: z.string().trim().min(3).max(140),
  message: z.string().trim().min(10).max(2000),
});

const backupRestoreSchema = z.object({
  schemaVersion: z.number().int().min(1).max(5),
  settings: settingsPayloadSchema,
  banners: z.array(bannerPayloadSchema.extend({ id: z.string().trim().min(1).max(128) })).max(50),
  categories: z
    .array(
      categoryPayloadSchema.extend({
        id: z.string().trim().min(1).max(128),
        slug: z.string().trim().min(1).max(80),
        createdAt: z.string().optional(),
        updatedAt: z.string().optional(),
      }),
    )
    .min(1)
    .max(100),
  software: z
    .array(
      softwarePayloadSchema.extend({
        id: z.string().trim().min(1).max(128),
        slug: z.string().trim().min(1).max(120),
        downloadCount: z.number().int().nonnegative().default(0),
        uploadedAt: z.string().optional(),
        updatedAt: z.string().optional(),
        linkStatus: z
          .object({
            status: z.enum(['ok', 'redirect', 'broken', 'blocked', 'timeout', 'unchecked']),
            httpCode: z.number().optional(),
            message: z.string().optional(),
            checkedAt: z.string().optional(),
          })
          .optional(),
      }),
    )
    .max(500),
  downloadEvents: z
    .array(
      z.object({
        id: z.string().max(128),
        softwareId: z.string().max(128),
        timestamp: z.string().max(60),
      }),
    )
    .max(10000)
    .optional(),
});

// Configure multer disk storage with UUID filenames
function buildUploader(allowedExtensions: Set<string>, maxBytes: number) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        loadStore(); // ensures directories exist
        cb(null, UPLOADS_DIR);
      },
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        const safeExt = allowedExtensions.has(ext) ? ext : '';
        if (!safeExt) {
          cb(new Error('Unsupported file extension.'), '');
          return;
        }
        cb(null, `${crypto.randomUUID()}${safeExt}`);
      },
    }),
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!allowedExtensions.has(ext)) {
        cb(new Error(`File type "${ext || 'unknown'}" is not allowed.`));
        return;
      }
      cb(null, true);
    },
  });
}

const uploadImage = buildUploader(ALLOWED_IMAGE_EXTENSIONS, 5 * 1024 * 1024);
const uploadInstaller = buildUploader(ALLOWED_INSTALLER_EXTENSIONS, 100 * 1024 * 1024);

function buildStats() {
  const store = loadStore();
  const totalDownloads = store.software.reduce((sum, item) => sum + (item.downloadCount || 0), 0);
  const publishedSoftware = store.software.filter((s) => s.published).length;
  const featuredSoftware = store.software.filter((s) => s.featured).length;
  const brokenLinks = store.software.filter(
    (s) => s.linkStatus?.status === 'broken' || s.linkStatus?.status === 'timeout',
  ).length;
  const unreadMessages = store.contactMessages.filter((m) => !m.read).length;

  const latestUploads = [...store.software]
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    .slice(0, 6);
  const topDownloads = [...store.software]
    .sort((a, b) => b.downloadCount - a.downloadCount)
    .slice(0, 6);

  const categoryBreakdown = [...store.categories]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((cat) => {
      const items = store.software.filter((s) => s.categoryId === cat.id);
      return {
        categoryId: cat.id,
        name: cat.name,
        count: items.length,
        downloads: items.reduce((sum, s) => sum + (s.downloadCount || 0), 0),
      };
    });

  return {
    totalSoftware: store.software.length,
    publishedSoftware,
    draftSoftware: store.software.length - publishedSoftware,
    featuredSoftware,
    totalCategories: store.categories.length,
    totalDownloads,
    brokenLinks,
    unreadMessages,
    latestUploads,
    topDownloads,
    categoryBreakdown,
  };
}

async function startServer() {
  loadStore();
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Basic safe security headers (omitting X-Frame-Options for AI Studio iframe preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '5mb' }));

  // ========================================================================
  // PUBLIC ROUTES
  // ========================================================================

  app.get('/api/public/catalog', (_req, res) => {
    const store = loadStore();
    res.json({
      settings: store.settings,
      banners: [...store.banners]
        .filter((b) => b.active)
        .sort((a, b) => a.sortOrder - b.sortOrder),
      categories: [...store.categories].sort((a, b) => a.sortOrder - b.sortOrder),
      software: store.software.filter((s) => s.published),
    });
  });

  app.get('/api/public/software/:slug', (req, res) => {
    const store = loadStore();
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const item = store.software.find((s) => s.published && s.slug.toLowerCase() === slug);
    if (!item) {
      res.status(404).json({ error: 'Software listing not found.' });
      return;
    }
    const related = store.software
      .filter((s) => s.published && s.categoryId === item.categoryId && s.id !== item.id)
      .sort((a, b) => b.downloadCount - a.downloadCount)
      .slice(0, 3);
    res.json({ software: item, related });
  });

  app.post('/api/public/software/:id/download', (req, res) => {
    const store = loadStore();
    const id = String(req.params.id || '').trim();
    const index = store.software.findIndex((s) => s.id === id && s.published);
    if (index === -1) {
      res.status(404).json({ error: 'Published software not found.' });
      return;
    }
    const item = store.software[index];

    let mode: 'uploaded' | 'external' | 'none' = 'none';
    let url = '';
    if (item.uploadedFileName) {
      const safePath = resolveSafeFilePath(UPLOADS_DIR, item.uploadedFileName);
      if (safePath && fs.existsSync(safePath)) {
        mode = 'uploaded';
        url = `/api/files/download/${encodeURIComponent(item.id)}`;
      }
    }
    if (mode === 'none') {
      const safeUrl = sanitizeExternalUrl(item.externalDownloadUrl);
      if (safeUrl) {
        mode = 'external';
        url = safeUrl;
      }
    }

    if (mode === 'none') {
      res.status(400).json({ error: 'Download file or link is temporarily unavailable.' });
      return;
    }

    const updatedItem: SoftwareItem = {
      ...item,
      downloadCount: (item.downloadCount || 0) + 1,
    };
    const nextSoftware = [...store.software];
    nextSoftware[index] = updatedItem;

    const nextEvents = [
      ...store.downloadEvents.slice(-4999),
      {
        id: crypto.randomUUID(),
        softwareId: item.id,
        timestamp: new Date().toISOString(),
      },
    ];

    saveStore({
      ...store,
      software: nextSoftware,
      downloadEvents: nextEvents,
    });

    res.json({
      downloadCount: updatedItem.downloadCount,
      mode,
      url,
      fileName: sanitizeDownloadFilename(item.uploadedOriginalName || `${item.slug}-${item.version}`),
    });
  });

  app.get('/api/files/download/:id', (req, res) => {
    const store = loadStore();
    const id = String(req.params.id || '').trim();
    const item = store.software.find((s) => s.id === id && s.published);
    if (!item || !item.uploadedFileName) {
      res.status(404).json({ error: 'Uploaded installer file not found.' });
      return;
    }
    const safePath = resolveSafeFilePath(UPLOADS_DIR, item.uploadedFileName);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Installer file is missing from storage.' });
      return;
    }
    const downloadName = sanitizeDownloadFilename(item.uploadedOriginalName || item.uploadedFileName);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(safePath, downloadName);
  });

  app.get('/api/uploads/:filename', (req, res) => {
    const rawName = String(req.params.filename || '');
    const ext = path.extname(rawName).toLowerCase();
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      res.status(404).end();
      return;
    }
    const safePath = resolveSafeFilePath(UPLOADS_DIR, rawName);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(safePath);
  });

  app.post('/api/public/contact', (req, res) => {
    const ip = req.ip || 'unknown';
    const check = contactLimiter.check(ip);
    if (!check.allowed) {
      res.status(429).json({
        error: `Too many messages sent. Please wait ${check.retryAfterSeconds} seconds before trying again.`,
      });
      return;
    }
    const parsed = contactPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid message details.' });
      return;
    }
    contactLimiter.recordFailure(ip);
    const store = loadStore();
    const msg = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      ...parsed.data,
      createdAt: new Date().toISOString(),
      read: false,
    };
    saveStore({
      ...store,
      contactMessages: [msg, ...store.contactMessages].slice(0, 200),
    });
    res.status(201).json({ ok: true, id: msg.id });
  });

  // ========================================================================
  // ADMIN AUTH ROUTES
  // ========================================================================

  app.get('/api/admin/status', (req, res) => {
    const store = loadStore();
    const envCreds = getEnvAdminCredentials();
    const session = getValidSession(req);
    const setupRequired = !envCreds && !store.adminAccount;
    res.json({
      setupRequired,
      envConfigured: Boolean(envCreds),
      authenticated: Boolean(session),
      username: session?.username,
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    const store = loadStore();
    if (getEnvAdminCredentials() || store.adminAccount) {
      res.status(409).json({ error: 'Admin account is already configured. Please sign in.' });
      return;
    }
    const schema = z.object({
      username: z
        .string()
        .trim()
        .min(3)
        .max(40)
        .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, dots, underscores, or hyphens.'),
      password: z
        .string()
        .min(8, 'Password must be at least 8 characters long.')
        .max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup fields.' });
      return;
    }
    const now = new Date().toISOString();
    const passwordHash = hashPassword(parsed.data.password);
    saveStore({
      ...store,
      adminAccount: {
        username: parsed.data.username,
        passwordHash,
        createdAt: now,
        updatedAt: now,
      },
    });
    const session = issueSession(parsed.data.username);
    res.status(201).json({
      token: session.token,
      username: session.username,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const limitCheck = loginLimiter.check(ip);
    if (!limitCheck.allowed) {
      res.setHeader('Retry-After', String(limitCheck.retryAfterSeconds));
      res.status(429).json({
        error: `Too many failed login attempts. Try again in ${limitCheck.retryAfterSeconds} seconds.`,
        retryAfterSeconds: limitCheck.retryAfterSeconds,
      });
      return;
    }

    const schema = z.object({
      username: z.string().trim().min(1).max(80),
      password: z.string().min(1).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter both username and password.' });
      return;
    }

    const store = loadStore();
    const envCreds = getEnvAdminCredentials();
    let authenticated = false;
    let resolvedUsername = parsed.data.username;

    if (envCreds) {
      const userOk = timingSafeStringEqual(parsed.data.username.toLowerCase(), envCreds.username.toLowerCase());
      const passOk = timingSafeStringEqual(parsed.data.password, envCreds.password);
      authenticated = userOk && passOk;
      resolvedUsername = envCreds.username;
    } else if (store.adminAccount) {
      const userOk = timingSafeStringEqual(
        parsed.data.username.toLowerCase(),
        store.adminAccount.username.toLowerCase(),
      );
      const passOk = verifyPassword(parsed.data.password, store.adminAccount.passwordHash);
      authenticated = userOk && passOk;
      resolvedUsername = store.adminAccount.username;
    } else {
      res.status(409).json({ error: 'Admin setup is required before signing in.' });
      return;
    }

    if (!authenticated) {
      loginLimiter.recordFailure(ip);
      const after = loginLimiter.check(ip);
      res.status(401).json({
        error:
          after.remaining > 0
            ? `Invalid username or password. ${after.remaining} attempt${after.remaining === 1 ? '' : 's'} remaining.`
            : `Too many failed login attempts. Try again in ${after.retryAfterSeconds} seconds.`,
        remainingAttempts: after.remaining,
        retryAfterSeconds: after.retryAfterSeconds,
      });
      return;
    }

    loginLimiter.reset(ip);
    const session = issueSession(resolvedUsername);
    res.json({
      token: session.token,
      username: session.username,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/logout', (req, res) => {
    const token = getBearerToken(req);
    if (token) sessions.delete(token);
    res.json({ ok: true });
  });

  app.post('/api/admin/change-password', requireAdmin, (req, res) => {
    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      res.status(400).json({
        error: 'Admin password is managed by environment secrets. Update ADMIN_PASSWORD in Settings → Secrets.',
      });
      return;
    }
    const store = loadStore();
    if (!store.adminAccount) {
      res.status(400).json({ error: 'No stored admin account found.' });
      return;
    }
    const schema = z.object({
      currentPassword: z.string().min(1).max(128),
      newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password input.' });
      return;
    }
    if (!verifyPassword(parsed.data.currentPassword, store.adminAccount.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    const now = new Date().toISOString();
    saveStore({
      ...store,
      adminAccount: {
        ...store.adminAccount,
        passwordHash: hashPassword(parsed.data.newPassword),
        updatedAt: now,
      },
    });
    // Revoke existing sessions and issue a fresh token for current admin
    sessions.clear();
    const session = issueSession(store.adminAccount.username);
    res.json({ ok: true, token: session.token, expiresAt: session.expiresAt });
  });

  // ========================================================================
  // PROTECTED ADMIN API
  // ========================================================================

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const store = loadStore();
    res.json({
      stats: buildStats(),
      settings: store.settings,
      banners: [...store.banners].sort((a, b) => a.sortOrder - b.sortOrder),
      categories: [...store.categories].sort((a, b) => a.sortOrder - b.sortOrder),
      software: [...store.software].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)),
      messages: store.contactMessages,
    });
  });

  // Software CRUD
  app.post('/api/admin/software', requireAdmin, (req, res) => {
    const parsed = softwarePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid software fields.' });
      return;
    }
    const store = loadStore();
    const categoryExists = store.categories.some((c) => c.id === parsed.data.categoryId);
    if (!categoryExists) {
      res.status(400).json({ error: 'Selected category does not exist.' });
      return;
    }

    const baseSlug = slugify(parsed.data.slug || parsed.data.name) || `software-${Date.now()}`;
    let finalSlug = baseSlug;
    let suffix = 2;
    while (store.software.some((s) => s.slug === finalSlug)) {
      finalSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const now = new Date().toISOString();
    const created: SoftwareItem = {
      id: `sw-${crypto.randomUUID().slice(0, 8)}`,
      ...parsed.data,
      slug: finalSlug,
      screenshots: parsed.data.screenshots.filter(Boolean),
      downloadCount: 0,
      uploadedAt: now,
      updatedAt: now,
      linkStatus: { status: 'unchecked' },
    };

    saveStore({ ...store, software: [created, ...store.software] });
    res.status(201).json({ software: created, stats: buildStats() });
  });

  app.put('/api/admin/software/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const parsed = softwarePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid software fields.' });
      return;
    }
    const store = loadStore();
    const index = store.software.findIndex((s) => s.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Software listing not found.' });
      return;
    }
    if (!store.categories.some((c) => c.id === parsed.data.categoryId)) {
      res.status(400).json({ error: 'Selected category does not exist.' });
      return;
    }

    const existing = store.software[index];
    const baseSlug = slugify(parsed.data.slug || parsed.data.name) || existing.slug;
    let finalSlug = baseSlug;
    let suffix = 2;
    while (store.software.some((s) => s.slug === finalSlug && s.id !== id)) {
      finalSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const updated: SoftwareItem = {
      ...existing,
      ...parsed.data,
      slug: finalSlug,
      screenshots: parsed.data.screenshots.filter(Boolean),
      uploadedFileName:
        parsed.data.uploadedFileName === ''
          ? undefined
          : (parsed.data.uploadedFileName ?? existing.uploadedFileName),
      uploadedOriginalName:
        parsed.data.uploadedFileName === ''
          ? undefined
          : (parsed.data.uploadedOriginalName ?? existing.uploadedOriginalName),
      uploadedFileSizeBytes:
        parsed.data.uploadedFileName === ''
          ? undefined
          : (parsed.data.uploadedFileSizeBytes ?? existing.uploadedFileSizeBytes),
      linkStatus:
        parsed.data.externalDownloadUrl !== existing.externalDownloadUrl
          ? { status: 'unchecked' }
          : existing.linkStatus,
      updatedAt: new Date().toISOString(),
    };

    const nextSoftware = [...store.software];
    nextSoftware[index] = updated;
    saveStore({ ...store, software: nextSoftware });
    res.json({ software: updated, stats: buildStats() });
  });

  app.patch('/api/admin/software/:id/flags', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const schema = z.object({
      published: z.boolean().optional(),
      featured: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid flag payload.' });
      return;
    }
    const store = loadStore();
    const index = store.software.findIndex((s) => s.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Software listing not found.' });
      return;
    }
    const updated: SoftwareItem = {
      ...store.software[index],
      published: parsed.data.published ?? store.software[index].published,
      featured: parsed.data.featured ?? store.software[index].featured,
      updatedAt: new Date().toISOString(),
    };
    const nextSoftware = [...store.software];
    nextSoftware[index] = updated;
    saveStore({ ...store, software: nextSoftware });
    res.json({ software: updated, stats: buildStats() });
  });

  app.delete('/api/admin/software/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const store = loadStore();
    const target = store.software.find((s) => s.id === id);
    if (!target) {
      res.status(404).json({ error: 'Software listing not found.' });
      return;
    }
    if (target.uploadedFileName) {
      const safePath = resolveSafeFilePath(UPLOADS_DIR, target.uploadedFileName);
      if (safePath && fs.existsSync(safePath)) {
        try {
          fs.unlinkSync(safePath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
    saveStore({
      ...store,
      software: store.software.filter((s) => s.id !== id),
    });
    res.json({ ok: true, stats: buildStats() });
  });

  // Categories CRUD
  app.post('/api/admin/categories', requireAdmin, (req, res) => {
    const parsed = categoryPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category.' });
      return;
    }
    const store = loadStore();
    const baseSlug = slugify(parsed.data.slug || parsed.data.name) || `category-${Date.now()}`;
    if (store.categories.some((c) => c.slug === baseSlug)) {
      res.status(409).json({ error: 'A category with that name or slug already exists.' });
      return;
    }
    const now = new Date().toISOString();
    const created: Category = {
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      name: parsed.data.name,
      slug: baseSlug,
      description: parsed.data.description,
      sortOrder: parsed.data.sortOrder,
      createdAt: now,
      updatedAt: now,
    };
    saveStore({ ...store, categories: [...store.categories, created] });
    res.status(201).json({ category: created, stats: buildStats() });
  });

  app.put('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const parsed = categoryPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category.' });
      return;
    }
    const store = loadStore();
    const index = store.categories.findIndex((c) => c.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const slug = slugify(parsed.data.slug || parsed.data.name) || store.categories[index].slug;
    if (store.categories.some((c) => c.slug === slug && c.id !== id)) {
      res.status(409).json({ error: 'Another category already uses this slug.' });
      return;
    }
    const updated: Category = {
      ...store.categories[index],
      name: parsed.data.name,
      slug,
      description: parsed.data.description,
      sortOrder: parsed.data.sortOrder,
      updatedAt: new Date().toISOString(),
    };
    const next = [...store.categories];
    next[index] = updated;
    saveStore({ ...store, categories: next });
    res.json({ category: updated, stats: buildStats() });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const store = loadStore();
    if (store.software.some((s) => s.categoryId === id)) {
      res.status(409).json({
        error: 'Cannot delete a category that still contains software. Move or delete those listings first.',
      });
      return;
    }
    if (!store.categories.some((c) => c.id === id)) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    saveStore({
      ...store,
      categories: store.categories.filter((c) => c.id !== id),
    });
    res.json({ ok: true, stats: buildStats() });
  });

  // Settings
  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const parsed = settingsPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings.' });
      return;
    }
    const store = loadStore();
    const settings = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    saveStore({ ...store, settings });
    res.json({ settings });
  });

  // Banners CRUD
  app.post('/api/admin/banners', requireAdmin, (req, res) => {
    const parsed = bannerPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid banner fields.' });
      return;
    }
    const store = loadStore();
    const created: Banner = {
      id: `banner-${crypto.randomUUID().slice(0, 8)}`,
      ...parsed.data,
    };
    saveStore({ ...store, banners: [...store.banners, created] });
    res.status(201).json({ banner: created });
  });

  app.put('/api/admin/banners/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const parsed = bannerPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid banner fields.' });
      return;
    }
    const store = loadStore();
    const index = store.banners.findIndex((b) => b.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Banner not found.' });
      return;
    }
    const updated: Banner = { ...store.banners[index], ...parsed.data };
    const next = [...store.banners];
    next[index] = updated;
    saveStore({ ...store, banners: next });
    res.json({ banner: updated });
  });

  app.delete('/api/admin/banners/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const store = loadStore();
    saveStore({ ...store, banners: store.banners.filter((b) => b.id !== id) });
    res.json({ ok: true });
  });

  // Contact messages
  app.patch('/api/admin/messages/:id/read', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const store = loadStore();
    const index = store.contactMessages.findIndex((m) => m.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    const next = [...store.contactMessages];
    next[index] = { ...next[index], read: Boolean(req.body?.read ?? true) };
    saveStore({ ...store, contactMessages: next });
    res.json({ message: next[index], stats: buildStats() });
  });

  app.delete('/api/admin/messages/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const store = loadStore();
    saveStore({
      ...store,
      contactMessages: store.contactMessages.filter((m) => m.id !== id),
    });
    res.json({ ok: true, stats: buildStats() });
  });

  // Uploads
  app.post('/api/admin/upload/image', requireAdmin, (req, res) => {
    uploadImage.single('file')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Image upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }
      res.status(201).json({
        url: `/api/uploads/${encodeURIComponent(req.file.filename)}`,
        fileName: req.file.filename,
        sizeBytes: req.file.size,
      });
    });
  });

  app.post('/api/admin/upload/installer', requireAdmin, (req, res) => {
    uploadInstaller.single('file')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Installer upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No installer file provided.' });
        return;
      }
      res.status(201).json({
        uploadedFileName: req.file.filename,
        uploadedOriginalName: sanitizeDownloadFilename(req.file.originalname),
        uploadedFileSizeBytes: req.file.size,
        formattedSize: formatBytes(req.file.size),
      });
    });
  });

  // SSRF-Safe Link Health Checking
  app.post('/api/admin/check-link', requireAdmin, async (req, res) => {
    const url = String(req.body?.url || '').trim();
    if (!url) {
      res.status(400).json({ error: 'Provide a URL to check.' });
      return;
    }
    const result = await checkRemoteUrlHealth(url);
    res.json({ ...result, checkedAt: new Date().toISOString() });
  });

  app.post('/api/admin/check-all-links', requireAdmin, async (_req, res) => {
    const store = loadStore();
    const checkedAt = new Date().toISOString();
    const updatedSoftware: SoftwareItem[] = [];

    for (const item of store.software) {
      if (!item.externalDownloadUrl) {
        updatedSoftware.push({
          ...item,
          linkStatus: item.uploadedFileName
            ? { status: 'ok', message: 'Hosted file available.', checkedAt }
            : { status: 'unchecked', message: 'No download source configured.', checkedAt },
        });
        continue;
      }
      const result = await checkRemoteUrlHealth(item.externalDownloadUrl);
      updatedSoftware.push({
        ...item,
        linkStatus: { ...result, checkedAt },
      });
    }

    saveStore({ ...store, software: updatedSoftware });
    res.json({ software: updatedSoftware, stats: buildStats() });
  });

  // Backup & Restore (excludes password hash)
  app.get('/api/admin/backup', requireAdmin, (_req, res) => {
    const store = loadStore();
    const backup = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
      settings: store.settings,
      banners: store.banners,
      categories: store.categories,
      software: store.software,
      downloadEvents: store.downloadEvents,
    };
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="software-hub-backup-${stamp}.json"`);
    res.send(JSON.stringify(backup, null, 2));
  });

  app.post('/api/admin/restore', requireAdmin, (req, res) => {
    const parsed = backupRestoreSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: `Invalid backup file: ${parsed.error.issues[0]?.message || 'schema mismatch.'}`,
      });
      return;
    }
    const store = loadStore();
    const now = new Date().toISOString();
    saveStore({
      ...store,
      settings: { ...parsed.data.settings, updatedAt: now },
      banners: parsed.data.banners,
      categories: parsed.data.categories.map((c) => ({
        ...c,
        slug: slugify(c.slug) || c.id,
        createdAt: c.createdAt || now,
        updatedAt: c.updatedAt || now,
      })),
      software: parsed.data.software.map((s) => ({
        ...s,
        slug: slugify(s.slug) || s.id,
        screenshots: s.screenshots.filter(Boolean),
        uploadedAt: s.uploadedAt || now,
        updatedAt: s.updatedAt || now,
      })),
      downloadEvents: parsed.data.downloadEvents ?? store.downloadEvents,
    });
    res.json({
      ok: true,
      restored: {
        categories: parsed.data.categories.length,
        software: parsed.data.software.length,
        banners: parsed.data.banners.length,
      },
      stats: buildStats(),
    });
  });

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Mount Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Software Hub running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Software Hub server:', err);
  process.exit(1);
});
