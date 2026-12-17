import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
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
  subscribePlatformSettingsFromFirestore,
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

  const refreshBootstrap = useCallback(async () => {
    try {
      const [apiRes, fsCategories, fsPackages] = await Promise.all([
        api.getBootstrap().catch(() => null),
        fetchCategoriesFromFirestore().catch(() => [] as CategoryItem[]),
        fetchPackagesFromFirestore().catch(() => [] as PackagePlan[]),
      ]);

      const activeFsCats = filterAndNormalizeCanonicalCategories(fsCategories);
      const activeApiCats = filterAndNormalizeCanonicalCategories(apiRes?.categories || []);
      const activeFsPkgs = fsPackages
        .filter((p) => p.isActive)
        .sort((a, b) => a.price - b.price);

      if (fsCategories.length > 0 && activeFsCats.length > 0) {
        setCategories(activeFsCats);
      } else {
        setCategories(activeApiCats);
      }

      if (activeFsPkgs.length > 0) {
        setPackages(activeFsPkgs);
      } else if (apiRes?.packages) {
        setPackages(apiRes.packages);
      }

      if (apiRes?.settings) {
        setSettings((prev) => prev || apiRes.settings);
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
      setSettings((prev) => ({ ...(prev || ({} as PlatformSettings)), ...fsSettings }));
    });

    return () => {
      unsubAuth();
      unsubSettings();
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
