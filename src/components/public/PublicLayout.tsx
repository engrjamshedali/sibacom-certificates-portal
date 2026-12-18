import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface PublicLayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  institutionName?: string;
  portalName?: string;
  contactEmail?: string;
  children: React.ReactNode;
}

export function PublicLayout({
  currentPath,
  onNavigate,
  institutionName = 'Sukkur IBA University',
  portalName = 'SiBACom',
  contactEmail = 'sibacom@iba-suk.edu.pk',
  children,
}: PublicLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { label: 'Home', path: '/' },
    { label: 'Verify Certificate', path: '/verify' },
    { label: 'Download Certificate', path: '/download' },
    { label: 'About', path: '/about' },
  ];

  const handleNavClick = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => handleNavClick(e, '/')}
            className="text-xl font-editorial font-bold tracking-tight text-[#0B2545] whitespace-nowrap shrink-0"
          >
            {portalName}
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600"
          >
            {navItems.map((item) => {
              const isActive =
                item.path === '/'
                  ? currentPath === '/'
                  : currentPath.startsWith(item.path);
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => handleNavClick(e, item.path)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    isActive
                      ? 'text-[#0B2545] border-[#8B1E2B]'
                      : 'border-transparent hover:text-[#0B2545] hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="hidden md:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133866] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Admin Portal
            </button>
          </div>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 rounded-md text-slate-700 hover:bg-slate-100"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-6 py-4 space-y-3">
            {navItems.map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => handleNavClick(e, item.path)}
                className="block py-2 text-sm font-medium text-slate-800 hover:text-[#0B2545]"
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('/admin');
              }}
              className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#0B2545] rounded-md"
            >
              Admin Portal
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="no-print border-t border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="font-editorial text-lg font-bold text-[#0B2545]">
              SiBACom · {institutionName}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Official Digital Credential Registry &amp; Verification Office · {contactEmail}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
            <a
              href="/"
              onClick={(e) => handleNavClick(e, '/')}
              className="hover:text-[#0B2545] whitespace-nowrap"
            >
              Portal Home
            </a>
            <a
              href="/verify"
              onClick={(e) => handleNavClick(e, '/verify')}
              className="hover:text-[#0B2545] whitespace-nowrap"
            >
              Verify Credential
            </a>
            <a
              href="/download"
              onClick={(e) => handleNavClick(e, '/download')}
              className="hover:text-[#0B2545] whitespace-nowrap"
            >
              Download PDF
            </a>
            <a
              href="/about"
              onClick={(e) => handleNavClick(e, '/about')}
              className="hover:text-[#0B2545] whitespace-nowrap"
            >
              Institutional Charter
            </a>
            <a
              href="/admin/login"
              onClick={(e) => handleNavClick(e, '/admin/login')}
              className="hover:text-[#0B2545] whitespace-nowrap"
            >
              Administrator Sign In
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
