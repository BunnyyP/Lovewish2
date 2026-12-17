import { Heart, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { usePlatform } from '../context/PlatformContext';
import { navigateTo } from '../utils/router';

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
    <header className="sticky top-0 z-40 bg-[#FFFDFB]/90 backdrop-blur-md border-b border-stone-200/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Wordmark */}
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="flex items-center gap-2.5 text-left cursor-pointer group"
        >
          <div className="w-9 h-9 rounded-xl bg-rose-700 text-white flex items-center justify-center shadow-sm group-hover:bg-rose-600 transition-colors">
            <Heart className="w-4 h-4 fill-white" />
          </div>
          <span className="font-serif-romantic text-xl font-bold tracking-tight text-stone-900">
            {brandName}
          </span>
        </button>

        {/* Center: Clean nav links (max 4) */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600">
          <button
            type="button"
            onClick={() => scrollToSection('categories')}
            className="hover:text-rose-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            Categories
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('pricing')}
            className="hover:text-rose-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            Pricing
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('how-it-works')}
            className="hover:text-rose-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('faq')}
            className="hover:text-rose-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            FAQ
          </button>
        </nav>

        {/* Right: Auth / Primary Action */}
        <div className="hidden md:flex items-center gap-3">
          {customerUser ? (
            <button
              type="button"
              onClick={() => navigateTo('/dashboard')}
              className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold cursor-pointer transition-colors whitespace-nowrap"
            >
              My Dashboard
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigateTo('/login')}
                className="px-3.5 py-2 rounded-xl text-sm font-semibold text-stone-700 hover:text-stone-950 hover:bg-stone-100 cursor-pointer transition-colors whitespace-nowrap"
              >
                Customer Login
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/order')}
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold shadow-sm cursor-pointer transition-colors whitespace-nowrap"
              >
                Create Surprise
              </button>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle Menu"
          className="md:hidden p-2 rounded-xl text-stone-700 hover:bg-stone-100 cursor-pointer"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-2 text-sm font-medium text-stone-700">
            <button type="button" onClick={() => scrollToSection('categories')} className="text-left py-2 px-3 rounded-lg hover:bg-stone-50 cursor-pointer">
              Categories
            </button>
            <button type="button" onClick={() => scrollToSection('pricing')} className="text-left py-2 px-3 rounded-lg hover:bg-stone-50 cursor-pointer">
              Pricing
            </button>
            <button type="button" onClick={() => scrollToSection('how-it-works')} className="text-left py-2 px-3 rounded-lg hover:bg-stone-50 cursor-pointer">
              How It Works
            </button>
            <button type="button" onClick={() => scrollToSection('faq')} className="text-left py-2 px-3 rounded-lg hover:bg-stone-50 cursor-pointer">
              FAQ
            </button>
          </div>
          <div className="pt-2 border-t border-stone-100 flex flex-col gap-2">
            {customerUser ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  navigateTo('/dashboard');
                }}
                className="w-full py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold cursor-pointer"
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
                  className="w-full py-2.5 rounded-xl border border-stone-300 text-stone-800 text-sm font-semibold cursor-pointer"
                >
                  Customer Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigateTo('/order');
                  }}
                  className="w-full py-2.5 rounded-xl bg-rose-700 text-white text-sm font-semibold cursor-pointer"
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
