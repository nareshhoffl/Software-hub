import { ArrowUpRight, Download } from 'lucide-react';
import type { Category, SoftwareItem } from '../types.ts';
import { formatCompactNumber, formatDate } from '../utils/catalog.ts';
import { SoftwareLogo } from './SoftwareLogo.tsx';
import { SafeImage } from './SafeImage.tsx';

interface SoftwareCardProps {
  item: SoftwareItem;
  category?: Category;
  featured?: boolean;
  onOpen: (slug: string) => void;
}

export function SoftwareCard({ item, category, featured = false, onOpen }: SoftwareCardProps) {
  if (featured) {
    return (
      <article className="group flex flex-col h-full rounded-xl bg-[#0B0F17] border border-slate-800/80 hover:border-blue-500/50 transition-colors overflow-hidden">
        <div className="relative aspect-video w-full overflow-hidden bg-[#05070B]">
          <SafeImage
            src={item.screenshots[0]}
            alt={`${item.name} interface preview`}
            fallbackTitle={item.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F17] via-transparent to-transparent opacity-70" />
        </div>

        <div className="flex flex-1 flex-col p-5 gap-3">
          <div className="flex items-start gap-3.5">
            <SoftwareLogo name={item.name} logoUrl={item.logoUrl} categoryId={item.categoryId} size="md" />
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-lg font-semibold text-white truncate group-hover:text-blue-400 transition-colors">
                {item.name}
              </h3>
              <p className="text-xs text-slate-400 truncate">
                {item.developer}
                <span aria-hidden="true"> · </span>
                {category?.name ?? 'Software'}
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-300 line-clamp-2 flex-1">
            {item.summary}
          </p>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono tabular-nums text-slate-400 pt-1 border-t border-slate-800/70">
            <span>v{item.version}</span>
            <span aria-hidden="true">·</span>
            <span>{item.fileSize}</span>
            <span aria-hidden="true">·</span>
            <span>{item.osList.slice(0, 2).join(', ')}</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-300">{formatCompactNumber(item.downloadCount)} downloads</span>
          </div>

          <button
            type="button"
            onClick={() => onOpen(item.slug)}
            aria-label={`View and download ${item.name}`}
            className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>View &amp; Download</span>
          </button>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col h-full rounded-xl bg-[#0B0F17] border border-slate-800/80 hover:border-blue-500/45 transition-colors p-5 gap-3.5">
      <div className="flex items-start gap-3.5">
        <SoftwareLogo name={item.name} logoUrl={item.logoUrl} categoryId={item.categoryId} size="md" />
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onOpen(item.slug)}
            className="text-left w-full font-display text-base font-semibold text-white truncate group-hover:text-blue-400 transition-colors cursor-pointer"
          >
            {item.name}
          </button>
          <p className="text-xs text-slate-400 truncate mt-0.5">
            {category?.name ?? 'Software'}
            <span aria-hidden="true"> · </span>
            {formatDate(item.uploadedAt)}
          </p>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-slate-300 line-clamp-2 flex-1">
        {item.summary}
      </p>

      <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-800/70">
        <div className="text-xs font-mono tabular-nums text-slate-400 truncate">
          <span>v{item.version}</span>
          <span aria-hidden="true"> · </span>
          <span>{item.fileSize}</span>
          <span aria-hidden="true"> · </span>
          <span className="text-slate-300">{formatCompactNumber(item.downloadCount)}</span>
        </div>

        <button
          type="button"
          onClick={() => onOpen(item.slug)}
          aria-label={`Open ${item.name} download page`}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#111827] px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-600 hover:border-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Download</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </article>
  );
}
