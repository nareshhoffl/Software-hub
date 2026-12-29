import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  HardDrive,
  Laptop,
  MemoryStick,
  Monitor,
  X,
} from 'lucide-react';
import type { Category, SoftwareItem } from '../types.ts';
import { api } from '../lib/api.ts';
import {
  formatDate,
  formatNumber,
  hasDownloadTarget,
  sanitizeExternalUrl,
} from '../utils/catalog.ts';
import { SoftwareLogo } from './SoftwareLogo.tsx';
import { SafeImage } from './SafeImage.tsx';
import { SoftwareCard } from './SoftwareCard.tsx';

interface SoftwareDetailPageProps {
  slug: string;
  categories: Category[];
  onBack: () => void;
  onOpenSoftware: (slug: string) => void;
  onDownloadCountUpdated: (id: string, nextCount: number) => void;
  siteName: string;
}

export function SoftwareDetailPage({
  slug,
  categories,
  onBack,
  onOpenSoftware,
  onDownloadCountUpdated,
  siteName,
}: SoftwareDetailPageProps) {
  const [item, setItem] = useState<SoftwareItem | null>(null);
  const [related, setRelated] = useState<SoftwareItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<{
    message: string;
    url?: string;
    mode?: 'uploaded' | 'external';
  } | null>(null);
  const [activeScreenshot, setActiveScreenshot] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDownloadNotice(null);
    setActiveScreenshot(0);

    api
      .getSoftwareBySlug(slug)
      .then((data) => {
        if (cancelled) return;
        setItem(data.software);
        setRelated(data.related);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load software details.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Dynamic SEO title & JSON-LD SoftwareApplication schema
  useEffect(() => {
    if (!item) return;
    document.title = `${item.name} v${item.version} – Download on ${siteName}`;
    const scriptId = 'software-jsonld';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: item.name,
      softwareVersion: item.version,
      operatingSystem: item.osList.join(', '),
      fileSize: item.fileSize,
      author: { '@type': 'Organization', name: item.developer },
      description: item.summary,
      dateModified: item.updatedAt,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    });
    return () => {
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
    };
  }, [item, siteName]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="h-6 w-32 rounded bg-slate-800/70 mb-8 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8 space-y-6">
            <div className="h-24 rounded-xl bg-[#0B0F17] border border-slate-800 animate-pulse" />
            <div className="aspect-video rounded-2xl bg-[#0B0F17] border border-slate-800 animate-pulse" />
          </div>
          <div className="lg:col-span-4 h-96 rounded-2xl bg-[#0B0F17] border border-slate-800 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-white">Software listing unavailable</h1>
        <p className="text-sm text-slate-400">{error || 'This software may have been removed or unpublished.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-500 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Catalog</span>
        </button>
      </div>
    );
  }

  const category = categories.find((c) => c.id === item.categoryId);
  const officialUrl = sanitizeExternalUrl(item.officialWebsite);
  const canDownload = hasDownloadTarget(item);
  const isFlaggedBroken =
    item.linkStatus?.status === 'broken' || item.linkStatus?.status === 'timeout';
  const screenshots = item.screenshots.length > 0 ? item.screenshots : [];

  const handleDownload = async () => {
    if (!canDownload || downloading) return;
    setDownloading(true);
    setDownloadNotice(null);
    try {
      const result = await api.triggerDownload(item.id);
      setItem((prev) => (prev ? { ...prev, downloadCount: result.downloadCount } : prev));
      onDownloadCountUpdated(item.id, result.downloadCount);

      if (result.mode === 'uploaded') {
        const anchor = document.createElement('a');
        anchor.href = result.url;
        anchor.download = result.fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setDownloadNotice({
          message: `Download started for ${result.fileName}.`,
          url: result.url,
          mode: 'uploaded',
        });
      } else {
        setDownloadNotice({
          message: 'Download counter updated. Use the verified publisher link below to start the installer download.',
          url: result.url,
          mode: 'external',
        });
      }
    } catch (err: unknown) {
      setDownloadNotice({
        message: err instanceof Error ? err.message : 'Download link could not be started.',
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <button
        type="button"
        onClick={onBack}
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Software Catalog</span>
      </button>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Main column */}
        <div className="lg:col-span-8 space-y-10">
          {/* Header identity */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <SoftwareLogo name={item.name} logoUrl={item.logoUrl} categoryId={item.categoryId} size="lg" />
            <div className="space-y-1.5 min-w-0">
              <p className="text-sm text-blue-400 font-medium">
                {category?.name ?? 'Software'}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                {item.name}
              </h1>
              <p className="text-sm text-slate-400">
                By {item.developer}
                <span aria-hidden="true"> · </span>
                <span className="font-mono">v{item.version}</span>
                <span aria-hidden="true"> · </span>
                Updated {formatDate(item.uploadedAt)}
              </p>
            </div>
          </div>

          {/* Screenshots Gallery */}
          {screenshots.length > 0 && (
            <section aria-label="Software screenshots" className="space-y-3">
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label={`Inspect ${item.name} screenshot in full view`}
                className="block w-full overflow-hidden rounded-2xl border border-slate-800 bg-[#0B0F17] aspect-video cursor-zoom-in focus-visible:outline-blue-500"
              >
                <SafeImage
                  src={screenshots[activeScreenshot]}
                  alt={`${item.name} screenshot ${activeScreenshot + 1}`}
                  fallbackTitle={item.name}
                  className="h-full w-full object-cover"
                />
              </button>

              {screenshots.length > 1 && (
                <div className="flex items-center gap-3 overflow-x-auto pb-1">
                  {screenshots.map((shot, idx) => (
                    <button
                      key={`${shot}-${idx}`}
                      type="button"
                      onClick={() => setActiveScreenshot(idx)}
                      aria-label={`Show screenshot ${idx + 1}`}
                      className={`h-16 w-28 shrink-0 overflow-hidden rounded-lg border transition-colors cursor-pointer ${
                        idx === activeScreenshot
                          ? 'border-blue-500'
                          : 'border-slate-800 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <SafeImage
                        src={shot}
                        alt={`${item.name} thumbnail ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Description */}
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-white">Overview</h2>
            <div className="space-y-4 text-base leading-relaxed text-slate-300 max-w-3xl">
              {item.description.split(/\n+/).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          </section>

          {/* Key Features */}
          {item.features.length > 0 && (
            <section className="space-y-4 pt-6 border-t border-slate-800/80">
              <h2 className="font-display text-2xl font-bold text-white">Key Features</h2>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {item.features.map((feat, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-300"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* System Requirements */}
          <section className="space-y-4 pt-6 border-t border-slate-800/80">
            <h2 className="font-display text-2xl font-bold text-white">System Requirements</h2>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-xl border border-slate-800 bg-[#0B0F17] p-6">
              <div className="flex items-start gap-3">
                <Monitor className="h-4 w-4 text-blue-400 mt-1 shrink-0" />
                <div>
                  <dt className="text-xs font-medium text-slate-400">Operating System</dt>
                  <dd className="text-sm text-white mt-0.5">{item.requirements.os}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Cpu className="h-4 w-4 text-blue-400 mt-1 shrink-0" />
                <div>
                  <dt className="text-xs font-medium text-slate-400">Processor</dt>
                  <dd className="text-sm text-white mt-0.5">{item.requirements.processor}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MemoryStick className="h-4 w-4 text-blue-400 mt-1 shrink-0" />
                <div>
                  <dt className="text-xs font-medium text-slate-400">Memory</dt>
                  <dd className="text-sm text-white mt-0.5">{item.requirements.memory}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <HardDrive className="h-4 w-4 text-blue-400 mt-1 shrink-0" />
                <div>
                  <dt className="text-xs font-medium text-slate-400">Storage</dt>
                  <dd className="text-sm text-white mt-0.5">{item.requirements.storage}</dd>
                </div>
              </div>
              {item.requirements.graphics && (
                <div className="flex items-start gap-3 sm:col-span-2">
                  <Laptop className="h-4 w-4 text-blue-400 mt-1 shrink-0" />
                  <div>
                    <dt className="text-xs font-medium text-slate-400">Graphics</dt>
                    <dd className="text-sm text-white mt-0.5">{item.requirements.graphics}</dd>
                  </div>
                </div>
              )}
            </dl>
          </section>
        </div>

        {/* Sticky Download Panel */}
        <aside className="lg:col-span-4">
          <div className="lg:sticky lg:top-24 rounded-2xl border border-slate-800 bg-[#0B0F17] p-6 space-y-6">
            <div>
              <p className="text-xs text-slate-400">Free direct download</p>
              <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-white" data-testid="download-counter">
                {formatNumber(item.downloadCount)}
              </p>
              <p className="text-xs text-slate-400">Total downloads</p>
            </div>

            {isFlaggedBroken && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Our link monitor flagged this external mirror as unreachable. Try the official website link below or report it on our Contact page.
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleDownload}
              disabled={!canDownload || downloading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>
                {downloading
                  ? 'Preparing Download...'
                  : item.uploadedFileName
                    ? `Download Installer (${item.fileSize})`
                    : `Download v${item.version}`}
              </span>
            </button>

            {downloadNotice && (
              <div className="rounded-xl border border-blue-500/35 bg-blue-950/25 p-3.5 text-xs space-y-2">
                <div className="flex items-start gap-2 text-blue-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-blue-400" />
                  <span>{downloadNotice.message}</span>
                </div>
                {downloadNotice.url && (
                  <a
                    href={downloadNotice.url}
                    target={downloadNotice.mode === 'external' ? '_blank' : undefined}
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-blue-400 hover:text-blue-300"
                  >
                    <span>
                      {downloadNotice.mode === 'uploaded'
                        ? 'Click here if download did not begin'
                        : 'Open Verified Download Source'}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            )}

            {officialUrl && (
              <a
                href={officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#111827] px-4 py-2.5 text-sm font-medium text-slate-200 hover:text-white hover:border-slate-500 transition-colors"
              >
                <span>Official Website</span>
                <ExternalLink className="h-4 w-4" />
              </a>
            )}

            <dl className="divide-y divide-slate-800/80 border-t border-slate-800/80 text-sm">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-400">Version</dt>
                <dd className="font-mono text-white">{item.version}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-400">File Size</dt>
                <dd className="font-mono text-white">{item.fileSize}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-400">Platforms</dt>
                <dd className="text-right text-white">{item.osList.join(', ')}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-400">Uploaded</dt>
                <dd className="text-white">{formatDate(item.uploadedAt)}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-400">Category</dt>
                <dd className="text-right text-white">{category?.name ?? 'Software'}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      {/* Related Software */}
      {related.length > 0 && (
        <section className="mt-16 pt-12 border-t border-slate-800/80">
          <h2 className="font-display text-2xl font-bold text-white mb-6">
            More in {category?.name ?? 'This Category'}
          </h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {related.map((rel) => (
              <SoftwareCard
                key={rel.id}
                item={rel}
                category={category}
                onOpen={onOpenSoftware}
              />
            ))}
          </div>
        </section>
      )}

      {/* Screenshot Lightbox */}
      {lightboxOpen && screenshots[activeScreenshot] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Screenshot preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            aria-label="Close preview"
            onClick={() => setLightboxOpen(false)}
            className="absolute right-5 top-5 rounded-lg border border-slate-700 bg-[#0B0F17] p-2 text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={screenshots[activeScreenshot]}
            alt={`${item.name} expanded screenshot`}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-xl border border-slate-800 object-contain"
          />
        </div>
      )}
    </div>
  );
}
