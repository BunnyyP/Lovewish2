import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo, useRef } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { AuthSessionUser, CategoryItem, PackagePlan, PlatformSettings } from '../types';
import {
  api,
  CustomerEntitlements,
  setAdminToken,
  setCustomerToken,
  setFirebaseIdTokenProvider,
} from '../services/apiClient';
import {
  getCurrentFirebaseIdToken,
  signOutFirebase,
  subscribeFirebaseAuth,
  testConnection,
} from '../services/firebaseClient';
import {
  fetchCategoriesFromFirestore,
  fetchPackagesFromFirestore,
  fetchPlatformSettingsFromFirestore,
  pickFresherTimestamped,
  subscribePlatformSettingsFromFirestore,
  toEpochMs,
} from '../services/firestoreService';
import { filterAndNormalizeCanonicalCategories } from '../utils/catalogLock';
import { isSafeQrImageUrl } from '../utils/paymentStatus';

interface PlatformContextValue {
  categories: CategoryItem[];
  packages: PackagePlan[];
  settings: PlatformSettings | null;
  bootstrapLoading: boolean;
  bootstrapError: string | null;
  sessionLoading: boolean;
  firebaseUser: FirebaseUser | null;
  firebaseAuthReady: boolean;
  refreshBootstrap: () => Promise<void>;
  refreshSession: () => Promise<void>;
  customerUser: AuthSessionUser | null;
  customerEntitlements: CustomerEntitlements | null;
  entitlementsLoading: boolean;
  refreshEntitlements: () => Promise<void>;
  adminUser: AuthSessionUser | null;
  setCustomerSession: (token: string | null, user: AuthSessionUser | null) => void;
  setAdminSession: (token: string | null, user: AuthSessionUser | null) => void;
  logoutCustomer: () => Promise<void>;
  logoutAdmin: () => Promise<void>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

function mergeCategoriesByFreshness(
  apiCats: CategoryItem[],
  fsCats: CategoryItem[],
  apiCategoryMeta?: Array<{ slug: string; isActive: boolean; updatedAt: string }>
): CategoryItem[] {
  const bySlug = new Map<string, CategoryItem>();
  apiCats.forEach((c) => {
    if (c?.slug) bySlug.set(c.slug, c);
  });
  const metaBySlug = new Map<string, { isActive: boolean; updatedAt: string }>();
  (apiCategoryMeta || []).forEach((m) => {
    if (m?.slug) metaBySlug.set(m.slug, m);
  });

  fsCats.forEach((fsCat) => {
    if (!fsCat?.slug) return;
    const existing = bySlug.get(fsCat.slug);
    const meta = metaBySlug.get(fsCat.slug);
    if (!existing && meta && !meta.isActive && toEpochMs(meta.updatedAt) >= toEpochMs(fsCat.updatedAt)) {
      return;
    }
    const chosen = pickFresherTimestamped(existing, fsCat);
    if (chosen) bySlug.set(fsCat.slug, chosen);
  });
  return filterAndNormalizeCanonicalCategories(Array.from(bySlug.values()));
}

function mergePackagesByFreshness(
  apiPkgs: PackagePlan[],
  fsPkgs: PackagePlan[]
): PackagePlan[] {
  const byId = new Map<string, PackagePlan>();
  apiPkgs.forEach((p) => {
    if (p?.id) byId.set(p.id, p);
  });
  fsPkgs.forEach((fsPkg) => {
    if (!fsPkg?.id) return;
    const existing = byId.get(fsPkg.id);
    const chosen = pickFresherTimestamped(existing, fsPkg);
    if (chosen) byId.set(fsPkg.id, chosen);
  });
  return Array.from(byId.values())
    .filter((p) => p.isActive)
    .sort((a, b) => a.price - b.price);
}

export function PlatformProvider({ children }: { children: ReactNode }) {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [packages, setPackages] = useState<PackagePlan[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [customerUser, setCustomerUser] = useState<AuthSessionUser | null>(null);
  const [customerEntitlements, setCustomerEntitlements] = useState<CustomerEntitlements | null>(null);
  const [entitlementsLoading, setEntitlementsLoading] = useState(false);
  const [adminUser, setAdminUser] = useState<AuthSessionUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const lastBootstrapFetchRef = useRef<number>(0);

  const refreshEntitlements = useCallback(async () => {
    setEntitlementsLoading(true);
    try {
      const res = await api.getCustomerEntitlements();
      setCustomerEntitlements(res.entitlements || null);
    } catch {
      // Clear only on auth errors; keep safe default empty when unauthenticated
      setCustomerEntitlements(null);
    } finally {
      setEntitlementsLoading(false);
    }
  }, []);

  const refreshBootstrap = useCallback(async () => {
    setBootstrapError(null);
    try {
      lastBootstrapFetchRef.current = Date.now();
      let apiErrorMessage: string | null = null;
      const [apiRes, fsCategories, fsPackages, fsSettings] = await Promise.all([
        api.getBootstrap().catch((err) => {
          apiErrorMessage = err instanceof Error ? err.message : String(err);
          return null;
        }),
        fetchCategoriesFromFirestore().catch(() => [] as CategoryItem[]),
        fetchPackagesFromFirestore().catch(() => [] as PackagePlan[]),
        fetchPlatformSettingsFromFirestore().catch(() => null),
      ]);

      const mergedCats = mergeCategoriesByFreshness(
        apiRes?.categories || [],
        fsCategories,
        apiRes?.categoryMeta
      );
      if (mergedCats.length > 0) {
        setCategories(mergedCats);
      } else if (apiRes?.categories) {
        setCategories(filterAndNormalizeCanonicalCategories(apiRes.categories));
      }

      const mergedPkgs = mergePackagesByFreshness(
        apiRes?.packages || [],
        fsPackages
      );
      if (mergedPkgs.length > 0) {
        setPackages(mergedPkgs);
      } else if (apiRes?.packages) {
        setPackages(apiRes.packages);
      }

      const freshestSettings = pickFresherTimestamped(
        apiRes?.settings || null,
        fsSettings
      );
      if (freshestSettings) {
        const preservedQr =
          (isSafeQrImageUrl(freshestSettings.upiQrUrl) ? freshestSettings.upiQrUrl : '') ||
          (isSafeQrImageUrl(apiRes?.settings?.upiQrUrl) ? apiRes?.settings?.upiQrUrl : '') ||
          (isSafeQrImageUrl(fsSettings?.upiQrUrl) ? fsSettings?.upiQrUrl : '');
        setSettings((prev) => {
          const newest = pickFresherTimestamped(prev, freshestSettings);
          if (!newest) return prev ?? freshestSettings;
          const nextQr =
            (isSafeQrImageUrl(newest.upiQrUrl) ? newest.upiQrUrl : '') ||
            preservedQr ||
            (isSafeQrImageUrl(prev?.upiQrUrl) ? prev?.upiQrUrl : '') ||
            '';
          const next = {
            ...(prev || ({} as PlatformSettings)),
            ...newest,
            upiQrUrl: nextQr,
          };
          if (prev && JSON.stringify(prev) === JSON.stringify(next)) {
            return prev;
          }
          return next;
        });
      }

      if (!apiRes && mergedCats.length === 0 && mergedPkgs.length === 0) {
        setBootstrapError(
          apiErrorMessage ||
            'Unable to load LoveWish catalog right now. Please check your connection and try again.'
        );
      }
    } catch (err: any) {
      console.warn('Bootstrap load issue:', err);
      setBootstrapError(
        err?.message ||
          'Unable to load LoveWish catalog right now. Please check your connection and try again.'
      );
    } finally {
      setBootstrapLoading(false);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const sess = await api.getSession();
      setCustomerUser(sess.customerUser || null);
      setAdminUser(sess.adminUser || null);
    } catch {
      // Keep current session state on transient network failure
    } finally {
      setSessionLoading(false);
    }
  }, []);

  useEffect(() => {
    setFirebaseIdTokenProvider(() => getCurrentFirebaseIdToken());
    refreshBootstrap();
    refreshSession();

    const unsubAuth = subscribeFirebaseAuth((user) => {
      setFirebaseUser(user);
      setFirebaseAuthReady(true);
    });

    let disposed = false;
    let unsubSettings: (() => void) | null = null;

    const connectSettingsListener = async () => {
      if (disposed || unsubSettings) return;
      const connected = await testConnection().catch(() => false);
      if (!connected || disposed || unsubSettings) return;
      unsubSettings = subscribePlatformSettingsFromFirestore((fsSettings) => {
        setSettings((prev) => {
          if (!prev) return fsSettings;
          const incomingMs = toEpochMs(fsSettings.updatedAt);
          const currentMs = toEpochMs(prev.updatedAt);
          if (incomingMs > 0 && currentMs > 0 && incomingMs < currentMs) {
            return prev;
          }
          const safeIncomingQr = isSafeQrImageUrl(fsSettings.upiQrUrl) ? fsSettings.upiQrUrl : '';
          const safePrevQr = isSafeQrImageUrl(prev.upiQrUrl) ? prev.upiQrUrl : '';
          const next = {
            ...prev,
            ...fsSettings,
            upiQrUrl: safeIncomingQr || safePrevQr || '',
          };
          if (JSON.stringify(prev) === JSON.stringify(next)) {
            return prev;
          }
          return next;
        });
      });
    };

    connectSettingsListener();

    const handleOnline = () => {
      connectSettingsListener();
      if (Date.now() - lastBootstrapFetchRef.current > 5_000) {
        refreshBootstrap();
      }
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!unsubSettings) {
        connectSettingsListener();
      }
      if (Date.now() - lastBootstrapFetchRef.current > 45_000) {
        refreshBootstrap();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      disposed = true;
      setFirebaseIdTokenProvider(null);
      unsubAuth();
      if (unsubSettings) {
        unsubSettings();
        unsubSettings = null;
      }
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [refreshBootstrap, refreshSession]);

  useEffect(() => {
    if (customerUser?.uid) {
      refreshEntitlements();
    } else {
      setCustomerEntitlements(null);
    }
  }, [customerUser?.uid, refreshEntitlements]);

  const setCustomerSession = useCallback((token: string | null, user: AuthSessionUser | null) => {
    setCustomerToken(token);
    setCustomerUser(user);
    if (!user) {
      setCustomerEntitlements(null);
    }
  }, []);

  const setAdminSession = useCallback((token: string | null, user: AuthSessionUser | null) => {
    setAdminToken(token);
    setAdminUser(user);
  }, []);

  const logoutCustomer = useCallback(async () => {
    setCustomerToken(null);
    setCustomerUser(null);
    setCustomerEntitlements(null);
    await api.logoutCustomer().catch(() => {});
    await signOutFirebase().catch(() => {});
  }, []);

  const logoutAdmin = useCallback(async () => {
    setAdminToken(null);
    setAdminUser(null);
    await api.logoutAdmin().catch(() => {});
    await signOutFirebase().catch(() => {});
  }, []);

  const contextValue = useMemo<PlatformContextValue>(
    () => ({
      categories,
      packages,
      settings,
      bootstrapLoading,
      bootstrapError,
      sessionLoading,
      firebaseUser,
      firebaseAuthReady,
      refreshBootstrap,
      refreshSession,
      customerUser,
      customerEntitlements,
      entitlementsLoading,
      refreshEntitlements,
      adminUser,
      setCustomerSession,
      setAdminSession,
      logoutCustomer,
      logoutAdmin,
    }),
    [
      categories,
      packages,
      settings,
      bootstrapLoading,
      bootstrapError,
      sessionLoading,
      firebaseUser,
      firebaseAuthReady,
      refreshBootstrap,
      refreshSession,
      customerUser,
      customerEntitlements,
      entitlementsLoading,
      refreshEntitlements,
      adminUser,
      setCustomerSession,
      setAdminSession,
      logoutCustomer,
      logoutAdmin,
    ]
  );

  return (
    <PlatformContext.Provider value={contextValue}>
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('usePlatform must be used within PlatformProvider');
  }
  return ctx;
}

export function useOptionalPlatform() {
  return useContext(PlatformContext);
}
