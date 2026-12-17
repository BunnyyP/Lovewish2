import { ErrorBoundary } from './components/ErrorBoundary';
import { PlatformProvider } from './context/PlatformContext';
import { useAppRoute } from './utils/router';
import { LandingPage } from './pages/LandingPage';
import { OrderCheckoutPage } from './pages/OrderCheckoutPage';
import { PaymentPage } from './pages/PaymentPage';
import { CustomerLoginPage, SetupPasswordPage } from './pages/AuthPages';
import { CustomerDashboard } from './pages/CustomerDashboard';
import { ProjectCustomizerPage } from './pages/ProjectCustomizerPage';
import { PublicSurprisePage } from './pages/PublicSurprisePage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { SuperAdminDashboard } from './pages/SuperAdminDashboard';
import { SurpriseExperienceViewer } from './components/SurpriseExperienceViewer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { loadSavedConfig } from './utils/storage';
import { hydrateSurpriseConfig } from './utils/defaultAssets';

function AppRouter() {
  const { pathname, query } = useAppRoute();

  // Preserve legacy ?s= compressed surprise link decoding seamlessly
  if (pathname === '/' && query.get('s')) {
    const legacyCfg = hydrateSurpriseConfig(loadSavedConfig());
    return <SurpriseExperienceViewer config={legacyCfg} readOnlyRecipient={true} />;
  }

  if (pathname === '/order') {
    return <OrderCheckoutPage />;
  }

  if (pathname.startsWith('/pay/')) {
    const orderId = decodeURIComponent(pathname.slice('/pay/'.length).split('/')[0] || '');
    return <PaymentPage orderId={orderId} />;
  }

  if (pathname === '/login') {
    return <CustomerLoginPage />;
  }

  if (pathname === '/setup-password') {
    return <SetupPasswordPage />;
  }

  if (pathname === '/dashboard') {
    return <CustomerDashboard />;
  }

  if (pathname.startsWith('/customize/')) {
    const projectId = decodeURIComponent(pathname.slice('/customize/'.length).split('/')[0] || '');
    return <ProjectCustomizerPage projectId={projectId} />;
  }

  if (pathname.startsWith('/s/')) {
    const shareId = decodeURIComponent(pathname.slice('/s/'.length).split('/')[0] || '');
    return <PublicSurprisePage shareId={shareId} />;
  }

  if (pathname.startsWith('/demo/')) {
    const demoSlug = decodeURIComponent(pathname.slice('/demo/'.length).split('/')[0] || 'birthday');
    return <PublicSurprisePage demoSlug={demoSlug} />;
  }

  if (pathname === '/admin/login') {
    return <AdminLoginPage />;
  }

  if (pathname === '/admin') {
    return <SuperAdminDashboard />;
  }

  return <LandingPage />;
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
