import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { AuthSessionUser, CategoryItem, PackagePlan, PlatformSettings } from '../types';
import { api, setAdminToken, setCustomerToken } from '../services/apiClient';
import {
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

interface PlatformContextValue {
  categories: CategoryItem[];
  packages: PackagePlan[];
  settings: PlatformSettings | null;
  bootstrapLoading: boolean;
  sessionLoading: boolean;
  firebaseUser: FirebaseUser | null;
  firebaseAuthReady: boolean;
  refreshBootstrap: () => Promise<void>;
  refreshSession: () => Promise<void>;
  customerUser: AuthSessionUser | null;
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
  const [sessionLoading, setSessionLoading] = useState(true);
  const [customerUser, setCustomerUser] = useState<AuthSessionUser | null>(null);
  const [adminUser, setAdminUser] = useState<AuthSessionUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const lastBootstrapFetchRef = useRef<number>(0);

  const refreshBootstrap = useCallback(async () => {
    try {
      lastBootstrapFetchRef.current = Date.now();
      const [apiRes, fsCategories, fsPackages, fsSettings] = await Promise.all([
        api.getBootstrap().catch(() => null),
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
        setSettings((prev) => {
          const newest = pickFresherTimestamped(prev, freshestSettings);
          return newest ? { ...(prev || ({} as PlatformSettings)), ...newest } : freshestSettings;
        });
      }
    } catch (err) {
      console.warn('Bootstrap load issue:', err);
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
    refreshBootstrap();
    refreshSession();
    testConnection().catch(() => {});

    const unsubAuth = subscribeFirebaseAuth((user) => {
      setFirebaseUser(user);
      setFirebaseAuthReady(true);
    });

    const unsubSettings = subscribePlatformSettingsFromFirestore((fsSettings) => {
      setSettings((prev) => {
        if (!prev) return fsSettings;
        const incomingMs = toEpochMs(fsSettings.updatedAt);
        const currentMs = toEpochMs(prev.updatedAt);
        if (incomingMs > 0 && currentMs > 0 && incomingMs < currentMs) {
          return prev;
        }
        return { ...prev, ...fsSettings };
      });
    });

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (Date.now() - lastBootstrapFetchRef.current > 45_000) {
        refreshBootstrap();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      unsubAuth();
      unsubSettings();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [refreshBootstrap, refreshSession]);

  const setCustomerSession = useCallback((token: string | null, user: AuthSessionUser | null) => {
    setCustomerToken(token);
    setCustomerUser(user);
  }, []);

  const setAdminSession = useCallback((token: string | null, user: AuthSessionUser | null) => {
    setAdminToken(token);
    setAdminUser(user);
  }, []);

  const logoutCustomer = useCallback(async () => {
    setCustomerToken(null);
    setCustomerUser(null);
    await api.logoutCustomer().catch(() => {});
    await signOutFirebase().catch(() => {});
  }, []);

  const logoutAdmin = useCallback(async () => {
    setAdminToken(null);
    setAdminUser(null);
    await api.logoutAdmin().catch(() => {});
    await signOutFirebase().catch(() => {});
  }, []);

  return (
    <PlatformContext.Provider
      value={{
        categories,
        packages,
        settings,
        bootstrapLoading,
        sessionLoading,
        firebaseUser,
        firebaseAuthReady,
        refreshBootstrap,
        refreshSession,
        customerUser,
        adminUser,
        setCustomerSession,
        setAdminSession,
        logoutCustomer,
        logoutAdmin,
      }}
    >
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
