import { useState } from 'react';
import { Monitor } from 'lucide-react';
import { sanitizeExternalUrl } from '../utils/catalog.ts';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SafeImage({ src, alt, className = 'w-full h-full object-cover', fallbackTitle }: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = src ? sanitizeExternalUrl(src) : null;

  if (safeSrc && !failed) {
    return (
      <img
        src={safeSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={className}
      />
    );
  }

  return (
    <div className="w-full h-full bg-gradient-to-br from-[#0B1220] via-[#0B0F17] to-[#05070B] flex flex-col items-center justify-center gap-2 text-slate-500 p-4">
      <Monitor className="h-7 w-7 text-blue-500/60" />
      {fallbackTitle && (
        <span className="text-xs text-slate-400 text-center truncate max-w-full">{fallbackTitle}</span>
      )}
    </div>
  );
}
