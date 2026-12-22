import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, browserLocalPersistence, setPersistence } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage, ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { OperationType, type FirestoreErrorInfo } from '../types';

const BINGO_FIREBASE_APP_NAME = 'BINGO';
const app = getApps().some((a) => a.name === BINGO_FIREBASE_APP_NAME)
  ? getApp(BINGO_FIREBASE_APP_NAME)
  : initializeApp(firebaseConfig, BINGO_FIREBASE_APP_NAME);

// CRITICAL: Always pass the explicit firestoreDatabaseId from firebase-applet-config.json
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

// Keep authenticated users logged in across refreshes and reopening
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence errors inside restricted browsing contexts
});

// Cache whether Firebase Storage is writable in this session so repeated uploads are instant
let storageUnavailableInSession = false;

export async function testConnection(): Promise<boolean> {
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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function parseFriendlyError(err: unknown): string {
  if (!err) return 'Something went wrong. Please try again.';
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('Quota exceeded')) {
    return 'Database usage limit reached for today. It resets at midnight Pacific.';
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
    return 'You do not have permission to perform this action.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in Firebase Console. Use Google Sign-In now, or enable Email/Password under Authentication → Sign-in method.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'No account found for that email address.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password should be at least 6 characters long.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Sign-in popup was closed before completing.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Network connection error. Please check your connection.';
  }
  if (raw.includes('storage/')) {
    return 'Cloud storage is not enabled right now. Images are automatically optimized for your account, or you can paste a direct https:// link.';
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error) return parseFriendlyError(parsed.error);
  } catch {
    // plain message
  }
  return raw.length > 180 ? 'An unexpected error occurred. Please try again.' : raw;
}

interface CompressOptions {
  maxWidth: number;
  maxHeight: number;
  quality: number;
  maxChars: number;
}

const FOLDER_COMPRESS_PRESETS: Record<string, CompressOptions> = {
  avatars: { maxWidth: 256, maxHeight: 256, quality: 0.78, maxChars: 55000 },
  banners: { maxWidth: 960, maxHeight: 380, quality: 0.76, maxChars: 120000 },
  posts: { maxWidth: 960, maxHeight: 960, quality: 0.74, maxChars: 160000 },
  stories: { maxWidth: 720, maxHeight: 1080, quality: 0.74, maxChars: 180000 },
  messages: { maxWidth: 720, maxHeight: 720, quality: 0.72, maxChars: 160000 },
  verification_docs: { maxWidth: 960, maxHeight: 1200, quality: 0.74, maxChars: 180000 },
};

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file. Please try a JPG, PNG, or WebP image.'));
    };
    img.src = objectUrl;
  });
}

function drawResizedCanvas(
  img: HTMLImageElement,
  maxWidth: number,
  maxHeight: number
): HTMLCanvasElement {
  let width = img.naturalWidth || img.width || maxWidth;
  let height = img.naturalHeight || img.height || maxHeight;
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  width = Math.max(1, Math.round(width * scale));
  height = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Paint white background in case PNG has transparency before JPEG conversion
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
  }
  return canvas;
}

export async function compressImageToDataUrl(
  file: File,
  folder = 'posts'
): Promise<string> {
  const preset = FOLDER_COMPRESS_PRESETS[folder] || FOLDER_COMPRESS_PRESETS.posts;
  const img = await loadImageElement(file);

  let maxW = preset.maxWidth;
  let maxH = preset.maxHeight;
  let quality = preset.quality;

  for (let attempt = 0; attempt < 5; attempt++) {
    const canvas = drawResizedCanvas(img, maxW, maxH);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= preset.maxChars) {
      return dataUrl;
    }
    quality = Math.max(0.42, quality - 0.12);
    maxW = Math.round(maxW * 0.78);
    maxH = Math.round(maxH * 0.78);
  }

  const finalCanvas = drawResizedCanvas(img, Math.min(maxW, 320), Math.min(maxH, 320));
  const finalUrl = finalCanvas.toDataURL('image/jpeg', 0.45);
  if (finalUrl.length > preset.maxChars) {
    throw new Error('This image is too large to process. Please choose a smaller photo.');
  }
  return finalUrl;
}

export async function compressImage(file: File, maxDimension = 1280, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const img = await loadImageElement(file);
    const canvas = drawResizedCanvas(img, maxDimension, maxDimension);
    return await new Promise<Blob>((resolve) => {
      canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', quality);
    });
  } catch {
    return file;
  }
}

function tryFirebaseStorageUpload(
  storagePath: string,
  blob: Blob,
  contentType: string,
  onProgress?: (pct: number) => void,
  timeoutMs = 3500
): Promise<string> {
  return new Promise((resolve, reject) => {
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, blob, { contentType });
    let settled = false;

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        task.cancel();
      } catch {
        // ignore cancel error
      }
      reject(new Error('storage/timeout'));
    }, timeoutMs);

    task.on(
      'state_changed',
      (snap) => {
        if (!settled && snap.totalBytes > 0 && onProgress) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(error);
      },
      async () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function uploadMediaFile(
  file: File,
  folder: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name);
  const maxBytes = isImage ? 15 * 1024 * 1024 : 50 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(isImage ? 'Images must be 15 MB or smaller.' : 'Videos/audio must be 50 MB or smaller.');
  }

  // Avatars and banners are always optimized and saved reliably so they never fail when Storage isn't configured
  if (isImage && (folder === 'avatars' || folder === 'banners')) {
    onProgress?.(40);
    const dataUrl = await compressImageToDataUrl(file, folder);
    onProgress?.(100);
    return dataUrl;
  }

  const uid = auth.currentUser?.uid;
  if (!uid) {
    if (isImage) {
      onProgress?.(100);
      return compressImageToDataUrl(file, folder);
    }
    throw new Error('Please sign in before uploading files.');
  }

  // If Storage is available and hasn't failed in this session, try it briefly first
  if (!storageUnavailableInSession) {
    try {
      const processedBlob = isImage ? await compressImage(file) : file;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
      const storagePath = `${folder}/${uid}/${Date.now()}_${safeName}`;
      const contentType =
        isImage && file.type !== 'image/gif' ? 'image/jpeg' : file.type || 'application/octet-stream';
      return await tryFirebaseStorageUpload(storagePath, processedBlob, contentType, onProgress, 3500);
    } catch {
      storageUnavailableInSession = true;
    }
  }

  // Graceful instant fallback for images: compress directly into a compact data URL
  if (isImage) {
    onProgress?.(60);
    const dataUrl = await compressImageToDataUrl(file, folder);
    onProgress?.(100);
    return dataUrl;
  }

  throw new Error(
    'Video and audio file uploads require Firebase Storage to be enabled. Please paste a direct https:// media link instead.'
  );
}

// Run connection check once at module load
testConnection();
