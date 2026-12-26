import { lazy, Suspense, useEffect } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PlatformProvider } from './context/PlatformContext';
import { useAppRoute } from './utils/router';
import { applyDocumentSeo, getRouteSeoMeta } from './utils/seo';
import { stopAllThemeAudio } from './utils/audio';
import { LandingPage } from './pages/LandingPage';
import { OfflineIndicator } from './components/OfflineIndicator';

const OrderCheckoutPage = lazy(() =>
  import('./pages/OrderCheckoutPage').then((m) => ({ default: m.OrderCheckoutPage }))
);
const PaymentPage = lazy(() =>
  import('./pages/PaymentPage').then((m) => ({ default: m.PaymentPage }))
);
const CustomerLoginPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.CustomerLoginPage }))
);
const SetupPasswordPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.SetupPasswordPage }))
);
const CustomerDashboard = lazy(() =>
  import('./pages/CustomerDashboard').then((m) => ({ default: m.CustomerDashboard }))
);
const ProjectCustomizerPage = lazy(() =>
  import('./pages/ProjectCustomizerPage').then((m) => ({ default: m.ProjectCustomizerPage }))
);
const PublicSurprisePage = lazy(() =>
  import('./pages/PublicSurprisePage').then((m) => ({ default: m.PublicSurprisePage }))
);
const AdminLoginPage = lazy(() =>
  import('./pages/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const SuperAdminDashboard = lazy(() =>
  import('./pages/SuperAdminDashboard').then((m) => ({ default: m.SuperAdminDashboard }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const LegalPage = lazy(() =>
  import('./pages/LegalPage').then((m) => ({ default: m.LegalPage }))
);

function safeDecode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen bg-[#FCF7F4] flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-rose-200 border-t-rose-700 animate-spin" />
        <p className="text-xs font-medium text-stone-500">Loading Lovewish...</p>
      </div>
    </div>
  );
}

function AppRouter() {
  const { pathname } = useAppRoute();
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  useEffect(() => {
    applyDocumentSeo(getRouteSeoMeta(normalizedPath));
  }, [normalizedPath]);

  // Guaranteed silence on homepage and clean stop whenever switching between or exiting theme routes
  useEffect(() => {
    stopAllThemeAudio();
  }, [normalizedPath]);

  const renderRoute = () => {
    if (normalizedPath === '/' || normalizedPath === '') {
      return <LandingPage />;
    }

    if (normalizedPath === '/order') {
      return <OrderCheckoutPage />;
    }

    if (normalizedPath.startsWith('/pay/')) {
      const rawId = normalizedPath.slice('/pay/'.length).split('/')[0] || '';
      const orderId = safeDecode(rawId);
      if (!orderId) return <NotFoundPage path={pathname} />;
      return <PaymentPage orderId={orderId} />;
    }

    if (normalizedPath === '/login') {
      return <CustomerLoginPage defaultMode="login" />;
    }

    if (normalizedPath === '/register' || normalizedPath === '/signup') {
      return <CustomerLoginPage defaultMode="signup" />;
    }

    if (normalizedPath === '/setup-password') {
      return <SetupPasswordPage />;
    }

    if (normalizedPath === '/dashboard') {
      return <CustomerDashboard />;
    }

    if (normalizedPath.startsWith('/customize/')) {
      const rawId = normalizedPath.slice('/customize/'.length).split('/')[0] || '';
      const projectId = safeDecode(rawId);
      if (!projectId) return <NotFoundPage path={pathname} />;
      return <ProjectCustomizerPage projectId={projectId} />;
    }

    if (normalizedPath.startsWith('/s/')) {
      const rawId = normalizedPath.slice('/s/'.length).split('/')[0] || '';
      const shareId = safeDecode(rawId);
      if (!shareId) return <NotFoundPage path={pathname} />;
      return <PublicSurprisePage shareId={shareId} />;
    }

    if (normalizedPath.startsWith('/demo/')) {
      const rawSlug = normalizedPath.slice('/demo/'.length).split('/')[0] || '';
      const demoSlug = safeDecode(rawSlug);
      if (!demoSlug) return <NotFoundPage path={pathname} />;
      return <PublicSurprisePage demoSlug={demoSlug} />;
    }

    if (normalizedPath === '/admin/login') {
      return <AdminLoginPage />;
    }

    if (normalizedPath === '/admin') {
      return <SuperAdminDashboard />;
    }

    if (normalizedPath === '/privacy') {
      return <LegalPage mode="privacy" />;
    }

    if (normalizedPath === '/terms') {
      return <LegalPage mode="terms" />;
    }

    return <NotFoundPage path={pathname} />;
  };

  return (
    <ErrorBoundary resetKey={pathname}>
      <Suspense fallback={<RouteLoadingFallback />}>{renderRoute()}</Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PlatformProvider>
        <AppRouter />
        <OfflineIndicator />
      </PlatformProvider>
    </ErrorBoundary>
  );
}
