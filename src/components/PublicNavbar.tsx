import { Heart, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { usePlatform } from '../context/PlatformContext';
import { navigateTo } from '../utils/router';
import { PWAInstallButton } from './PWAInstallButton';

export function PublicNavbar() {
  const { settings, customerUser } = usePlatform();
  const [mobileOpen, setMobileOpen] = useState(false);
  const brandName = settings?.brandName || 'LoveWish';

  const scrollToSection = (id: string) => {
    setMobileOpen(false);
    if (window.location.pathname !== '/') {
      navigateTo(`/#${id}`);
      setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToTop = () => {
    setMobileOpen(false);
    if (window.location.pathname !== '/') {
      navigateTo('/');
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FFF9F6]/94 backdrop-blur-xl border-b border-rose-200/60">
      <div className="max-w-6xl mx-auto px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={scrollToTop}
          className="flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer group shrink-0 min-h-[40px]"
        >
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br from-rose-700 to-rose-900 text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform duration-200">
            <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-amber-200 text-amber-200" />
          </div>
          <span className="font-fraunces text-base sm:text-xl font-bold tracking-tight text-[#2B0D18] whitespace-nowrap">
            {brandName}
          </span>
        </button>

        {/* Zone 2: Clean single-line desktop navigation links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-stone-700" aria-label="Primary">
          <button
            type="button"
            onClick={scrollToTop}
            className="hover:text-rose-800 hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('categories')}
            className="hover:text-rose-800 hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Explore Themes
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('how-it-works')}
            className="hover:text-rose-800 hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('faq')}
            className="hover:text-rose-800 hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            FAQs
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('contact')}
            className="hover:text-rose-800 hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Contact
          </button>
        </nav>

        {/* Zone 3: Account & menu controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

          <button
            type="button"
            onClick={() => navigateTo(customerUser ? '/dashboard' : '/login')}
            className="lg:hidden px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-[#2B0D18] text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            {customerUser ? 'Dashboard' : 'Login'}
          </button>

          <div className="hidden lg:flex items-center gap-2 shrink-0">
            {customerUser ? (
              <button
                type="button"
                onClick={() => navigateTo('/dashboard')}
                className="px-4 py-2 min-h-[38px] rounded-xl bg-[#2B0D18] hover:bg-[#3F1324] text-white text-sm font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                My Dashboard
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigateTo('/login')}
                  className="px-3 py-2 min-h-[38px] rounded-xl text-sm font-semibold text-stone-700 hover:text-rose-900 hover:bg-rose-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/order')}
                  className="px-4 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-600 hover:to-rose-500 text-white text-sm font-semibold shadow-xs cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  Create Surprise
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] flex items-center justify-center rounded-xl text-stone-800 hover:bg-rose-50 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Hamburger Menu */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-rose-200/70 bg-[#FFFDFB] px-4 py-3.5 space-y-3 shadow-lg"
        >
          <div className="flex flex-col divide-y divide-rose-100/80 text-sm font-medium text-[#2B0D18]">
            <button
              type="button"
              onClick={scrollToTop}
              className="text-left min-h-[44px] flex items-center px-2 hover:bg-rose-50/70 rounded-lg cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('categories')}
              className="text-left min-h-[44px] flex items-center px-2 hover:bg-rose-50/70 rounded-lg cursor-pointer"
            >
              Explore Themes
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="text-left min-h-[44px] flex items-center px-2 hover:bg-rose-50/70 rounded-lg cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq')}
              className="text-left min-h-[44px] flex items-center px-2 hover:bg-rose-50/70 rounded-lg cursor-pointer"
            >
              FAQs
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('contact')}
              className="text-left min-h-[44px] flex items-center px-2 hover:bg-rose-50/70 rounded-lg cursor-pointer"
            >
              Contact
            </button>
            <PWAInstallButton variant="menu" />
          </div>

          <div className="pt-2.5 border-t border-rose-200/70 flex flex-col sm:flex-row gap-2">
            {customerUser ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigateTo('/dashboard');
                  }}
                  className="w-full sm:flex-1 min-h-[44px] py-2.5 rounded-xl bg-[#2B0D18] text-white text-sm font-semibold cursor-pointer"
                >
                  My Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigateTo('/order');
                  }}
                  className="w-full sm:flex-1 min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-rose-700 to-rose-600 text-white text-sm font-semibold cursor-pointer"
                >
                  Create Surprise
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigateTo('/order');
                  }}
                  className="w-full sm:flex-1 min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-rose-700 to-rose-600 text-white text-sm font-semibold cursor-pointer"
                >
                  Create Your Surprise
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigateTo('/login');
                  }}
                  className="w-full sm:flex-1 min-h-[44px] py-2.5 rounded-xl border border-rose-200 text-stone-800 text-sm font-semibold cursor-pointer"
                >
                  Customer Login
                </button>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
