import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import uploadHandler from './api/uploads';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    const blobToken = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
    const hasBlob = blobToken.startsWith('vercel_blob_rw_');
    res.json({
      ok: true,
      service: 'aqua-connect',
      uploadStorage: hasBlob
        ? 'vercel-blob'
        : process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_UPLOAD_PRESET
          ? 'cloudinary'
          : 'firestore-media-fallback',
    });
  });

  app.all('/api/uploads', (req, res) => {
    void uploadHandler(req, res);
  });

  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Aqua Connect server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
