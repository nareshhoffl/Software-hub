import type {
  AdminStats,
  AdminStatusResponse,
  Banner,
  Category,
  ContactMessage,
  PublicCatalogResponse,
  SiteSettings,
  SoftwareItem,
} from '../types.ts';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok) {
    const errMsg =
      payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${res.status})`;
    const err = new Error(errMsg) as Error & { status?: number; data?: unknown };
    err.status = res.status;
    err.data = payload;
    throw err;
  }
  return payload as T;
}

function authHeaders(token: string | null, isJson = true): HeadersInit {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (isJson) headers['Content-Type'] = 'application/json';
  return headers;
}

export const api = {
  // Public
  async getPublicCatalog(): Promise<PublicCatalogResponse> {
    const res = await fetch('/api/public/catalog');
    return parseJsonOrThrow<PublicCatalogResponse>(res);
  },

  async getSoftwareBySlug(slug: string): Promise<{ software: SoftwareItem; related: SoftwareItem[] }> {
    const res = await fetch(`/api/public/software/${encodeURIComponent(slug)}`);
    return parseJsonOrThrow(res);
  },

  async triggerDownload(id: string): Promise<{
    downloadCount: number;
    mode: 'uploaded' | 'external';
    url: string;
    fileName: string;
  }> {
    const res = await fetch(`/api/public/software/${encodeURIComponent(id)}/download`, {
      method: 'POST',
    });
    return parseJsonOrThrow(res);
  },

  async submitContact(data: { name: string; email: string; subject: string; message: string }): Promise<{ ok: true }> {
    const res = await fetch('/api/public/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return parseJsonOrThrow(res);
  },

  // Admin auth
  async getAdminStatus(token: string | null): Promise<AdminStatusResponse> {
    const res = await fetch('/api/admin/status', {
      headers: authHeaders(token, false),
    });
    return parseJsonOrThrow(res);
  },

  async setupAdmin(username: string, password: string): Promise<{ token: string; username: string; expiresAt: number }> {
    const res = await fetch('/api/admin/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    return parseJsonOrThrow(res);
  },

  async loginAdmin(username: string, password: string): Promise<{ token: string; username: string; expiresAt: number }> {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    return parseJsonOrThrow(res);
  },

  async logoutAdmin(token: string | null): Promise<void> {
    if (!token) return;
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: authHeaders(token, false),
    }).catch(() => {});
  },

  async changePassword(
    token: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ ok: true; token: string; expiresAt: number }> {
    const res = await fetch('/api/admin/change-password', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    return parseJsonOrThrow(res);
  },

  // Admin data
  async getAdminOverview(token: string): Promise<{
    stats: AdminStats;
    settings: SiteSettings;
    banners: Banner[];
    categories: Category[];
    software: SoftwareItem[];
    messages: ContactMessage[];
  }> {
    const res = await fetch('/api/admin/overview', {
      headers: authHeaders(token, false),
    });
    return parseJsonOrThrow(res);
  },

  async createSoftware(
    token: string,
    payload: Omit<SoftwareItem, 'id' | 'downloadCount' | 'uploadedAt' | 'updatedAt' | 'linkStatus'>,
  ): Promise<{ software: SoftwareItem; stats: AdminStats }> {
    const res = await fetch('/api/admin/software', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },

  async updateSoftware(
    token: string,
    id: string,
    payload: Omit<SoftwareItem, 'id' | 'downloadCount' | 'uploadedAt' | 'updatedAt' | 'linkStatus'>,
  ): Promise<{ software: SoftwareItem; stats: AdminStats }> {
    const res = await fetch(`/api/admin/software/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },

  async toggleSoftwareFlags(
    token: string,
    id: string,
    flags: { published?: boolean; featured?: boolean },
  ): Promise<{ software: SoftwareItem; stats: AdminStats }> {
    const res = await fetch(`/api/admin/software/${encodeURIComponent(id)}/flags`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify(flags),
    });
    return parseJsonOrThrow(res);
  },

  async deleteSoftware(token: string, id: string): Promise<{ ok: true; stats: AdminStats }> {
    const res = await fetch(`/api/admin/software/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(token, false),
    });
    return parseJsonOrThrow(res);
  },

  async createCategory(
    token: string,
    payload: { name: string; slug?: string; description: string; sortOrder: number },
  ): Promise<{ category: Category; stats: AdminStats }> {
    const res = await fetch('/api/admin/categories', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },

  async updateCategory(
    token: string,
    id: string,
    payload: { name: string; slug?: string; description: string; sortOrder: number },
  ): Promise<{ category: Category; stats: AdminStats }> {
    const res = await fetch(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },

  async deleteCategory(token: string, id: string): Promise<{ ok: true; stats: AdminStats }> {
    const res = await fetch(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(token, false),
    });
    return parseJsonOrThrow(res);
  },

  async updateSettings(
    token: string,
    settings: Omit<SiteSettings, 'updatedAt'>,
  ): Promise<{ settings: SiteSettings }> {
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(settings),
    });
    return parseJsonOrThrow(res);
  },

  async createBanner(token: string, payload: Omit<Banner, 'id'>): Promise<{ banner: Banner }> {
    const res = await fetch('/api/admin/banners', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },

  async updateBanner(token: string, id: string, payload: Omit<Banner, 'id'>): Promise<{ banner: Banner }> {
    const res = await fetch(`/api/admin/banners/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },

  async deleteBanner(token: string, id: string): Promise<{ ok: true }> {
    const res = await fetch(`/api/admin/banners/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(token, false),
    });
    return parseJsonOrThrow(res);
  },

  async markMessageRead(token: string, id: string, read: boolean): Promise<{ message: ContactMessage; stats: AdminStats }> {
    const res = await fetch(`/api/admin/messages/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ read }),
    });
    return parseJsonOrThrow(res);
  },

  async deleteMessage(token: string, id: string): Promise<{ ok: true; stats: AdminStats }> {
    const res = await fetch(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(token, false),
    });
    return parseJsonOrThrow(res);
  },

  async uploadImage(token: string, file: File): Promise<{ url: string; fileName: string; sizeBytes: number }> {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/admin/upload/image', {
      method: 'POST',
      headers: authHeaders(token, false),
      body: form,
    });
    return parseJsonOrThrow(res);
  },

  async uploadInstaller(
    token: string,
    file: File,
  ): Promise<{
    uploadedFileName: string;
    uploadedOriginalName: string;
    uploadedFileSizeBytes: number;
    formattedSize: string;
  }> {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/admin/upload/installer', {
      method: 'POST',
      headers: authHeaders(token, false),
      body: form,
    });
    return parseJsonOrThrow(res);
  },

  async checkLink(token: string, url: string): Promise<{
    status: 'ok' | 'redirect' | 'broken' | 'blocked' | 'timeout';
    httpCode?: number;
    message: string;
    checkedAt: string;
  }> {
    const res = await fetch('/api/admin/check-link', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ url }),
    });
    return parseJsonOrThrow(res);
  },

  async checkAllLinks(token: string): Promise<{ software: SoftwareItem[]; stats: AdminStats }> {
    const res = await fetch('/api/admin/check-all-links', {
      method: 'POST',
      headers: authHeaders(token, false),
    });
    return parseJsonOrThrow(res);
  },

  async downloadBackup(token: string): Promise<Blob> {
    const res = await fetch('/api/admin/backup', {
      headers: authHeaders(token, false),
    });
    if (!res.ok) throw new Error('Backup download failed.');
    return res.blob();
  },

  async restoreBackup(
    token: string,
    payload: unknown,
  ): Promise<{ ok: true; restored: { categories: number; software: number; banners: number }; stats: AdminStats }> {
    const res = await fetch('/api/admin/restore', {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },
};
