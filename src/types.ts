export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface SystemRequirements {
  os: string;
  processor: string;
  memory: string;
  storage: string;
  graphics?: string;
}

export interface SoftwareLinkStatus {
  status: 'ok' | 'redirect' | 'broken' | 'blocked' | 'timeout' | 'unchecked';
  httpCode?: number;
  message?: string;
  checkedAt?: string;
}

export interface SoftwareItem {
  id: string;
  name: string;
  slug: string;
  developer: string;
  categoryId: string;
  version: string;
  fileSize: string;
  osList: string[];
  summary: string;
  description: string;
  features: string[];
  requirements: SystemRequirements;
  logoUrl: string;
  screenshots: string[];
  externalDownloadUrl: string;
  uploadedFileName?: string;
  uploadedOriginalName?: string;
  uploadedFileSizeBytes?: number;
  officialWebsite: string;
  published: boolean;
  featured: boolean;
  downloadCount: number;
  uploadedAt: string;
  updatedAt: string;
  linkStatus?: SoftwareLinkStatus;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  ctaText: string;
  ctaUrl: string;
  active: boolean;
  sortOrder: number;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  logoUrl: string;
  heroHeadline: string;
  heroSubtitle: string;
  aboutContent: string;
  contactEmail: string;
  contactContent: string;
  privacyContent: string;
  termsContent: string;
  updatedAt: string;
}

export interface DownloadEvent {
  id: string;
  softwareId: string;
  timestamp: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface PublicCatalogResponse {
  settings: SiteSettings;
  banners: Banner[];
  categories: Category[];
  software: SoftwareItem[];
}

export interface AdminStats {
  totalSoftware: number;
  publishedSoftware: number;
  draftSoftware: number;
  featuredSoftware: number;
  totalCategories: number;
  totalDownloads: number;
  brokenLinks: number;
  unreadMessages: number;
  latestUploads: SoftwareItem[];
  topDownloads: SoftwareItem[];
  categoryBreakdown: { categoryId: string; name: string; count: number; downloads: number }[];
}

export interface AdminStatusResponse {
  setupRequired: boolean;
  envConfigured: boolean;
  authenticated: boolean;
  username?: string;
}

export interface CatalogBackupPayload {
  exportedAt: string;
  schemaVersion: number;
  settings: SiteSettings;
  banners: Banner[];
  categories: Category[];
  software: SoftwareItem[];
  downloadEvents: DownloadEvent[];
}
