import type { Category, SiteSettings } from '../types.ts';

interface FooterProps {
  settings: SiteSettings;
  categories: Category[];
  onNavigate: (path: string) => void;
  onSelectCategory: (categoryId: string) => void;
}

export function Footer({ settings, categories, onNavigate, onSelectCategory }: FooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-slate-800/80 bg-[#05070B] text-slate-400">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="font-display text-lg font-bold tracking-tight text-white hover:text-blue-400 transition-colors cursor-pointer"
            >
              {settings.siteName}
            </button>
            <p className="max-w-md text-sm leading-relaxed text-slate-400">
              {settings.tagline}
            </p>
            {settings.contactEmail && (
              <p className="text-xs text-slate-500">
                Direct inquiries:{' '}
                <a
                  href={`mailto:${settings.contactEmail}`}
                  className="text-slate-300 hover:text-blue-400 transition-colors"
                >
                  {settings.contactEmail}
                </a>
              </p>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Categories</h3>
            <ul className="space-y-2 text-sm">
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat.id)}
                    className="hover:text-white transition-colors cursor-pointer text-left"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Information</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/about')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  About Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/contact')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Contact Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/privacy')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/terms')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Terms of Service
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-slate-800/80 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} {settings.siteName}. All rights reserved.</p>
          <p>Trademarks and installers belong to their respective publishers.</p>
        </div>
      </div>
    </footer>
  );
}
