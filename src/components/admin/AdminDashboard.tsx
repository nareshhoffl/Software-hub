import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CloudUpload,
  ExternalLink,
  FileText,
  FolderTree,
  Globe,
  LayoutDashboard,
  Link2,
  LogOut,
  Mail,
  Menu,
  Package,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AdminStats,
  Banner,
  Category,
  ContactMessage,
  SiteSettings,
  SoftwareItem,
} from '../../types.ts';
import { api } from '../../lib/api.ts';
import {
  logOutFirebase,
  signInWithGoogle,
  syncCatalogToFirestore,
  auth,
} from '../../lib/firebase.ts';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { formatCompactNumber, formatDate, formatNumber } from '../../utils/catalog.ts';
import { SoftwareFormModal } from './SoftwareFormModal.tsx';

type AdminTab =
  | 'overview'
  | 'software'
  | 'categories'
  | 'website'
  | 'pages'
  | 'messages'
  | 'system';

interface AdminDashboardProps {
  token: string;
  username: string;
  onTokenRotated: (token: string) => void;
  onLogout: () => void;
  onViewPublic: (path?: string) => void;
  onCatalogMutated: () => void;
}

export function AdminDashboard({
  token,
  username,
  onTokenRotated,
  onLogout,
  onViewPublic,
  onCatalogMutated,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [software, setSoftware] = useState<SoftwareItem[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);

  // Software filters & modal
  const [swQuery, setSwQuery] = useState('');
  const [swFilter, setSwFilter] = useState<'all' | 'published' | 'draft' | 'featured'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSoftware, setEditingSoftware] = useState<SoftwareItem | null>(null);
  const [confirmDeleteSw, setConfirmDeleteSw] = useState<SoftwareItem | null>(null);

  // Category form state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState(10);
  const [editingCat, setEditingCat] = useState<Category | null>(null);

  // Banner form state
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerCtaText, setBannerCtaText] = useState('Explore');
  const [bannerCtaUrl, setBannerCtaUrl] = useState('#latest');
  const [bannerActive, setBannerActive] = useState(true);

  // Security password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [checkingLinks, setCheckingLinks] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Firebase optional Google Admin sync state
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [syncingCloud, setSyncingCloud] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setFbUser(u));
    return unsub;
  }, []);

  const flash = useCallback((kind: 'success' | 'error', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice((prev) => (prev?.text === text ? null : prev)), 4500);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAdminOverview(token);
      setStats(data.stats);
      setSettings(data.settings);
      setBanners(data.banners);
      setCategories(data.categories);
      setSoftware(data.software);
      setMessages(data.messages);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to load dashboard data.';
      if ((err as { status?: number })?.status === 401) {
        onLogout();
        return;
      }
      flash('error', msg);
    } finally {
      setLoading(false);
    }
  }, [token, onLogout, flash]);

  useEffect(() => {
    document.title = 'Admin Dashboard – Software Hub';
    loadData();
  }, [loadData]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const filteredSoftware = useMemo(() => {
    const q = swQuery.trim().toLowerCase();
    return software.filter((item) => {
      if (swFilter === 'published' && !item.published) return false;
      if (swFilter === 'draft' && item.published) return false;
      if (swFilter === 'featured' && !item.featured) return false;
      if (q) {
        const hay = `${item.name} ${item.developer} ${item.version}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [software, swQuery, swFilter]);

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'software', label: 'Software', icon: <Package className="h-4 w-4" /> },
    { id: 'categories', label: 'Categories', icon: <FolderTree className="h-4 w-4" /> },
    { id: 'website', label: 'Website & Banners', icon: <Globe className="h-4 w-4" /> },
    { id: 'pages', label: 'Pages & Legal', icon: <FileText className="h-4 w-4" /> },
    {
      id: 'messages',
      label: 'Messages',
      icon: <Mail className="h-4 w-4" />,
      badge: stats?.unreadMessages || undefined,
    },
    { id: 'system', label: 'Backup & Security', icon: <Archive className="h-4 w-4" /> },
  ];

  // Handlers
  const handleToggleFlag = async (item: SoftwareItem, field: 'published' | 'featured') => {
    try {
      const res = await api.toggleSoftwareFlags(token, item.id, { [field]: !item[field] });
      setSoftware((prev) => prev.map((s) => (s.id === item.id ? res.software : s)));
      setStats(res.stats);
      onCatalogMutated();
      flash('success', `${item.name} updated.`);
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleConfirmDeleteSoftware = async () => {
    if (!confirmDeleteSw) return;
    try {
      const res = await api.deleteSoftware(token, confirmDeleteSw.id);
      setSoftware((prev) => prev.filter((s) => s.id !== confirmDeleteSw.id));
      setStats(res.stats);
      onCatalogMutated();
      flash('success', `${confirmDeleteSw.name} deleted.`);
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setConfirmDeleteSw(null);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCat) {
        const res = await api.updateCategory(token, editingCat.id, {
          name: catName,
          description: catDesc,
          sortOrder: Number(catOrder),
        });
        setCategories((prev) => prev.map((c) => (c.id === editingCat.id ? res.category : c)));
        setStats(res.stats);
        flash('success', `Category "${res.category.name}" updated.`);
      } else {
        const res = await api.createCategory(token, {
          name: catName,
          description: catDesc,
          sortOrder: Number(catOrder),
        });
        setCategories((prev) => [...prev, res.category].sort((a, b) => a.sortOrder - b.sortOrder));
        setStats(res.stats);
        flash('success', `Category "${res.category.name}" added.`);
      }
      setCatName('');
      setCatDesc('');
      setCatOrder(categories.length + 1);
      setEditingCat(null);
      onCatalogMutated();
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Category save failed.');
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    try {
      const res = await api.deleteCategory(token, cat.id);
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      setStats(res.stats);
      onCatalogMutated();
      flash('success', `Category "${cat.name}" removed.`);
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Cannot delete category.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const { updatedAt: _u, ...payload } = settings;
      const res = await api.updateSettings(token, payload);
      setSettings(res.settings);
      onCatalogMutated();
      flash('success', 'Website settings saved and published.');
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createBanner(token, {
        title: bannerTitle,
        subtitle: bannerSubtitle,
        ctaText: bannerCtaText,
        ctaUrl: bannerCtaUrl,
        active: bannerActive,
        sortOrder: banners.length + 1,
      });
      setBanners((prev) => [...prev, res.banner]);
      setBannerTitle('');
      setBannerSubtitle('');
      onCatalogMutated();
      flash('success', 'Banner added.');
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Banner creation failed.');
    }
  };

  const handleToggleBanner = async (b: Banner) => {
    try {
      const res = await api.updateBanner(token, b.id, { ...b, active: !b.active });
      setBanners((prev) => prev.map((x) => (x.id === b.id ? res.banner : x)));
      onCatalogMutated();
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Failed to update banner.');
    }
  };

  const handleDeleteBanner = async (id: string) => {
    try {
      await api.deleteBanner(token, id);
      setBanners((prev) => prev.filter((x) => x.id !== id));
      onCatalogMutated();
      flash('success', 'Banner deleted.');
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Failed to delete banner.');
    }
  };

  const handleCheckAllLinks = async () => {
    setCheckingLinks(true);
    try {
      const res = await api.checkAllLinks(token);
      setSoftware(res.software);
      setStats(res.stats);
      onCatalogMutated();
      flash('success', `Checked all external links. ${res.stats.brokenLinks} flagged.`);
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Link check failed.');
    } finally {
      setCheckingLinks(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const blob = await api.downloadBackup(token);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `software-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flash('success', 'Backup downloaded.');
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Backup failed.');
    }
  };

  const handleRestoreFile = async (file: File) => {
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await api.restoreBackup(token, json);
      await loadData();
      onCatalogMutated();
      flash(
        'success',
        `Restored ${res.restored.software} software listings and ${res.restored.categories} categories.`,
      );
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Restore failed: invalid backup JSON.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.changePassword(token, currentPassword, newPassword);
      onTokenRotated(res.token);
      setCurrentPassword('');
      setNewPassword('');
      flash('success', 'Admin password updated and old sessions revoked.');
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Password change failed.');
    }
  };

  const handleSiteLogoUpload = async (file: File) => {
    if (!settings) return;
    try {
      const res = await api.uploadImage(token, file);
      setSettings({ ...settings, logoUrl: res.url });
      flash('success', 'Logo uploaded. Save Website Settings to publish.');
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Logo upload failed.');
    }
  };

  const handleCloudSync = async () => {
    if (!settings) return;
    setSyncingCloud(true);
    try {
      let currentUser = fbUser;
      if (!currentUser) {
        const cred = await signInWithGoogle();
        currentUser = cred.user;
      }
      const res = await syncCatalogToFirestore(categories, software, settings);
      flash('success', `Synced ${res.syncedCount} records to cloud database.`);
    } catch (err: unknown) {
      flash('error', err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setSyncingCloud(false);
    }
  };

  const renderLinkStatus = (item: SoftwareItem) => {
    const s = item.linkStatus?.status ?? 'unchecked';
    if (s === 'ok') return <span className="text-xs text-emerald-400">Reachable</span>;
    if (s === 'redirect') return <span className="text-xs text-sky-400">Redirect</span>;
    if (s === 'broken' || s === 'timeout') {
      return <span className="text-xs text-amber-400">Broken</span>;
    }
    if (s === 'blocked') return <span className="text-xs text-red-400">Blocked</span>;
    return <span className="text-xs text-slate-500">Unchecked</span>;
  };

  const maxTopDownloads = Math.max(
    1,
    ...(stats?.topDownloads.map((s) => s.downloadCount) ?? [1]),
  );

  return (
    <div className="min-h-screen bg-[#05070B] text-slate-100 flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col border-r border-slate-800/80 bg-[#070B12] sticky top-0 h-screen">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-slate-800/80">
          <span className="font-display text-base font-bold text-white truncate">
            {settings?.siteName ?? 'Software Hub'}
          </span>
        </div>

        <nav aria-label="Admin sections" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-[#0F172A] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge ? (
                <span className="font-mono text-xs tabular-nums text-blue-200">{item.badge}</span>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="border-t border-slate-800/80 p-3 space-y-1">
          <button
            type="button"
            onClick={() => onViewPublic('/')}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-[#0F172A] hover:text-white cursor-pointer"
          >
            <ExternalLink className="h-4 w-4" />
            <span>View Public Site</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-red-950/40 hover:text-red-300 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#05070B]/95 backdrop-blur-md px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open admin menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-lg border border-slate-800 p-2 text-slate-200 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="text-sm text-slate-400 truncate">
              Admin <span aria-hidden="true">/</span>{' '}
              <span className="font-medium text-white">
                {navItems.find((n) => n.id === tab)?.label}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-400">Signed in as {username}</span>
            <button
              type="button"
              onClick={() => {
                setEditingSoftware(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Software</span>
            </button>
          </div>
        </header>

        {/* Notice banner */}
        {notice && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4">
            <div
              role="status"
              className={`rounded-lg border px-4 py-2.5 text-sm ${
                notice.kind === 'success'
                  ? 'border-blue-500/40 bg-blue-950/30 text-blue-200'
                  : 'border-red-500/40 bg-red-950/30 text-red-200'
              }`}
            >
              {notice.text}
            </div>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-8 max-w-6xl w-full">
          {loading || !stats || !settings ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="h-28 rounded-xl bg-[#0B0F17] border border-slate-800 animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {tab === 'overview' && (
                <div className="space-y-8">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-5">
                      <p className="text-xs text-slate-400">Total Software</p>
                      <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-white">
                        {formatNumber(stats.totalSoftware)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {stats.draftSoftware} drafts · {stats.featuredSoftware} featured
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-5">
                      <p className="text-xs text-slate-400">Total Downloads</p>
                      <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-blue-400">
                        {formatNumber(stats.totalDownloads)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">All-time catalog downloads</p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-5">
                      <p className="text-xs text-slate-400">Categories</p>
                      <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-white">
                        {formatNumber(stats.totalCategories)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Active catalog groups</p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-5">
                      <p className="text-xs text-slate-400">Published Software</p>
                      <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-white">
                        {formatNumber(stats.publishedSoftware)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {stats.brokenLinks > 0
                          ? `${stats.brokenLinks} link warnings`
                          : 'Visible on public site'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                    {/* Top Downloads bar chart */}
                    <section className="rounded-xl border border-slate-800 bg-[#0B0F17] p-6 space-y-5">
                      <h2 className="font-display text-lg font-bold text-white">Top Downloads</h2>
                      <div className="space-y-4">
                        {stats.topDownloads.map((item) => {
                          const pct = Math.max(4, Math.round((item.downloadCount / maxTopDownloads) * 100));
                          return (
                            <div key={item.id} className="space-y-1.5">
                              <div className="flex items-center justify-between gap-4 text-sm">
                                <span className="truncate text-slate-200">{item.name}</span>
                                <span className="font-mono text-xs tabular-nums text-slate-400">
                                  {formatNumber(item.downloadCount)}
                                </span>
                              </div>
                              <div className="h-2 w-full rounded bg-slate-800/80 overflow-hidden">
                                <div
                                  className="h-full rounded bg-blue-600"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    {/* Latest Uploaded */}
                    <section className="rounded-xl border border-slate-800 bg-[#0B0F17] p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-lg font-bold text-white">Latest Uploads</h2>
                        <button
                          type="button"
                          onClick={() => setTab('software')}
                          className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                        >
                          Manage all
                        </button>
                      </div>
                      <ul className="divide-y divide-slate-800/80">
                        {stats.latestUploads.map((item) => (
                          <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate">{item.name}</p>
                              <p className="text-xs text-slate-400">
                                v{item.version} · {formatDate(item.uploadedAt)}
                              </p>
                            </div>
                            <span
                              className={`text-xs ${
                                item.published ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                            >
                              {item.published ? 'Published' : 'Draft'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  </div>

                  {/* Category Breakdown */}
                  <section className="rounded-xl border border-slate-800 bg-[#0B0F17] overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-800">
                      <h2 className="font-display text-lg font-bold text-white">Category Breakdown</h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-slate-800 text-left text-xs text-slate-400">
                            <th className="px-6 py-3 font-medium">Category</th>
                            <th className="px-6 py-3 font-medium text-right">Listings</th>
                            <th className="px-6 py-3 font-medium text-right">Downloads</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {stats.categoryBreakdown.map((row) => (
                            <tr key={row.categoryId} className="hover:bg-[#111827]">
                              <td className="px-6 py-3 font-medium text-white">{row.name}</td>
                              <td className="px-6 py-3 text-right font-mono tabular-nums text-slate-300">
                                {row.count}
                              </td>
                              <td className="px-6 py-3 text-right font-mono tabular-nums text-slate-300">
                                {formatNumber(row.downloads)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {/* SOFTWARE MANAGEMENT TAB */}
              {tab === 'software' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="relative flex-1 max-w-md">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={swQuery}
                        onChange={(e) => setSwQuery(e.target.value)}
                        placeholder="Search software listings..."
                        aria-label="Search software listings"
                        className="h-10 w-full rounded-lg border border-slate-700 bg-[#0B0F17] pl-9 pr-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['all', 'published', 'draft', 'featured'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setSwFilter(f)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                            swFilter === f
                              ? 'bg-blue-600 text-white'
                              : 'border border-slate-800 bg-[#0B0F17] text-slate-300 hover:text-white'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={checkingLinks}
                        onClick={handleCheckAllLinks}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-1.5 text-xs font-medium text-white hover:border-blue-500 disabled:opacity-50 cursor-pointer"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>{checkingLinks ? 'Checking...' : 'Check Links'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0B0F17] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-slate-800 text-left text-xs text-slate-400">
                            <th className="px-4 py-3 font-medium">Software</th>
                            <th className="px-4 py-3 font-medium">Category</th>
                            <th className="px-4 py-3 font-medium">Version</th>
                            <th className="px-4 py-3 font-medium text-right">Downloads</th>
                            <th className="px-4 py-3 font-medium">Link</th>
                            <th className="px-4 py-3 font-medium">Status</th>
                            <th className="px-4 py-3 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {filteredSoftware.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                                No matching software listings.
                              </td>
                            </tr>
                          ) : (
                            filteredSoftware.map((item) => (
                              <tr key={item.id} className="hover:bg-[#111827]/70">
                                <td className="px-4 py-3">
                                  <div className="font-medium text-white">{item.name}</div>
                                  <div className="text-xs text-slate-400">{item.developer}</div>
                                </td>
                                <td className="px-4 py-3 text-slate-300">
                                  {categoryMap.get(item.categoryId)?.name ?? '—'}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-300">
                                  {item.version}
                                </td>
                                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-300">
                                  {formatCompactNumber(item.downloadCount)}
                                </td>
                                <td className="px-4 py-3">{renderLinkStatus(item)}</td>
                                <td className="px-4 py-3">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleFlag(item, 'published')}
                                    className={`text-xs font-medium cursor-pointer ${
                                      item.published
                                        ? 'text-emerald-400 hover:text-emerald-300'
                                        : 'text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    {item.published ? 'Published' : 'Draft'}
                                  </button>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      aria-label={
                                        item.featured
                                          ? `Remove ${item.name} from featured`
                                          : `Feature ${item.name} on homepage`
                                      }
                                      onClick={() => handleToggleFlag(item, 'featured')}
                                      className={`rounded-md p-1.5 cursor-pointer ${
                                        item.featured
                                          ? 'text-blue-400 hover:bg-slate-800'
                                          : 'text-slate-500 hover:bg-slate-800 hover:text-slate-200'
                                      }`}
                                    >
                                      <Star
                                        className="h-4 w-4"
                                        fill={item.featured ? 'currentColor' : 'none'}
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Edit ${item.name}`}
                                      onClick={() => {
                                        setEditingSoftware(item);
                                        setModalOpen(true);
                                      }}
                                      className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Delete ${item.name}`}
                                      onClick={() => setConfirmDeleteSw(item)}
                                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-950/50 hover:text-red-300 cursor-pointer"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* CATEGORIES TAB */}
              {tab === 'categories' && (
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                  <form
                    onSubmit={handleSaveCategory}
                    className="lg:col-span-4 h-fit rounded-xl border border-slate-800 bg-[#0B0F17] p-6 space-y-4"
                  >
                    <h2 className="font-display text-lg font-bold text-white">
                      {editingCat ? `Edit ${editingCat.name}` : 'Add Category'}
                    </h2>
                    <div>
                      <label htmlFor="cat-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Category Name *
                      </label>
                      <input
                        id="cat-name"
                        type="text"
                        required
                        value={catName}
                        onChange={(e) => setCatName(e.target.value)}
                        className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="cat-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Description
                      </label>
                      <textarea
                        id="cat-desc"
                        rows={3}
                        value={catDesc}
                        onChange={(e) => setCatDesc(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="cat-order" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Sort Order
                      </label>
                      <input
                        id="cat-order"
                        type="number"
                        min={0}
                        value={catOrder}
                        onChange={(e) => setCatOrder(Number(e.target.value))}
                        className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm font-mono text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 h-10 rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500 cursor-pointer"
                      >
                        {editingCat ? 'Update Category' : 'Add Category'}
                      </button>
                      {editingCat && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCat(null);
                            setCatName('');
                            setCatDesc('');
                            setCatOrder(categories.length + 1);
                          }}
                          className="h-10 rounded-lg border border-slate-700 px-3 text-xs text-slate-300 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#0B0F17] overflow-hidden">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-800 text-left text-xs text-slate-400">
                          <th className="px-5 py-3 font-medium">Name</th>
                          <th className="px-5 py-3 font-medium">Order</th>
                          <th className="px-5 py-3 font-medium text-right">Listings</th>
                          <th className="px-5 py-3 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {categories.map((cat) => {
                          const count = software.filter((s) => s.categoryId === cat.id).length;
                          return (
                            <tr key={cat.id} className="hover:bg-[#111827]/70">
                              <td className="px-5 py-3">
                                <p className="font-medium text-white">{cat.name}</p>
                                <p className="text-xs text-slate-400 truncate max-w-sm">
                                  {cat.description || cat.slug}
                                </p>
                              </td>
                              <td className="px-5 py-3 font-mono text-xs text-slate-300">
                                {cat.sortOrder}
                              </td>
                              <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-300">
                                {count}
                              </td>
                              <td className="px-5 py-3">
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    aria-label={`Edit category ${cat.name}`}
                                    onClick={() => {
                                      setEditingCat(cat);
                                      setCatName(cat.name);
                                      setCatDesc(cat.description);
                                      setCatOrder(cat.sortOrder);
                                    }}
                                    className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete category ${cat.name}`}
                                    onClick={() => handleDeleteCategory(cat)}
                                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-950/50 hover:text-red-300 cursor-pointer"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* WEBSITE & BANNERS TAB */}
              {tab === 'website' && (
                <div className="space-y-8">
                  <form
                    onSubmit={handleSaveSettings}
                    className="rounded-xl border border-slate-800 bg-[#0B0F17] p-6 space-y-5"
                  >
                    <h2 className="font-display text-lg font-bold text-white">Website Branding &amp; Hero</h2>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="site-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                          Website Name
                        </label>
                        <input
                          id="site-name"
                          type="text"
                          required
                          value={settings.siteName}
                          onChange={(e) => setSettings({ ...settings, siteName: e.target.value })}
                          className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label htmlFor="site-logo" className="block text-xs font-medium text-slate-300 mb-1.5">
                          Website Logo URL or Upload
                        </label>
                        <div className="flex gap-2">
                          <input
                            id="site-logo"
                            type="text"
                            value={settings.logoUrl}
                            onChange={(e) => setSettings({ ...settings, logoUrl: e.target.value })}
                            placeholder="Optional custom logo URL"
                            className="h-10 flex-1 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                          />
                          <label className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 text-xs text-white hover:border-blue-500 cursor-pointer whitespace-nowrap">
                            <Upload className="h-3.5 w-3.5" />
                            <span>Upload</span>
                            <input
                              type="file"
                              className="hidden"
                              accept=".png,.jpg,.jpeg,.webp"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleSiteLogoUpload(file);
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="site-tagline" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Site Tagline
                      </label>
                      <input
                        id="site-tagline"
                        type="text"
                        value={settings.tagline}
                        onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                        className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="hero-headline" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Homepage Hero Headline
                      </label>
                      <input
                        id="hero-headline"
                        type="text"
                        required
                        value={settings.heroHeadline}
                        onChange={(e) => setSettings({ ...settings, heroHeadline: e.target.value })}
                        className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="hero-subtitle" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Homepage Hero Subtitle
                      </label>
                      <textarea
                        id="hero-subtitle"
                        rows={2}
                        value={settings.heroSubtitle}
                        onChange={(e) => setSettings({ ...settings, heroSubtitle: e.target.value })}
                        className="w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                    >
                      {savingSettings ? 'Saving...' : 'Save Website Settings'}
                    </button>
                  </form>

                  {/* Banners Manager */}
                  <div className="rounded-xl border border-slate-800 bg-[#0B0F17] p-6 space-y-6">
                    <h2 className="font-display text-lg font-bold text-white">Homepage Announcement Banners</h2>

                    <form onSubmit={handleCreateBanner} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <input
                        type="text"
                        required
                        placeholder="Banner headline"
                        value={bannerTitle}
                        onChange={(e) => setBannerTitle(e.target.value)}
                        className="h-10 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Subtitle text"
                        value={bannerSubtitle}
                        onChange={(e) => setBannerSubtitle(e.target.value)}
                        className="h-10 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        placeholder="Button label"
                        value={bannerCtaText}
                        onChange={(e) => setBannerCtaText(e.target.value)}
                        className="h-10 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="#latest or URL"
                          value={bannerCtaUrl}
                          onChange={(e) => setBannerCtaUrl(e.target.value)}
                          className="h-10 flex-1 min-w-0 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="h-10 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-500 whitespace-nowrap cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                      <label className="sm:col-span-2 lg:col-span-4 inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bannerActive}
                          onChange={(e) => setBannerActive(e.target.checked)}
                          className="h-3.5 w-3.5 accent-blue-600"
                        />
                        <span>Display banner immediately on homepage</span>
                      </label>
                    </form>

                    <ul className="divide-y divide-slate-800/80 border-t border-slate-800">
                      {banners.length === 0 ? (
                        <li className="py-6 text-sm text-slate-400">No announcement banners configured.</li>
                      ) : (
                        banners.map((b) => (
                          <li key={b.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white">{b.title}</p>
                              <p className="text-xs text-slate-400">
                                {b.subtitle} · Link: {b.ctaUrl}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => handleToggleBanner(b)}
                                className={`text-xs font-medium cursor-pointer ${
                                  b.active ? 'text-emerald-400' : 'text-slate-400'
                                }`}
                              >
                                {b.active ? 'Active' : 'Hidden'}
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete banner ${b.title}`}
                                onClick={() => handleDeleteBanner(b.id)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-red-950/50 hover:text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </li>
                        ))
                      )}
                    </ul>
                  </div>
                </div>
              )}

              {/* PAGES & LEGAL TAB */}
              {tab === 'pages' && (
                <form
                  onSubmit={handleSaveSettings}
                  className="rounded-xl border border-slate-800 bg-[#0B0F17] p-6 space-y-6"
                >
                  <h2 className="font-display text-lg font-bold text-white">
                    About, Contact, Privacy Policy &amp; Terms
                  </h2>

                  <div>
                    <label htmlFor="page-about" className="block text-xs font-medium text-slate-300 mb-1.5">
                      About Us Content
                    </label>
                    <textarea
                      id="page-about"
                      rows={5}
                      value={settings.aboutContent}
                      onChange={(e) => setSettings({ ...settings, aboutContent: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="page-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Contact Email Address
                      </label>
                      <input
                        id="page-email"
                        type="email"
                        value={settings.contactEmail}
                        onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
                        className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="page-contact" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Contact Us Intro Text
                    </label>
                    <textarea
                      id="page-contact"
                      rows={3}
                      value={settings.contactContent}
                      onChange={(e) => setSettings({ ...settings, contactContent: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="page-privacy" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Privacy Policy
                    </label>
                    <textarea
                      id="page-privacy"
                      rows={5}
                      value={settings.privacyContent}
                      onChange={(e) => setSettings({ ...settings, privacyContent: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="page-terms" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Terms of Service
                    </label>
                    <textarea
                      id="page-terms"
                      rows={5}
                      value={settings.termsContent}
                      onChange={(e) => setSettings({ ...settings, termsContent: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                  >
                    {savingSettings ? 'Saving...' : 'Save Pages & Legal Copy'}
                  </button>
                </form>
              )}

              {/* MESSAGES TAB */}
              {tab === 'messages' && (
                <div className="rounded-xl border border-slate-800 bg-[#0B0F17] divide-y divide-slate-800">
                  {messages.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-400">
                      No contact inquiries submitted yet.
                    </p>
                  ) : (
                    messages.map((msg) => (
                      <div key={msg.id} className="p-6 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <h3 className="font-semibold text-white">
                              {msg.subject}
                              {!msg.read && (
                                <span className="ml-2 text-xs font-medium text-blue-400">Unread</span>
                              )}
                            </h3>
                            <p className="text-xs text-slate-400">
                              {msg.name} · {msg.email} · {formatDate(msg.createdAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await api.markMessageRead(token, msg.id, !msg.read);
                                setMessages((prev) =>
                                  prev.map((m) => (m.id === msg.id ? res.message : m)),
                                );
                                setStats(res.stats);
                              }}
                              className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                            >
                              {msg.read ? 'Mark Unread' : 'Mark Read'}
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete message ${msg.subject}`}
                              onClick={async () => {
                                const res = await api.deleteMessage(token, msg.id);
                                setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                                setStats(res.stats);
                              }}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-950/50 hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {msg.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* BACKUP & SECURITY TAB */}
              {tab === 'system' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {/* Backup & Restore */}
                  <section className="rounded-xl border border-slate-800 bg-[#0B0F17] p-6 space-y-4">
                    <h2 className="font-display text-lg font-bold text-white">Backup &amp; Restore</h2>
                    <p className="text-sm text-slate-400">
                      Export your software listings, categories, banners, settings, and download counts to JSON, or restore a previous backup snapshot.
                    </p>
                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        type="button"
                        onClick={handleDownloadBackup}
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 cursor-pointer"
                      >
                        <Archive className="h-4 w-4" />
                        <span>Download Backup</span>
                      </button>

                      <label className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#111827] px-4 py-2.5 text-sm font-medium text-white hover:border-blue-500 cursor-pointer">
                        <Upload className="h-4 w-4" />
                        <span>Restore JSON</span>
                        <input
                          type="file"
                          className="hidden"
                          accept=".json,application/json"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleRestoreFile(file);
                          }}
                        />
                      </label>
                    </div>
                  </section>

                  {/* Cloud Firestore Sync */}
                  <section className="rounded-xl border border-slate-800 bg-[#0B0F17] p-6 space-y-4">
                    <h2 className="font-display text-lg font-bold text-white">Cloud Database Sync</h2>
                    <p className="text-sm text-slate-400">
                      Mirror published and draft catalog records directly into your connected cloud Firestore database using your verified Google admin account.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        disabled={syncingCloud}
                        onClick={handleCloudSync}
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                      >
                        <CloudUpload className="h-4 w-4" />
                        <span>
                          {syncingCloud
                            ? 'Syncing...'
                            : fbUser
                              ? 'Sync Catalog to Cloud'
                              : 'Sign in with Google & Sync'}
                        </span>
                      </button>
                      {fbUser && (
                        <button
                          type="button"
                          onClick={() => logOutFirebase()}
                          className="text-xs text-slate-400 hover:text-white cursor-pointer"
                        >
                          Disconnect ({fbUser.email})
                        </button>
                      )}
                    </div>
                  </section>

                  {/* Password Change */}
                  <section className="rounded-xl border border-slate-800 bg-[#0B0F17] p-6 space-y-4 lg:col-span-2">
                    <h2 className="font-display text-lg font-bold text-white">Change Admin Password</h2>
                    <form onSubmit={handleChangePassword} className="grid grid-cols-1 gap-4 sm:grid-cols-3 items-end">
                      <div>
                        <label htmlFor="cur-pass" className="block text-xs font-medium text-slate-300 mb-1.5">
                          Current Password
                        </label>
                        <input
                          id="cur-pass"
                          type="password"
                          required
                          autoComplete="current-password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="new-pass" className="block text-xs font-medium text-slate-300 mb-1.5">
                          New Password (min 8 chars)
                        </label>
                        <input
                          id="new-pass"
                          type="password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-500 cursor-pointer"
                      >
                        Update Password
                      </button>
                    </form>
                  </section>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileNavOpen(false)} />
          <div className="relative flex w-64 max-w-full flex-col bg-[#070B12] border-r border-slate-800">
            <div className="flex h-16 items-center justify-between px-4 border-b border-slate-800">
              <span className="font-display font-bold text-white">Admin Panel</span>
              <button
                type="button"
                aria-label="Close admin menu"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer ${
                    tab === item.id ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-[#0F172A]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="border-t border-slate-800 p-3 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onViewPublic('/');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-[#0F172A] cursor-pointer"
              >
                <ExternalLink className="h-4 w-4" />
                <span>View Public Site</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-red-300 hover:bg-red-950/40 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Software Modal */}
      {modalOpen && (
        <SoftwareFormModal
          token={token}
          categories={categories}
          editing={editingSoftware}
          onClose={() => {
            setModalOpen(false);
            setEditingSoftware(null);
          }}
          onSaved={async (saved) => {
            setModalOpen(false);
            setEditingSoftware(null);
            await loadData();
            onCatalogMutated();
            flash('success', `${saved.name} saved.`);
          }}
        />
      )}

      {/* Confirm Delete Software Modal */}
      {confirmDeleteSw && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0B0F17] p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Delete {confirmDeleteSw.name}?</h2>
            <p className="text-sm text-slate-400">
              This removes the software listing and any uploaded installer file permanently.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteSw(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSoftware}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 cursor-pointer"
              >
                Delete Listing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
