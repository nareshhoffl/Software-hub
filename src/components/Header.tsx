import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { SiteSettings } from '../types.ts';
import { sanitizeExternalUrl } from '../utils/catalog.ts';

interface HeaderProps {
  settings: SiteSettings;
  isAdminAuthenticated: boolean;
  onNavigate: (path: string) => void;
  onJumpSection: (sectionId: string) => void;
}

export function Header({ settings, isAdminAuthenticated, onNavigate, onJumpSection }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const safeLogo = settings.logoUrl ? sanitizeExternalUrl(settings.logoUrl) : null;

  const navLinks = [
    { label: 'Featured', action: () => onJumpSection('featured') },
    { label: 'Categories', action: () => onJumpSection('categories') },
    { label: 'Latest', action: () => onJumpSection('latest') },
    { label: 'Popular', action: () => onJumpSection('popular') },
    { label: 'About', action: () => onNavigate('/about') },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#05070B]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand mark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setMobileOpen(false);
            onNavigate('/');
          }}
          className="flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-blue-400 transition-colors"
        >
          {safeLogo && !logoError ? (
            <img
              src={safeLogo}
              alt={`${settings.siteName} logo`}
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="h-7 w-7 rounded-md object-cover border border-slate-700"
            />
          ) : (
            <svg
              width="26"
              height="26"
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="28" height="28" rx="7" fill="#2563EB" />
              <path
                d="M14 7V16.5M14 16.5L10 12.5M14 16.5L18 12.5M8.5 20H19.5"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          <span>{settings.siteName}</span>
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
        >
          {navLinks.map((link) => (
            <button
              key={link.label}
              type="button"
              onClick={link.action}
              className="whitespace-nowrap shrink-0 py-1 hover:text-white transition-colors border-b border-transparent hover:border-blue-500 cursor-pointer"
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate(isAdminAuthenticated ? '/admin' : '/admin/login')}
            className="hidden md:inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAdminAuthenticated ? 'Dashboard' : 'Admin'}
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-[#0B0F17] text-slate-200 hover:text-white hover:border-slate-700 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-800 bg-[#05070B] px-4 py-4 space-y-1">
          {navLinks.map((link) => (
            <button
              key={link.label}
              type="button"
              onClick={() => {
                setMobileOpen(false);
                link.action();
              }}
              className="block w-full text-left rounded-lg px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#0B0F17] hover:text-white cursor-pointer"
            >
              {link.label}
            </button>
          ))}
          <div className="pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate(isAdminAuthenticated ? '/admin' : '/admin/login');
              }}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 cursor-pointer"
            >
              {isAdminAuthenticated ? 'Admin Dashboard' : 'Admin Login'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
