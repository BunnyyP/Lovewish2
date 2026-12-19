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

  return (
    <header className="sticky top-0 z-40 bg-[#FFF9F6]/90 backdrop-blur-xl border-b border-rose-200/60 transition-colors">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-4">
        {/* Left: Wordmark */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            navigateTo('/');
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-700 to-rose-900 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform duration-200">
            <Heart className="w-4 h-4 fill-amber-200 text-amber-200" />
          </div>
          <span className="font-fraunces text-xl font-bold tracking-tight text-[#2B0D18] whitespace-nowrap">
            {brandName}
          </span>
        </button>

        {/* Center: Clean nav links (max 4) */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-stone-700">
          <button
            type="button"
            onClick={() => scrollToSection('categories')}
            className="hover:text-rose-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Categories
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('pricing')}
            className="hover:text-rose-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Pricing
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('how-it-works')}
            className="hover:text-rose-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('faq')}
            className="hover:text-rose-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            FAQ
          </button>
        </nav>

        {/* Right: Auth / Install / Primary Action */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <PWAInstallButton variant="compact" />
          {customerUser ? (
            <button
              type="button"
              onClick={() => navigateTo('/dashboard')}
              className="px-4 py-2 rounded-xl bg-[#2B0D18] hover:bg-[#3F1324] text-white text-sm font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              My Dashboard
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigateTo('/login')}
                className="px-3.5 py-2 rounded-xl text-sm font-semibold text-stone-700 hover:text-rose-900 hover:bg-rose-50 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                Customer Login
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/order')}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-600 hover:to-rose-500 text-white text-sm font-semibold shadow-sm cursor-pointer transition-all duration-200 whitespace-nowrap shrink-0"
              >
                Create Surprise
              </button>
            </>
          )}
        </div>

        {/* Mobile & Tablet actions: Install App + Menu button */}
        <div className="lg:hidden flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle Menu"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-stone-700 hover:bg-rose-50 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Dropdown */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-rose-200/70 bg-[#FFFDFB] px-4 py-4 space-y-3 shadow-lg">
          <div className="grid grid-cols-2 gap-2 text-sm font-medium text-stone-700">
            <button type="button" onClick={() => scrollToSection('categories')} className="text-left min-h-[44px] flex items-center py-2 px-3 rounded-lg hover:bg-rose-50 cursor-pointer">
              Categories
            </button>
            <button type="button" onClick={() => scrollToSection('pricing')} className="text-left min-h-[44px] flex items-center py-2 px-3 rounded-lg hover:bg-rose-50 cursor-pointer">
              Pricing
            </button>
            <button type="button" onClick={() => scrollToSection('how-it-works')} className="text-left min-h-[44px] flex items-center py-2 px-3 rounded-lg hover:bg-rose-50 cursor-pointer">
              How It Works
            </button>
            <button type="button" onClick={() => scrollToSection('faq')} className="text-left min-h-[44px] flex items-center py-2 px-3 rounded-lg hover:bg-rose-50 cursor-pointer">
              FAQ
            </button>
          </div>
          <div className="pt-2 border-t border-rose-100 flex flex-col sm:flex-row gap-2">
            {customerUser ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  navigateTo('/dashboard');
                }}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#2B0D18] text-white text-sm font-semibold cursor-pointer"
              >
                My Dashboard
              </button>
            ) : (
              <>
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
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigateTo('/order');
                  }}
                  className="w-full sm:flex-1 min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-rose-700 to-rose-600 text-white text-sm font-semibold cursor-pointer"
                >
                  Create a Surprise
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
