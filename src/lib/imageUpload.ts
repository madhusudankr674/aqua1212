import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_TYPES,
  MAX_PHOTOS_PER_REPORT,
  MAX_RAW_IMAGE_BYTES,
  type CompressedPhoto,
  type StorageProvider,
} from '../types/aqua';
import { auth, db, handleFirestoreError, OperationType, storage } from './firebase';

const UPLOAD_API_ENDPOINT =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_UPLOAD_ENDPOINT ||
  '/api/uploads';

// In-memory cache for resolved ac-media:// references so repeated renders avoid extra reads
const mediaCache = new Map<string, string>();

export const MEDIA_SCHEME_PREFIX = 'ac-media://';
const MAX_FIRESTORE_DATA_URL_LENGTH = 380_000; // Strictly under Firestore's 1 MiB limit

function getFileExtension(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if ((ALLOWED_IMAGE_TYPES as readonly string[]).includes(mime)) {
    return true;
  }
  // Mobile browsers & Android gallery intents sometimes supply an empty or generic MIME type
  const ext = getFileExtension(file.name);
  if ((!mime || mime === 'application/octet-stream') && (ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(ext)) {
    return true;
  }
  return false;
}

export function validateSelectedImages(existingCount: number, incoming: File[]): string | null {
  if (incoming.length === 0) return null;
  if (existingCount + incoming.length > MAX_PHOTOS_PER_REPORT) {
    return `You can attach up to ${MAX_PHOTOS_PER_REPORT} photographs per report.`;
  }
  for (const file of incoming) {
    if (!isSupportedImageFile(file)) {
      return `Unsupported file "${file.name}". Please choose a JPG, JPEG, PNG, or WebP photograph.`;
    }
    if (file.size === 0) {
      return `File "${file.name}" appears to be empty. Please choose another image.`;
    }
    if (file.size > MAX_RAW_IMAGE_BYTES) {
      return `File "${file.name}" is larger than 12 MB. Please select a smaller photograph.`;
    }
  }
  return null;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not decode "${file.name}". Please try another JPG or PNG photo.`));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Browser image compression failed. Please try a different image.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not encode compressed photograph.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read compressed photograph.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Single-pass progressive compression (runs ONCE at selection time — never double-compressed).
 * Keeps photographs crisp while guaranteeing fast mobile uploads and permanent storage compatibility.
 */
export async function compressImageFile(file: File): Promise<CompressedPhoto> {
  const img = await loadImageElement(file);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  const passes: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1200, quality: 0.78 },
    { maxDim: 960, quality: 0.7 },
    { maxDim: 760, quality: 0.62 },
    { maxDim: 600, quality: 0.54 },
  ];

  let chosenBlob: Blob | null = null;
  let chosenDataUrl = '';
  let chosenW = naturalW;
  let chosenH = naturalH;

  for (const pass of passes) {
    const scale = Math.min(1, pass.maxDim / Math.max(naturalW, naturalH, 1));
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser Canvas 2D context is unavailable for image compression.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Fill white behind transparent PNGs before converting to compact JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await canvasToBlob(canvas, 'image/jpeg', pass.quality);
    const dataUrl = await blobToDataUrl(blob);

    chosenBlob = blob;
    chosenDataUrl = dataUrl;
    chosenW = targetW;
    chosenH = targetH;

    if (dataUrl.length <= MAX_FIRESTORE_DATA_URL_LENGTH) {
      break;
    }
  }

  if (!chosenBlob || !chosenDataUrl) {
    throw new Error(`Unable to compress "${file.name}".`);
  }

  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'photo';
  const compressedFileName = `${baseName}.jpg`;
  const compressedFile = new File([chosenBlob], compressedFileName, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
  const reductionPercent =
    file.size > 0 ? Math.max(0, Math.round(((file.size - chosenBlob.size) / file.size) * 100)) : 0;

  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    file: compressedFile,
    blob: chosenBlob,
    dataUrl: chosenDataUrl,
    fileName: compressedFileName,
    mimeType: 'image/jpeg',
    originalSize: file.size,
    compressedSize: chosenBlob.size,
    width: chosenW,
    height: chosenH,
    reductionPercent,
    uploadStatus: 'ready',
    uploadProgress: 0,
  };
}

interface UploadResult {
  url: string;
  provider: StorageProvider;
}

function uploadViaFirebaseStorage(
  complaintId: string,
  photo: CompressedPhoto,
  onProgress: (pct: number) => void
): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const objectPath = `complaints/${complaintId}/${photo.id}_${photo.fileName}`;
    const storageRef = ref(storage, objectPath);
    const task = uploadBytesResumable(storageRef, photo.blob, {
      contentType: photo.mimeType,
      customMetadata: {
        complaintId,
        originalFileName: photo.fileName,
      },
    });

    let settled = false;
    // Fail fast if Storage bucket has CORS/billing blocks so fallback runs immediately
    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          task.cancel();
        } catch {
          // ignore cancel errors
        }
        reject(new Error('Firebase Storage upload timed out.'));
      }
    }, 9000);

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.min(95, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 95));
          onProgress(pct);
        }
      },
      (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        reject(err);
      },
      async () => {
        if (settled) return;
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          settled = true;
          window.clearTimeout(timeout);
          onProgress(100);
          resolve({ url, provider: 'firebase-storage' });
        } catch (err) {
          settled = true;
          window.clearTimeout(timeout);
          reject(err);
        }
      }
    );
  });
}

async function uploadViaServerApi(
  complaintId: string,
  photo: CompressedPhoto,
  onProgress: (pct: number) => void
): Promise<UploadResult> {
  onProgress(55);
  const response = await fetch(UPLOAD_API_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dataUrl: photo.dataUrl,
      fileName: photo.fileName,
      mimeType: photo.mimeType,
      complaintId,
    }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const err = new Error(body?.error || `Upload API returned HTTP ${response.status}.`);
    (err as Error & { code?: string }).code = body?.code;
    throw err;
  }

  const data = await response.json();
  if (!data?.url || typeof data.url !== 'string') {
    throw new Error('Upload server did not return a permanent image URL.');
  }
  onProgress(100);
  const provider: StorageProvider =
    data.provider === 'cloudinary' ? 'cloudinary' : 'vercel-blob';
  return { url: data.url, provider };
}

async function uploadViaFirestoreMedia(
  complaintId: string,
  photo: CompressedPhoto,
  onProgress: (pct: number) => void
): Promise<UploadResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in before uploading photographs.');
  }
  if (photo.dataUrl.length > MAX_FIRESTORE_DATA_URL_LENGTH) {
    throw new Error(`Photograph "${photo.fileName}" is still too large after compression. Please try a smaller photo.`);
  }
  onProgress(70);
  const mediaId = `MED-${complaintId}-${photo.id}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96);
  const mediaPath = `complaint_media/${mediaId}`;

  try {
    await setDoc(doc(db, 'complaint_media', mediaId), {
      mediaId,
      complaintId,
      ownerUid: uid,
      fileName: photo.fileName.slice(0, 120),
      mimeType: photo.mimeType,
      width: photo.width,
      height: photo.height,
      sizeBytes: photo.compressedSize,
      dataUrl: photo.dataUrl,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, mediaPath);
  }

  const refUrl = `${MEDIA_SCHEME_PREFIX}${mediaId}`;
  mediaCache.set(mediaId, photo.dataUrl);
  onProgress(100);
  return { url: refUrl, provider: 'firestore-media' };
}

/**
 * 3-Tier Permanent Image Upload Pipeline:
 *  1) Server API (/api/uploads -> Vercel Blob or Cloudinary when configured) — avoids blocked browser CORS
 *  2) Firebase Storage (resumable upload with 9s fail-fast timeout)
 *  3) Permanent Firestore `complaint_media` document (strictly compressed, linked to complaintId)
 * Never relies on temporary local disk storage.
 */
export async function uploadSinglePhoto(
  complaintId: string,
  photo: CompressedPhoto,
  onProgress: (pct: number) => void
): Promise<UploadResult> {
  if (photo.uploadedUrl && photo.provider) {
    onProgress(100);
    return { url: photo.uploadedUrl, provider: photo.provider };
  }

  onProgress(15);

  const errors: string[] = [];

  // 1. Try /api/uploads first (works identically on Vercel production & Express dev server)
  try {
    return await uploadViaServerApi(complaintId, photo, onProgress);
  } catch (err) {
    const code = (err as Error & { code?: string })?.code;
    if (code !== 'CLOUD_STORAGE_NOT_CONFIGURED') {
      errors.push(err instanceof Error ? err.message : 'Upload API unavailable');
    }
  }

  // 2. Try Firebase Storage (when bucket rules & CORS are enabled)
  try {
    onProgress(35);
    return await uploadViaFirebaseStorage(complaintId, photo, onProgress);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Firebase Storage unavailable');
  }

  // 3. Always-working permanent Firestore `complaint_media` fallback
  try {
    return await uploadViaFirestoreMedia(complaintId, photo, onProgress);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Permanent database photo save failed');
  }

  throw new Error(
    `Could not upload "${photo.fileName}". ${errors[errors.length - 1] || 'Please check your connection and try again.'}`
  );
}

/**
 * Resolves any stored photo URL (HTTPS CDN, data URL, or ac-media:// Firestore ID).
 */
export async function resolveMediaUrl(url: string): Promise<string> {
  if (!url) return '';
  if (!url.startsWith(MEDIA_SCHEME_PREFIX)) return url;

  const mediaId = url.slice(MEDIA_SCHEME_PREFIX.length);
  const cached = mediaCache.get(mediaId);
  if (cached) return cached;

  try {
    const snap = await getDoc(doc(db, 'complaint_media', mediaId));
    if (snap.exists()) {
      const dataUrl = snap.data()?.dataUrl;
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        mediaCache.set(mediaId, dataUrl);
        return dataUrl;
      }
    }
    return '';
  } catch (err) {
    console.error('Failed to resolve complaint media:', mediaId, err);
    return '';
  }
}
