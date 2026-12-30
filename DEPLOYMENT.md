# Aqua Connect — Vercel Deployment & Permanent Image Upload Guide

## Why "Image upload failed" Happened Before
On the original static Vercel deployment (`https://aquaconnect-fx1d.vercel.app/report`):
1. Firebase Storage failed (CORS / rules / billing bucket configuration).
2. The fallback called `POST /api/uploads`, which returned **HTTP 405 Method Not Allowed** because there was no Vercel Serverless Function and the SPA rewrite redirected `/api/*` to `index.html`.
3. Selected photos were also compressed twice, and mobile camera pickers with blank MIME types could be rejected.

## What Is Fixed in This Build
- **`api/uploads.ts` + `vercel.json`**: Real Vercel Serverless Function wired ahead of SPA fallback routing.
- **3-Tier Permanent Storage Pipeline** (no temporary local disk storage):
  1. **Firebase Storage** (`uploadBytesResumable` with live progress & stall timeout).
  2. **`POST /api/uploads`** → uploads permanently to **Vercel Blob** (if `BLOB_READ_WRITE_TOKEN` is set) or **Cloudinary** (if `CLOUDINARY_CLOUD_NAME` and `CLOUDINARY_UPLOAD_PRESET` are set).
  3. **Permanent Firestore `complaint_media` Collection** → stores strictly compressed JPEG documents (`<= 280 KB` each, linked by `complaintId`) so uploads still succeed permanently even when external Storage/Blob billing is not yet enabled.
- **JPG, JPEG, PNG & WebP** validation by both MIME type and file extension.
- **Mobile Camera & Gallery**: Separate **Take Photo (Camera)** and **Choose from Gallery** buttons plus desktop drag-and-drop.
- **Single-pass client compression** with instant previews, dimensions, byte savings, remove controls, per-file upload progress, and clear error messages.

## Deploying to Vercel
1. Push this project to your GitHub repository and import it into Vercel (or run `vercel --prod`).
2. **Framework Preset**: Vite (`npm run build`, output directory: `dist`).
3. **Recommended Permanent Storage (Vercel Blob)**:
   - Open your Vercel project → **Storage** → **Create Database** → **Blob**.
   - Click **Connect to Project** — Vercel automatically sets `BLOB_READ_WRITE_TOKEN`.
4. **Alternative Permanent Storage (Cloudinary)**:
   - Set `CLOUDINARY_CLOUD_NAME` and `CLOUDINARY_UPLOAD_PRESET` (unsigned preset) in Vercel **Settings → Environment Variables**.
5. **Optional: Enable Firebase Storage CORS**:
   If you also want direct client uploads to Firebase Storage, deploy `storage.rules` and apply CORS:
   ```json
   [
     {
       "origin": ["https://aquaconnect-fx1d.vercel.app", "http://localhost:3000"],
       "method": ["GET", "POST", "PUT", "DELETE", "HEAD"],
       "maxAgeSeconds": 3600,
       "responseHeader": ["Content-Type", "Authorization", "x-goog-resumable"]
     }
   ]
   ```
   Run: `gsutil cors set cors.json gs://<your-storage-bucket>`
6. **Firebase Authorized Domains**:
   In Firebase Console → **Authentication → Settings → Authorized domains**, add your production domain (e.g., `aquaconnect-fx1d.vercel.app`).
7. Redeploy on Vercel and verify `POST https://<your-domain>/api/uploads` returns JSON (not HTTP 405).
