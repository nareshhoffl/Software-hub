import test from 'node:test';
import assert from 'node:assert/strict';
import type { SoftwareItem } from '../types.ts';
import {
  filterAndSortSoftware,
  formatBytes,
  formatCompactNumber,
  paginate,
  sanitizeExternalUrl,
  slugify,
} from './catalog.ts';

const SAMPLE_ITEMS: SoftwareItem[] = [
  {
    id: '1',
    name: 'Alpha Studio',
    slug: 'alpha-studio',
    developer: 'Alpha Inc',
    categoryId: 'cat-dev',
    version: '1.0',
    fileSize: '50 MB',
    osList: ['Windows', 'Linux'],
    summary: 'Code editor tool',
    description: 'Full IDE for modern developers',
    features: ['Git'],
    requirements: { os: 'Win 10', processor: '2GHz', memory: '4GB', storage: '200MB' },
    logoUrl: '',
    screenshots: [],
    externalDownloadUrl: 'https://example.com/alpha',
    officialWebsite: 'https://example.com',
    published: true,
    featured: true,
    downloadCount: 500,
    uploadedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: '2',
    name: 'Beta Shield',
    slug: 'beta-shield',
    developer: 'Beta Sec',
    categoryId: 'cat-sec',
    version: '2.1',
    fileSize: '20 MB',
    osList: ['Android'],
    summary: 'Antivirus scanner',
    description: 'Mobile malware protection',
    features: ['Realtime'],
    requirements: { os: 'Android 10', processor: 'ARM64', memory: '2GB', storage: '100MB' },
    logoUrl: '',
    screenshots: [],
    externalDownloadUrl: 'https://example.com/beta',
    officialWebsite: 'https://example.com',
    published: true,
    featured: false,
    downloadCount: 1800,
    uploadedAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  },
  {
    id: '3',
    name: 'Draft CAD',
    slug: 'draft-cad',
    developer: 'CAD Lab',
    categoryId: 'cat-dev',
    version: '0.9',
    fileSize: '120 MB',
    osList: ['Windows'],
    summary: 'Unpublished beta',
    description: 'Draft software',
    features: [],
    requirements: { os: 'Win 11', processor: '4GHz', memory: '8GB', storage: '1GB' },
    logoUrl: '',
    screenshots: [],
    externalDownloadUrl: 'https://example.com/draft',
    officialWebsite: 'https://example.com',
    published: false,
    featured: false,
    downloadCount: 9999,
    uploadedAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
];

test('slugify generates clean lowercase URL slugs', () => {
  assert.equal(slugify('Visual Studio Code 2026!'), 'visual-studio-code-2026');
  assert.equal(slugify('  7-Zip & Tools  '), '7-zip-tools');
});

test('filterAndSortSoftware hides drafts by default and sorts accurately', () => {
  const latest = filterAndSortSoftware(SAMPLE_ITEMS, { sortBy: 'latest' });
  assert.deepEqual(latest.map((i) => i.id), ['2', '1']);

  const popular = filterAndSortSoftware(SAMPLE_ITEMS, { sortBy: 'popular' });
  assert.deepEqual(popular.map((i) => i.id), ['2', '1']);

  const withDrafts = filterAndSortSoftware(SAMPLE_ITEMS, { publishedOnly: false, sortBy: 'popular' });
  assert.deepEqual(withDrafts.map((i) => i.id), ['3', '2', '1']);
});

test('filterAndSortSoftware filters by search query, category, and OS', () => {
  assert.equal(filterAndSortSoftware(SAMPLE_ITEMS, { query: 'malware' })[0]?.id, '2');
  assert.equal(filterAndSortSoftware(SAMPLE_ITEMS, { categoryId: 'cat-dev' }).length, 1);
  assert.equal(filterAndSortSoftware(SAMPLE_ITEMS, { os: 'android' })[0]?.id, '2');
});

test('paginate bounds page numbers cleanly', () => {
  const result = paginate([1, 2, 3, 4, 5], 99, 2);
  assert.equal(result.page, 3);
  assert.equal(result.totalPages, 3);
  assert.deepEqual(result.items, [5]);
  assert.equal(result.hasPrev, true);
  assert.equal(result.hasNext, false);
});

test('sanitizeExternalUrl blocks dangerous schemes and protocol-relative links', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<h1>hi</h1>'), null);
  assert.equal(sanitizeExternalUrl('//evil.example/x'), null);
  assert.equal(sanitizeExternalUrl('https://code.visualstudio.com/'), 'https://code.visualstudio.com/');
  assert.equal(sanitizeExternalUrl('/api/uploads/logo.png'), '/api/uploads/logo.png');
});

test('formatBytes and formatCompactNumber produce human labels', () => {
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(1024 * 1024 * 48), '48 MB');
  assert.equal(formatCompactNumber(14500), '14.5K');
  assert.equal(formatCompactNumber(2_300_000), '2.3M');
});
