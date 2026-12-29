import { useState } from 'react';
import { Monitor, Smartphone, Cpu, Shield, Code2, Package } from 'lucide-react';
import { getInitials, sanitizeExternalUrl } from '../utils/catalog.ts';

interface SoftwareLogoProps {
  name: string;
  logoUrl?: string;
  categoryId?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASS: Record<NonNullable<SoftwareLogoProps['size']>, string> = {
  sm: 'h-10 w-10 text-xs rounded-lg',
  md: 'h-12 w-12 text-sm rounded-xl',
  lg: 'h-20 w-20 text-2xl rounded-2xl',
};

const ICON_SIZE: Record<NonNullable<SoftwareLogoProps['size']>, string> = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-8 w-8',
};

function getCategoryTone(categoryId?: string): string {
  switch (categoryId) {
    case 'cat-windows':
      return 'from-blue-600/30 to-slate-900 text-blue-300 border-blue-500/30';
    case 'cat-android':
      return 'from-sky-500/25 to-slate-900 text-sky-300 border-sky-500/30';
    case 'cat-design-eng':
      return 'from-indigo-500/25 to-slate-900 text-indigo-300 border-indigo-500/30';
    case 'cat-security':
      return 'from-blue-700/30 to-slate-950 text-blue-200 border-blue-400/30';
    case 'cat-dev-tools':
      return 'from-slate-700/40 to-blue-950 text-white border-blue-500/25';
    default:
      return 'from-slate-800 to-slate-950 text-slate-200 border-slate-700/60';
  }
}

export function CategoryIcon({ categoryId, className }: { categoryId?: string; className?: string }) {
  switch (categoryId) {
    case 'cat-windows':
      return <Monitor className={className} />;
    case 'cat-android':
      return <Smartphone className={className} />;
    case 'cat-design-eng':
      return <Cpu className={className} />;
    case 'cat-security':
      return <Shield className={className} />;
    case 'cat-dev-tools':
      return <Code2 className={className} />;
    default:
      return <Package className={className} />;
  }
}

export function SoftwareLogo({ name, logoUrl, categoryId, size = 'md' }: SoftwareLogoProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = logoUrl ? sanitizeExternalUrl(logoUrl) : null;

  if (safeSrc && !failed) {
    return (
      <img
        src={safeSrc}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASS[size]} shrink-0 object-cover bg-[#0F172A] border border-slate-800`}
      />
    );
  }

  const tone = getCategoryTone(categoryId);
  return (
    <div
      aria-hidden="true"
      className={`${SIZE_CLASS[size]} shrink-0 bg-gradient-to-br ${tone} border flex flex-col items-center justify-center font-display font-bold tracking-tight select-none`}
    >
      {size === 'lg' ? (
        <CategoryIcon categoryId={categoryId} className={ICON_SIZE[size]} />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </div>
  );
}
