import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  EmailAuthProvider,
  linkWithCredential,
  signInWithPopup,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updatePassword,
  reauthenticateWithCredential,
  updateProfile,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
  Auth,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDocFromServer,
  Firestore,
} from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let cachedStorage: FirebaseStorage | null = null;

export function getFirebaseClient() {
  if (typeof window === 'undefined') {
    return { app: null, auth: null, db: null, storage: null };
  }

  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!cachedAuth && cachedApp) {
    cachedAuth = getAuth(cachedApp);
  }
  if (!cachedDb && cachedApp) {
    const dbId = firebaseConfig.firestoreDatabaseId || undefined;
    try {
      // Force long-polling to avoid WebChannel streaming stalls behind buffering proxies/iframes
      const firestoreSettings = {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 20 },
        ignoreUndefinedProperties: true,
      };
      cachedDb = dbId
        ? initializeFirestore(cachedApp, firestoreSettings, dbId)
        : initializeFirestore(cachedApp, firestoreSettings);
    } catch {
      cachedDb = dbId ? getFirestore(cachedApp, dbId) : getFirestore(cachedApp);
    }
  }
  if (!cachedStorage && cachedApp) {
    cachedStorage = getStorage(cachedApp);
  }

  return { app: cachedApp, auth: cachedAuth, db: cachedDb, storage: cachedStorage };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const { auth } = getFirebaseClient();
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFriendlyAppError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  if (!raw.trim()) return fallback;
  if (raw.trim().startsWith('{') && raw.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
      const inner = String(parsed?.error || '').toLowerCase();
      if (inner.includes('permission') || inner.includes('insufficient')) {
        return 'Cloud sync permission was denied. Please sign in again with the same account and retry.';
      }
      if (inner.includes('unavailable') || inner.includes('offline') || inner.includes('network')) {
        return 'Cloud storage is temporarily unreachable. Please check your connection and try again.';
      }
      if (parsed?.error) {
        return String(parsed.error);
      }
    } catch {
      return fallback;
    }
  }
  return raw;
}

export function isTransientFirestoreError(error: unknown): boolean {
  const errObj = error as { code?: unknown; message?: unknown } | null;
  const code = String(errObj?.code || '').toLowerCase();
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    code === 'cancelled' ||
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('from server') ||
    msg.includes('could not reach') ||
    msg.includes('timeout') ||
    msg.includes('deadline') ||
    msg.includes('failed to fetch') ||
    msg.includes('transport')
  );
}

export function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

let connectionCheckInFlight: Promise<boolean> | null = null;
let connectionVerified = false;

export async function testConnection(): Promise<boolean> {
  if (connectionVerified) return true;
  if (isBrowserOffline()) return false;
  if (connectionCheckInFlight) return connectionCheckInFlight;

  const { db } = getFirebaseClient();
  if (!db) return false;

  connectionCheckInFlight = (async () => {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      connectionVerified = true;
      return true;
    } catch (error) {
      if (isTransientFirestoreError(error)) {
        console.warn('Firestore is temporarily unreachable; using server API fallback until connected.');
      } else {
        console.warn('Firestore connectivity check failed:', error instanceof Error ? error.message : String(error));
      }
      return false;
    } finally {
      connectionCheckInFlight = null;
    }
  })();

  return connectionCheckInFlight;
}

export async function signInWithGooglePopup(): Promise<{
  user: FirebaseUser;
  idToken: string;
}> {
  const { auth } = getFirebaseClient();
  if (!auth) throw new Error('Firebase Auth is unavailable');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const idToken = await cred.user.getIdToken();
  return { user: cred.user, idToken };
}

export async function signInFirebaseEmail(email: string, password: string) {
  const { auth } = getFirebaseClient();
  if (!auth) throw new Error('Firebase Auth unavailable');
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const idToken = await cred.user.getIdToken();
  return { user: cred.user, idToken };
}

export async function signUpFirebaseEmail(
  email: string,
  password: string,
  displayName?: string
) {
  const { auth } = getFirebaseClient();
  if (!auth) throw new Error('Firebase Auth unavailable');
  const normalizedEmail = email.trim().toLowerCase();
  const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
  if (displayName?.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() }).catch(() => {});
  }
  await sendEmailVerification(cred.user).catch(() => {});
  const idToken = await cred.user.getIdToken(true);
  return { user: cred.user, idToken, linkedAnonymous: false };
}

/**
 * Safely upgrades the current anonymous Firebase user to a full Email/Password account
 * using linkWithCredential, preserving the exact same Firebase UID and all guest
 * orders, payments, and projects owned by that UID.
 */
export async function linkAnonymousWithEmailPassword(
  email: string,
  password: string,
  displayName?: string
) {
  const { auth } = getFirebaseClient();
  if (!auth?.currentUser || !auth.currentUser.isAnonymous) {
    throw new Error('No active guest session is available to link.');
  }
  const normalizedEmail = email.trim().toLowerCase();
  const credential = EmailAuthProvider.credential(normalizedEmail, password);
  const result = await linkWithCredential(auth.currentUser, credential);
  if (displayName?.trim()) {
    await updateProfile(result.user, { displayName: displayName.trim() }).catch(() => {});
  }
  await sendEmailVerification(result.user).catch(() => {});
  const idToken = await result.user.getIdToken(true);
  return { user: result.user, idToken, linkedAnonymous: true };
}

/**
 * Uses anonymous account linking when a guest session is active so no guest orders or
 * drafts are orphaned under a previous UID; otherwise creates a fresh Email/Password account.
 */
export async function createOrLinkCustomerWithEmailPassword(
  email: string,
  password: string,
  displayName?: string
) {
  const { auth } = getFirebaseClient();
  if (!auth) throw new Error('Firebase Auth unavailable');
  if (auth.currentUser?.isAnonymous) {
    return linkAnonymousWithEmailPassword(email, password, displayName);
  }
  return signUpFirebaseEmail(email, password, displayName);
}

export function hasPasswordProvider(user: FirebaseUser | null | undefined): boolean {
  return Boolean(user?.providerData?.some((p) => p.providerId === 'password'));
}

export function hasGoogleProvider(user: FirebaseUser | null | undefined): boolean {
  return Boolean(user?.providerData?.some((p) => p.providerId === 'google.com'));
}

export async function sendFirebaseVerificationEmail() {
  const { auth } = getFirebaseClient();
  if (!auth?.currentUser) return false;
  await sendEmailVerification(auth.currentUser);
  return true;
}

export async function updateFirebasePassword(newPassword: string) {
  const { auth } = getFirebaseClient();
  if (!auth?.currentUser) return false;
  await updatePassword(auth.currentUser, newPassword);
  return true;
}

/**
 * Enforces Firebase's current-password / recent-login check via reauthenticateWithCredential
 * before updating the user's password inside Firebase Authentication.
 */
export async function reauthenticateAndUpdateFirebasePassword(
  currentPassword: string,
  newPassword: string
) {
  const { auth } = getFirebaseClient();
  const user = auth?.currentUser;
  if (!user || !user.email) {
    throw new Error('Please sign in with your Firebase Email/Password account to change your password.');
  }
  if (!currentPassword) {
    throw new Error('Please enter your current password to verify your identity.');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
  return true;
}

export async function reloadFirebaseUser(): Promise<FirebaseUser | null> {
  const { auth } = getFirebaseClient();
  if (!auth?.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function resetFirebasePassword(email: string) {
  const { auth } = getFirebaseClient();
  if (!auth) throw new Error('Firebase Auth unavailable');
  await sendPasswordResetEmail(auth, email);
}

export async function signOutFirebase() {
  const { auth } = getFirebaseClient();
  if (!auth) return;
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors
  }
}

export async function getCurrentFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  try {
    const { auth } = getFirebaseClient();
    const user = auth?.currentUser;
    if (!user || user.isAnonymous) return null;
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function getFirebaseIdTokenAllowAnonymous(forceRefresh = false): Promise<string | null> {
  try {
    const { auth } = getFirebaseClient();
    const user = auth?.currentUser;
    if (!user) return null;
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function signInFirebaseAnonymously(): Promise<{
  user: FirebaseUser;
  idToken: string;
  errorCode?: string;
} | null> {
  try {
    const { auth } = getFirebaseClient();
    if (!auth) return null;
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      return { user: auth.currentUser, idToken };
    }
    const cred = await signInAnonymously(auth);
    const idToken = await cred.user.getIdToken();
    return { user: cred.user, idToken };
  } catch (err) {
    const errObj = err as { code?: unknown } | null;
    const code = String(errObj?.code || '');
    console.warn('Anonymous Firebase Auth unavailable:', code || err);
    return null;
  }
}

export function formatFirebaseAuthError(error: unknown): {
  code: string;
  message: string;
  providerDisabled?: boolean;
} {
  const errObj = error as { code?: unknown; message?: unknown } | null;
  const code = String(errObj?.code || '');
  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      providerDisabled: true,
      message: 'Email/Password sign-in is not yet enabled in Firebase Console. Enable it under Authentication -> Sign-in method, or use Google Sign-In.',
    };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return { code, message: 'Invalid email or password.' };
  }
  if (code === 'auth/invalid-email') {
    return { code, message: 'Please enter a valid email address.' };
  }
  if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use') {
    return {
      code,
      message:
        'An account with this email already exists. Please sign in with your password (or reset it) to keep your orders safe.',
    };
  }
  if (code === 'auth/provider-already-linked') {
    return {
      code,
      message: 'Email/Password sign-in is already linked to this account.',
    };
  }
  if (code === 'auth/requires-recent-login') {
    return {
      code,
      message: 'For your security, please sign out and sign in again before changing your password.',
    };
  }
  if (code === 'auth/weak-password') {
    return { code, message: 'Password is too weak. Please use at least 6 characters.' };
  }
  if (code === 'auth/too-many-requests') {
    return { code, message: 'Too many attempts. Please wait a minute and try again.' };
  }
  if (code === 'auth/network-request-failed') {
    return { code, message: 'Network error while connecting to Firebase Auth. Check your internet connection.' };
  }
  return {
    code,
    message: error instanceof Error ? error.message : String(error || 'Authentication error.'),
  };
}

export function subscribeFirebaseAuth(cb: (user: FirebaseUser | null) => void) {
  const { auth } = getFirebaseClient();
  if (!auth) return () => {};
  return onAuthStateChanged(auth, cb);
}

export { firebaseConfig };
