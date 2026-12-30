import { put } from '@vercel/blob';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB max raw binary payload

interface UploadRequestBody {
  dataUrl?: string;
  fileName?: string;
  mimeType?: string;
  complaintId?: string;
}

interface ParsedImage {
  buffer: Buffer;
  mimeType: string;
  extension: string;
}

function parseDataUrl(dataUrl: string, fallbackMime?: string): ParsedImage {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Invalid image payload. Only JPG, JPEG, PNG, and WebP data URLs are accepted.');
  }
  const rawMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const normalizedMime = fallbackMime && ALLOWED_MIME_TYPES.has(fallbackMime.toLowerCase())
    ? (fallbackMime.toLowerCase() === 'image/jpg' ? 'image/jpeg' : fallbackMime.toLowerCase())
    : rawMime;

  const cleanBase64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0) {
    throw new Error('Uploaded image file is empty.');
  }
  if (buffer.length > MAX_BYTES) {
    throw new Error('Uploaded image exceeds the 5 MB size limit.');
  }

  // Verify basic image magic bytes to prevent disguised non-image payloads
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (!isJpeg && !isPng && !isWebp) {
    throw new Error('File contents do not match a valid JPG, PNG, or WebP image.');
  }

  const extension = isPng ? 'png' : isWebp ? 'webp' : 'jpg';
  const finalMime = isPng ? 'image/png' : isWebp ? 'image/webp' : normalizedMime === 'image/png' || normalizedMime === 'image/webp' ? 'image/jpeg' : normalizedMime;

  return { buffer, mimeType: finalMime, extension };
}

function sanitizeSegment(value: string, fallback: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || fallback;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS, GET');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method === 'GET') {
    const blobToken = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
    const hasBlob = blobToken.startsWith('vercel_blob_rw_');
    const provider = hasBlob
      ? 'vercel-blob'
      : process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_UPLOAD_PRESET
        ? 'cloudinary'
        : 'firestore-media-fallback';
    return res.status(200).json({ ok: true, provider, accepts: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'] });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST to upload images.' });
  }

  try {
    const body: UploadRequestBody = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (!body.dataUrl || typeof body.dataUrl !== 'string') {
      return res.status(400).json({ error: 'Missing image dataUrl in request body.' });
    }

    const parsed = parseDataUrl(body.dataUrl, body.mimeType);
    const complaintSegment = sanitizeSegment(String(body.complaintId || 'general'), 'general');
    const safeName = sanitizeSegment(String(body.fileName || 'photo').replace(/\.[^.]+$/, ''), 'photo');
    const objectKey = `aquaconnect/complaints/${complaintSegment}/${safeName}_${Date.now()}.${parsed.extension}`;

    // 1. Permanent storage via Vercel Blob (recommended for Vercel production)
    let blobWarning: string | undefined;
    const blobToken = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
    if (blobToken) {
      if (!blobToken.startsWith('vercel_blob_rw_')) {
        blobWarning = 'BLOB_READ_WRITE_TOKEN does not match the Vercel Blob read-write token format.';
        console.warn('[api/uploads]', blobWarning);
      } else {
        try {
          const blob = await put(objectKey, parsed.buffer, {
            access: 'public',
            contentType: parsed.mimeType,
            addRandomSuffix: true,
            token: blobToken,
          });
          return res.status(200).json({
            ok: true,
            url: blob.url,
            pathname: blob.pathname,
            provider: 'vercel-blob',
            sizeBytes: parsed.buffer.length,
            mimeType: parsed.mimeType,
          });
        } catch (blobErr) {
          blobWarning = blobErr instanceof Error ? blobErr.message : 'Vercel Blob rejected the upload.';
          console.warn('[api/uploads] Vercel Blob upload failed, falling back:', blobWarning);
        }
      }
    }

    // 2. Permanent storage via Cloudinary unsigned upload preset
    let cloudWarning: string | undefined;
    const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
    const uploadPreset = (process.env.CLOUDINARY_UPLOAD_PRESET || '').trim();
    if (cloudName && uploadPreset) {
      try {
        const formData = new FormData();
        const uint8 = new Uint8Array(parsed.buffer);
        formData.append('file', new Blob([uint8], { type: parsed.mimeType }), `${safeName}.${parsed.extension}`);
        formData.append('upload_preset', uploadPreset);
        formData.append('folder', `aquaconnect/complaints/${complaintSegment}`);

        const cloudResp = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
          method: 'POST',
          body: formData,
        });

        if (!cloudResp.ok) {
          const errPayload = await cloudResp.json().catch(() => ({}));
          throw new Error(errPayload?.error?.message || `Cloudinary returned HTTP ${cloudResp.status}.`);
        }

        const uploaded = await cloudResp.json();
        return res.status(200).json({
          ok: true,
          url: uploaded.secure_url,
          publicId: uploaded.public_id,
          provider: 'cloudinary',
          sizeBytes: parsed.buffer.length,
          mimeType: parsed.mimeType,
        });
      } catch (cloudErr) {
        cloudWarning = cloudErr instanceof Error ? cloudErr.message : 'Cloudinary rejected the upload.';
        console.warn('[api/uploads] Cloudinary upload failed, falling back:', cloudWarning);
      }
    }

    // 3. No valid external object store token available — signal client to persist
    // permanently in Firestore `complaint_media` (never temporary local disk).
    const combinedWarning = [blobWarning, cloudWarning].filter(Boolean).join(' | ');
    return res.status(503).json({
      ok: false,
      code: 'CLOUD_STORAGE_NOT_CONFIGURED',
      fallback: 'firestore-media',
      error: combinedWarning
        ? `External storage unavailable (${combinedWarning}). Falling back to permanent Firestore media storage.`
        : 'External object storage token is not configured on this server. Using permanent Firestore media storage instead.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to process uploaded image.';
    return res.status(400).json({ ok: false, error: message });
  }
}
