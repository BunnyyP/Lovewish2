import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updatePassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
  Auth,
} from 'firebase/auth';
import {
  getFirestore,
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
    cachedDb = firebaseConfig.firestoreDatabaseId
      ? getFirestore(cachedApp, firebaseConfig.firestoreDatabaseId)
      : getFirestore(cachedApp);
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

export async function testConnection(): Promise<boolean> {
  const { db } = getFirebaseClient();
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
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
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName) {
    await updateProfile(cred.user, { displayName }).catch(() => {});
  }
  await sendEmailVerification(cred.user).catch(() => {});
  const idToken = await cred.user.getIdToken();
  return { user: cred.user, idToken };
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

export function subscribeFirebaseAuth(cb: (user: FirebaseUser | null) => void) {
  const { auth } = getFirebaseClient();
  if (!auth) return () => {};
  return onAuthStateChanged(auth, cb);
}

export { firebaseConfig };
