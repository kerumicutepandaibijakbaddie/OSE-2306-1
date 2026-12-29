import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, getAuth, setPersistence } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

/**
 * Firebase Web SDK Configuration.
 * Values load from Vite environment variables (recommended for Netlify),
 * falling back to the project config supplied for rumi-ose-hsse-dashboard.
 * Note: Firebase web config values are public client identifiers; data access
 * is strictly enforced server-side via Firebase Auth + Firestore Security Rules.
 */
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBl7NIwUrjWCkWULbHmxN1GGfSS_pmCGLo',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'rumi-ose-hsse-dashboard.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'rumi-ose-hsse-dashboard',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'rumi-ose-hsse-dashboard.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '649392494591',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID || '1:649392494591:web:b41954e3aca626524639ca',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-GW974FXE0B',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback to default persistence if storage is restricted
});
export const db = getFirestore(app);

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase client appears offline. Verify Firebase configuration.');
      return false;
    }
    // Permission denied simply confirms Firestore responded and rules are active.
    return true;
  }
}

export { firebaseConfig };
