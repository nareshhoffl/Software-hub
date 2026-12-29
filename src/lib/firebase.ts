import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { Category, SiteSettings, SoftwareItem } from '../types.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const logOutFirebase = () => signOut(auth);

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

let connectionTested = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function syncCatalogToFirestore(
  categories: Category[],
  software: SoftwareItem[],
  settings: SiteSettings,
): Promise<{ syncedCount: number }> {
  await auth.authStateReady();
  if (!auth.currentUser) {
    throw new Error('Sign in with your Google admin account first to sync with cloud storage.');
  }

  const batch = writeBatch(db);
  let count = 0;

  try {
    for (const cat of categories.slice(0, 40)) {
      const safeId = cat.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
      const safeSlug = cat.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 80);
      batch.set(doc(db, 'categories', safeId), {
        id: safeId,
        name: cat.name.slice(0, 80),
        slug: safeSlug || safeId.toLowerCase(),
        description: (cat.description || '').slice(0, 300),
        sortOrder: Number.isFinite(cat.sortOrder) ? cat.sortOrder : 0,
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }

    for (const item of software.slice(0, 150)) {
      const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
      const safeSlug = item.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 120);
      const safeCategory = item.categoryId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
      batch.set(doc(db, 'software', safeId), {
        id: safeId,
        name: item.name.slice(0, 120),
        slug: safeSlug || safeId.toLowerCase(),
        developer: item.developer.slice(0, 100),
        categoryId: safeCategory,
        version: item.version.slice(0, 40),
        fileSize: item.fileSize.slice(0, 40),
        osList: item.osList.slice(0, 10),
        summary: (item.summary || '').slice(0, 300),
        description: (item.description || '').slice(0, 5000),
        downloadUrl: (item.externalDownloadUrl || '').slice(0, 1000),
        officialWebsite: (item.officialWebsite || '').slice(0, 500),
        published: Boolean(item.published),
        featured: Boolean(item.featured),
        downloadCount: Math.max(0, Math.floor(item.downloadCount || 0)),
        uploadedAt: (item.uploadedAt || '').slice(0, 40),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }

    batch.set(doc(db, 'settings', 'public'), {
      siteName: settings.siteName.slice(0, 80),
      tagline: (settings.tagline || '').slice(0, 200),
      logoUrl: (settings.logoUrl || '').slice(0, 500),
      heroHeadline: (settings.heroHeadline || '').slice(0, 160),
      heroSubtitle: (settings.heroSubtitle || '').slice(0, 400),
      aboutContent: (settings.aboutContent || '').slice(0, 8000),
      contactEmail: (settings.contactEmail || '').slice(0, 200),
      contactContent: (settings.contactContent || '').slice(0, 4000),
      privacyContent: (settings.privacyContent || '').slice(0, 10000),
      termsContent: (settings.termsContent || '').slice(0, 10000),
      updatedAt: serverTimestamp(),
    });
    count += 1;

    await batch.commit();
    return { syncedCount: count };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'software/categories/settings');
  }
}
