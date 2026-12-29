import { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useState } from 'react';
import type { Banner, Category, SiteSettings, SoftwareItem } from './types.ts';
import { api } from './lib/api.ts';
import { testFirestoreConnection } from './lib/firebase.ts';
import { Header } from './components/Header.tsx';
import { Footer } from './components/Footer.tsx';
import { HomePage } from './components/HomePage.tsx';
import { SoftwareDetailPage } from './components/SoftwareDetailPage.tsx';
import { InfoPage, type InfoPageType } from './components/InfoPage.tsx';
import { AdminLoginPage } from './components/AdminLoginPage.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#05070B] flex flex-col items-center justify-center p-6 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-white">Something went wrong</h1>
          <p className="text-sm text-slate-400">Reload the page to return to Software Hub.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-500 cursor-pointer"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const DEFAULT_SETTINGS: SiteSettings = {
  siteName: 'Software Hub',
  tagline: 'Verified desktop, mobile, engineering, and developer downloads.',
  logoUrl: '',
  heroHeadline: 'Trusted software, curated and ready to download.',
  heroSubtitle: 'Browse verified releases across Windows, Android, CAD engineering, security, and developer tools.',
  aboutContent: '',
  contactEmail: '',
  contactContent: '',
  privacyContent: '',
  termsContent: '',
  updatedAt: '',
};

function SoftwareHubApp() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [software, setSoftware] = useState<SoftwareItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Admin auth held strictly in JS memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string>('');

  const fetchCatalog = useCallback(async () => {
    try {
      const data = await api.getPublicCatalog();
      setSettings(data.settings);
      setBanners(data.banners);
      setCategories(data.categories);
      setSoftware(data.software);
      setLoadError(null);
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load software catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    fetchCatalog();
  }, [fetchCatalog]);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Protect /admin route when unauthenticated
  useEffect(() => {
    if (pathname === '/admin' && !adminToken) {
      window.history.replaceState({}, '', '/admin/login');
      setPathname('/admin/login');
    }
  }, [pathname, adminToken]);

  // Keep page title synced on home / info routes
  useEffect(() => {
    if (pathname === '/') {
      document.title = `${settings.siteName} – Verified Software & App Downloads`;
    } else if (pathname === '/about') {
      document.title = `About Us – ${settings.siteName}`;
    } else if (pathname === '/contact') {
      document.title = `Contact Us – ${settings.siteName}`;
    } else if (pathname === '/privacy') {
      document.title = `Privacy Policy – ${settings.siteName}`;
    } else if (pathname === '/terms') {
      document.title = `Terms of Service – ${settings.siteName}`;
    }
  }, [pathname, settings.siteName]);

  const handleJumpSection = (sectionId: string) => {
    const scroll = () => {
      const target = document.getElementById(sectionId);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    if (pathname !== '/') {
      navigate('/');
      window.setTimeout(scroll, 120);
    } else {
      scroll();
    }
  };

  const handleSelectCategory = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    if (pathname !== '/') {
      navigate('/');
      window.setTimeout(() => {
        const target = document.getElementById('catalog');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  };

  const handleDownloadCountUpdated = (id: string, nextCount: number) => {
    setSoftware((prev) =>
      prev.map((item) => (item.id === id ? { ...item, downloadCount: nextCount } : item)),
    );
  };

  const handleLogout = async () => {
    await api.logoutAdmin(adminToken);
    setAdminToken(null);
    setAdminUsername('');
    navigate('/admin/login');
  };

  // Dedicated Admin Login Page
  if (pathname === '/admin/login') {
    return (
      <AdminLoginPage
        siteName={settings.siteName}
        onAuthenticated={(token, username) => {
          setAdminToken(token);
          setAdminUsername(username);
          navigate('/admin');
        }}
        onBack={() => navigate('/')}
      />
    );
  }

  // Protected Admin Dashboard
  if (pathname === '/admin' && adminToken) {
    return (
      <AdminDashboard
        token={adminToken}
        username={adminUsername || 'admin'}
        onTokenRotated={(nextToken) => setAdminToken(nextToken)}
        onLogout={handleLogout}
        onViewPublic={(p = '/') => navigate(p)}
        onCatalogMutated={fetchCatalog}
      />
    );
  }

  // Determine public route view
  const softwareSlugMatch = pathname.match(/^\/software\/([^/]+)$/);
  const infoRouteMap: Record<string, InfoPageType> = {
    '/about': 'about',
    '/contact': 'contact',
    '/privacy': 'privacy',
    '/terms': 'terms',
  };
  const infoPage = infoRouteMap[pathname] ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#05070B] text-slate-100">
      <Header
        settings={settings}
        isAdminAuthenticated={Boolean(adminToken)}
        onNavigate={navigate}
        onJumpSection={handleJumpSection}
      />

      <main className="flex-1">
        {loading ? (
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 space-y-8">
            <div className="h-72 rounded-2xl bg-[#0B0F17] border border-slate-800 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-64 rounded-xl bg-[#0B0F17] border border-slate-800 animate-pulse" />
              ))}
            </div>
          </div>
        ) : loadError ? (
          <div className="mx-auto max-w-lg px-4 py-24 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-white">Catalog temporarily unavailable</h1>
            <p className="text-sm text-slate-400">{loadError}</p>
            <button
              type="button"
              onClick={fetchCatalog}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : softwareSlugMatch ? (
          <SoftwareDetailPage
            slug={decodeURIComponent(softwareSlugMatch[1])}
            categories={categories}
            siteName={settings.siteName}
            onBack={() => navigate('/')}
            onOpenSoftware={(slug) => navigate(`/software/${encodeURIComponent(slug)}`)}
            onDownloadCountUpdated={handleDownloadCountUpdated}
          />
        ) : infoPage ? (
          <InfoPage page={infoPage} settings={settings} onBack={() => navigate('/')} />
        ) : (
          <HomePage
            settings={settings}
            banners={banners}
            categories={categories}
            software={software}
            selectedCategoryId={selectedCategoryId}
            onSelectCategory={setSelectedCategoryId}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onOpenSoftware={(slug) => navigate(`/software/${encodeURIComponent(slug)}`)}
            onNavigate={navigate}
          />
        )}
      </main>

      <Footer
        settings={settings}
        categories={categories}
        onNavigate={navigate}
        onSelectCategory={handleSelectCategory}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <SoftwareHubApp />
    </AppErrorBoundary>
  );
}
