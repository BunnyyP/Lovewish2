import { Heart, Home, ArrowLeft, Compass } from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { navigateTo } from '../utils/router';

interface NotFoundPageProps {
  path?: string;
}

export function NotFoundPage({ path }: NotFoundPageProps) {
  const handleGoBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    } else {
      navigateTo('/');
    }
  };

  return (
    <div className="min-h-screen bg-[#FCF7F4] text-[#261119] font-dm-sans flex flex-col">
      <PublicNavbar />

      <main className="flex-1 flex items-center justify-center px-4 py-14 sm:py-20">
        <div className="max-w-lg w-full bg-white rounded-3xl border border-rose-200/80 shadow-sm p-8 sm:p-10 text-center space-y-6">
          <div className="relative mx-auto w-20 h-20 rounded-3xl bg-gradient-to-br from-rose-50 to-amber-50 border border-rose-200/80 flex items-center justify-center">
            <Heart className="w-8 h-8 text-rose-600/35 fill-rose-600/20" />
            <span className="absolute font-fraunces text-2xl font-bold text-rose-800">404</span>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-700">
              Page Not Found
            </p>
            <h1 className="font-fraunces text-2xl sm:text-3xl font-bold text-[#2B0D18]">
              We couldn&apos;t find that page
            </h1>
            <p className="text-sm text-[#5C444D] leading-relaxed">
              The link you opened may be mistyped, moved, or no longer available. Check the URL or head back to explore LoveWish.
            </p>
            {path && (
              <p className="text-xs font-mono text-stone-500 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 break-all">
                {path}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigateTo('/')}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              <Home className="w-4 h-4" />
              <span>Go to Home</span>
            </button>
            <button
              type="button"
              onClick={handleGoBack}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-rose-200 hover:bg-rose-50 text-[#2B0D18] text-sm font-semibold cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Go Back</span>
            </button>
          </div>

          <div className="pt-4 border-t border-rose-100 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-[#6B5059]">
            <button
              type="button"
              onClick={() => navigateTo('/order')}
              className="inline-flex items-center gap-1.5 hover:text-rose-800 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-rose-700" />
              <span>Create a Surprise</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/login')}
              className="hover:text-rose-800 cursor-pointer"
            >
              Customer Login
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/demo/valentine')}
              className="hover:text-rose-800 cursor-pointer"
            >
              Explore Live Demos
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
