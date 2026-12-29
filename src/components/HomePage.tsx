import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  X,
} from 'lucide-react';
import type { Banner, Category, SiteSettings, SoftwareItem } from '../types.ts';
import {
  filterAndSortSoftware,
  formatCompactNumber,
  formatDate,
  paginate,
  sanitizeExternalUrl,
  type SortOption,
} from '../utils/catalog.ts';
import { SoftwareCard } from './SoftwareCard.tsx';
import { CategoryIcon, SoftwareLogo } from './SoftwareLogo.tsx';
import { SafeImage } from './SafeImage.tsx';

interface HomePageProps {
  settings: SiteSettings;
  banners: Banner[];
  categories: Category[];
  software: SoftwareItem[];
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenSoftware: (slug: string) => void;
  onNavigate: (path: string) => void;
}

const OS_FILTERS = ['all', 'Windows', 'Android', 'macOS', 'Linux'];
const PAGE_SIZE = 6;

const DEDICATED_CATEGORY_IDS = [
  'cat-windows',
  'cat-android',
  'cat-design-eng',
  'cat-security',
  'cat-dev-tools',
];

export function HomePage({
  settings,
  banners,
  categories,
  software,
  selectedCategoryId,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onOpenSoftware,
  onNavigate,
}: HomePageProps) {
  const [selectedOs, setSelectedOs] = useState('all');
  const [sortBy, setSortBy] = useState<SortOption>('latest');
  const [page, setPage] = useState(1);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const featuredItems = useMemo(
    () => software.filter((s) => s.featured).slice(0, 3),
    [software],
  );

  const latestUploads = useMemo(
    () => filterAndSortSoftware(software, { sortBy: 'latest' }).slice(0, 5),
    [software],
  );

  const popularDownloads = useMemo(
    () => filterAndSortSoftware(software, { sortBy: 'popular' }).slice(0, 5),
    [software],
  );

  const catalogFiltered = useMemo(
    () =>
      filterAndSortSoftware(software, {
        query: searchQuery,
        categoryId: selectedCategoryId,
        os: selectedOs,
        sortBy,
        publishedOnly: true,
      }),
    [software, searchQuery, selectedCategoryId, selectedOs, sortBy],
  );

  const pageData = useMemo(() => paginate(catalogFiltered, page, PAGE_SIZE), [catalogFiltered, page]);

  const totalDownloads = useMemo(
    () => software.reduce((sum, item) => sum + (item.downloadCount || 0), 0),
    [software],
  );

  const primaryBanner = banners[0] ?? null;

  const handleCategoryClick = (categoryId: string) => {
    onSelectCategory(categoryId);
    setPage(1);
    const el = document.getElementById('catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    const el = document.getElementById('catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const clearFilters = () => {
    onSearchChange('');
    onSelectCategory('all');
    setSelectedOs('all');
    setSortBy('latest');
    setPage(1);
  };

  const showcaseCategories = useMemo(() => {
    const preferred = DEDICATED_CATEGORY_IDS.map((id) => categoryMap.get(id)).filter(
      (c): c is Category => Boolean(c),
    );
    return preferred.length > 0 ? preferred : categories.slice(0, 5);
  }, [categoryMap, categories]);

  return (
    <div className="bg-[#05070B]">
      {/* Announcement Banner managed from Admin Dashboard */}
      {primaryBanner && (
        <div className="border-b border-blue-900/50 bg-[#081020]">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8 text-xs sm:text-sm">
            <div className="min-w-0 truncate">
              <span className="font-medium text-white">{primaryBanner.title}</span>
              {primaryBanner.subtitle && (
                <span className="hidden sm:inline text-slate-400">
                  <span aria-hidden="true"> — </span>
                  {primaryBanner.subtitle}
                </span>
              )}
            </div>
            {primaryBanner.ctaText && (
              <button
                type="button"
                onClick={() => {
                  const url = primaryBanner.ctaUrl || '#latest';
                  if (url.startsWith('#')) {
                    const target = document.getElementById(url.slice(1));
                    if (target) target.scrollIntoView({ behavior: 'smooth' });
                  } else if (url.startsWith('/')) {
                    onNavigate(url);
                  } else {
                    const safe = sanitizeExternalUrl(url);
                    if (safe) window.location.assign(safe);
                  }
                }}
                className="inline-flex items-center gap-1 font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{primaryBanner.ctaText}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Hero Section */}
      <section className="border-b border-slate-800/80">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center gap-6">
              <p className="text-sm font-medium text-blue-400">
                Verified desktop &amp; mobile catalog
              </p>

              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.1] max-w-xl">
                {settings.heroHeadline}
              </h1>

              <p className="text-base leading-relaxed text-slate-300 max-w-xl">
                {settings.heroSubtitle}
              </p>

              {/* Live Search Bar */}
              <form onSubmit={handleSearchSubmit} className="w-full max-w-xl" role="search" aria-label="Search software">
                <label htmlFor="hero-search" className="sr-only">
                  Search software by name, developer, or category
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="hero-search"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        onSearchChange(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Search Windows, Android, or dev tools..."
                      className="h-12 w-full rounded-xl border border-slate-700/80 bg-[#0B0F17] pl-10 pr-9 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        aria-label="Clear search query"
                        onClick={() => {
                          onSearchChange('');
                          setPage(1);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="h-12 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Search Catalog
                  </button>
                </div>
              </form>

              {/* Quick metrics row aligned cleanly below search */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-sm text-slate-400">
                <div>
                  <span className="font-display font-semibold text-white tabular-nums">{software.length}</span>{' '}
                  verified apps
                </div>
                <div>
                  <span className="font-display font-semibold text-white tabular-nums">{categories.length}</span>{' '}
                  categories
                </div>
                <div>
                  <span className="font-display font-semibold text-white tabular-nums">
                    {formatCompactNumber(totalDownloads)}
                  </span>{' '}
                  total downloads
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-64 sm:h-80 lg:h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-800 bg-[#0B0F17]">
                <SafeImage
                  src="/src/assets/images/hero_software_workspace_1798563904794.jpg"
                  alt="Software Hub dark workstation interface showcase"
                  fallbackTitle={settings.siteName}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-tr from-[#05070B]/70 via-transparent to-blue-950/20" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Software Section */}
      {featuredItems.length > 0 && (
        <section id="featured" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Featured Software
              </h2>
              <p className="mt-1.5 text-sm text-slate-400">
                Highlighted releases selected by the {settings.siteName} editorial team.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCategoryClick('all')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
            >
              <span>Browse all releases</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {featuredItems.map((item) => (
              <SoftwareCard
                key={item.id}
                item={item}
                category={categoryMap.get(item.categoryId)}
                featured
                onOpen={onOpenSoftware}
              />
            ))}
          </div>
        </section>
      )}

      {/* Categories Directory */}
      <section id="categories" className="border-y border-slate-800/70 bg-[#080C14]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
          <div className="mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Software Categories
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              Jump directly into verified tools organized by platform and discipline.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {categories.map((cat) => {
              const count = software.filter((s) => s.categoryId === cat.id).length;
              const isSelected = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryClick(cat.id)}
                  className={`flex flex-col items-start text-left rounded-xl border p-5 gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-blue-500 bg-blue-600/10'
                      : 'border-slate-800/80 bg-[#0B0F17] hover:border-blue-500/40'
                  }`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600/15 text-blue-400">
                    <CategoryIcon categoryId={cat.id} className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-sm font-semibold text-white">
                      {cat.name}
                    </h3>
                    <p className="text-xs font-mono tabular-nums text-slate-400">
                      {count} {count === 1 ? 'listing' : 'listings'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Searchable, Filterable, Sortable & Paginated Catalog */}
      <section id="catalog" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col gap-6 mb-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {selectedCategoryId === 'all'
                  ? 'All Software Downloads'
                  : categoryMap.get(selectedCategoryId)?.name ?? 'Software Catalog'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-400 font-mono tabular-nums">
                Showing {pageData.totalItems} {pageData.totalItems === 1 ? 'result' : 'results'}
                {searchQuery ? ` for “${searchQuery}”` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="sort-select" className="sr-only">
                Sort software
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortOption);
                  setPage(1);
                }}
                className="h-10 rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 text-sm text-white focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="latest">Sort: Latest Uploads</option>
                <option value="popular">Sort: Popular Downloads</option>
                <option value="name">Sort: Name (A–Z)</option>
              </select>

              <label htmlFor="os-select" className="sr-only">
                Filter by operating system
              </label>
              <select
                id="os-select"
                value={selectedOs}
                onChange={(e) => {
                  setSelectedOs(e.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 text-sm text-white focus:border-blue-500 focus:outline-none cursor-pointer"
              >
                {OS_FILTERS.map((os) => (
                  <option key={os} value={os}>
                    {os === 'all' ? 'All Platforms' : os}
                  </option>
                ))}
              </select>

              {(selectedCategoryId !== 'all' || selectedOs !== 'all' || searchQuery) && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="h-10 rounded-lg border border-slate-700 px-3 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Interactive Category Segmented Tabs */}
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter by category">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategoryId === 'all'}
              onClick={() => {
                onSelectCategory('all');
                setPage(1);
              }}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategoryId === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#0B0F17] text-slate-300 border border-slate-800 hover:text-white hover:border-slate-700'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selectedCategoryId === cat.id}
                onClick={() => {
                  onSelectCategory(cat.id);
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategoryId === cat.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#0B0F17] text-slate-300 border border-slate-800 hover:text-white hover:border-slate-700'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {pageData.items.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#0B0F17] px-6 py-16 text-center space-y-4">
            <p className="font-display text-lg font-semibold text-white">No matching software found</p>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Try a broader search term or reset your active platform and category filters.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-500 cursor-pointer"
            >
              Show All Software
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {pageData.items.map((item) => (
                <SoftwareCard
                  key={item.id}
                  item={item}
                  category={categoryMap.get(item.categoryId)}
                  onOpen={onOpenSoftware}
                />
              ))}
            </div>

            {pageData.totalPages > 1 && (
              <nav
                aria-label="Catalog pagination"
                className="mt-10 flex items-center justify-center gap-2"
              >
                <button
                  type="button"
                  disabled={!pageData.hasPrev}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] px-3.5 text-sm text-slate-200 hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </button>
                <span className="px-4 text-sm font-mono tabular-nums text-slate-400">
                  Page {pageData.page} of {pageData.totalPages}
                </span>
                <button
                  type="button"
                  disabled={!pageData.hasNext}
                  onClick={() => setPage((p) => Math.min(pageData.totalPages, p + 1))}
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] px-3.5 text-sm text-slate-200 hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </nav>
            )}
          </>
        )}
      </section>

      {/* Latest Uploads & Popular Downloads */}
      <section className="border-t border-slate-800/80 bg-[#080C14]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
            {/* Latest Software Uploads */}
            <div id="latest">
              <div className="flex items-end justify-between mb-6">
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  Latest Software Uploads
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSortBy('latest');
                    handleCategoryClick('all');
                  }}
                  className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  View all
                </button>
              </div>
              <ul className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/80 bg-[#0B0F17]">
                {latestUploads.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onOpenSoftware(item.slug)}
                      className="flex w-full items-center gap-4 p-4 text-left hover:bg-[#111827] transition-colors cursor-pointer"
                    >
                      <SoftwareLogo
                        name={item.name}
                        logoUrl={item.logoUrl}
                        categoryId={item.categoryId}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm text-white truncate">{item.name}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {categoryMap.get(item.categoryId)?.name ?? 'Software'}
                          <span aria-hidden="true"> · </span>
                          {formatDate(item.uploadedAt)}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                        v{item.version}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Popular Downloads */}
            <div id="popular">
              <div className="flex items-end justify-between mb-6">
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  Popular Downloads
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSortBy('popular');
                    handleCategoryClick('all');
                  }}
                  className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  View all
                </button>
              </div>
              <ul className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/80 bg-[#0B0F17]">
                {popularDownloads.map((item, idx) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onOpenSoftware(item.slug)}
                      className="flex w-full items-center gap-4 p-4 text-left hover:bg-[#111827] transition-colors cursor-pointer"
                    >
                      <span className="w-5 text-center text-xs font-mono font-semibold tabular-nums text-slate-500">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <SoftwareLogo
                        name={item.name}
                        logoUrl={item.logoUrl}
                        categoryId={item.categoryId}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm text-white truncate">{item.name}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {item.osList.slice(0, 2).join(', ')}
                          <span aria-hidden="true"> · </span>
                          {item.fileSize}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-blue-400 whitespace-nowrap shrink-0">
                        <Download className="h-3.5 w-3.5" />
                        {formatCompactNumber(item.downloadCount)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Dedicated Category Showcase Sections */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 space-y-16">
        {showcaseCategories.map((cat) => {
          const items = software
            .filter((s) => s.categoryId === cat.id)
            .sort((a, b) => b.downloadCount - a.downloadCount)
            .slice(0, 3);
          if (items.length === 0) return null;
          return (
            <section key={cat.id} aria-labelledby={`section-${cat.slug}`}>
              <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
                <div>
                  <h2
                    id={`section-${cat.slug}`}
                    className="font-display text-2xl font-bold tracking-tight text-white"
                  >
                    {cat.name}
                  </h2>
                  {cat.description && (
                    <p className="mt-1 text-sm text-slate-400 max-w-2xl">{cat.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleCategoryClick(cat.id)}
                  className="inline-flex items-center gap-1 text-sm font-medium text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
                >
                  <span>Explore {cat.name}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => (
                  <SoftwareCard
                    key={item.id}
                    item={item}
                    category={cat}
                    onOpen={onOpenSoftware}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
