import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { detectFormat, processUploadedFile } from './server/extractors.ts';
import { generateAnalysisPdfBuffer } from './server/pdfReport.ts';
import {
  buildWorkspaceSnapshot,
  loadWorkspaceDocuments,
  sanitizeWorkspaceId,
  saveWorkspaceDocuments,
  toDocumentSummary,
} from './server/workspaceStore.ts';
import type { UploadFileOutcome } from './shared/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_FILES_PER_BATCH = 20;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_FILES_PER_BATCH,
  },
  fileFilter: (_req, file, cb) => {
    const extFormat = detectFormat(file.originalname);
    if (!extFormat) {
      cb(
        new Error(
          `Unsupported file format for "${file.originalname}". Allowed formats: PDF, TXT, CSV, XLSX, DOCX.`
        )
      );
      return;
    }
    cb(null, true);
  },
});

function getWorkspaceIdFromReq(req: Request): string {
  const headerVal = req.headers['x-workspace-id'];
  const queryVal = req.query.workspaceId;
  return sanitizeWorkspaceId(
    typeof headerVal === 'string'
      ? headerVal
      : typeof queryVal === 'string'
      ? queryVal
      : undefined
  );
}

async function createServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, mode: 'rule-based-standard-edition' });
  });

  app.get('/api/analysis', (req: Request, res: Response) => {
    const workspaceId = getWorkspaceIdFromReq(req);
    const snapshot = buildWorkspaceSnapshot(workspaceId);
    res.json(snapshot);
  });

  const uploadMiddleware = (req: Request, res: Response, next: NextFunction) => {
    upload.array('files', MAX_FILES_PER_BATCH)(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            error: 'One or more files exceed the 10 MB maximum file size limit.',
          });
          return;
        }
        if (err.code === 'LIMIT_FILE_COUNT') {
          res.status(400).json({
            error: `Maximum ${MAX_FILES_PER_BATCH} files can be uploaded in a single batch.`,
          });
          return;
        }
        res.status(400).json({ error: `Upload error: ${err.message}` });
        return;
      }
      if (err instanceof Error) {
        res.status(400).json({ error: err.message });
        return;
      }
      next();
    });
  };

  const handleUpload = async (req: Request, res: Response) => {
    const workspaceId = getWorkspaceIdFromReq(req);
    const uploadedFiles = (req.files as Express.Multer.File[] | undefined) ?? [];

    if (uploadedFiles.length === 0) {
      res.status(400).json({
        error:
          'No files were received. Please select one or more PDF, TXT, CSV, XLSX, or DOCX files.',
      });
      return;
    }

    const currentDocs = [...loadWorkspaceDocuments(workspaceId)];
    const outcomes: UploadFileOutcome[] = [];

    for (const file of uploadedFiles) {
      const cleanName = path.basename(file.originalname || 'unnamed');
      try {
        const processed = await processUploadedFile(cleanName, file.size, file.buffer);
        currentDocs.push(processed);
        outcomes.push({
          fileName: cleanName,
          status: 'processed',
          document: toDocumentSummary(processed),
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to extract content from file.';
        outcomes.push({
          fileName: cleanName,
          status: 'rejected',
          reason: message,
        });
      }
    }

    saveWorkspaceDocuments(workspaceId, currentDocs);
    const snapshot = buildWorkspaceSnapshot(workspaceId);

    const anyProcessed = outcomes.some((o) => o.status === 'processed');
    if (!anyProcessed && outcomes.length > 0) {
      res.status(422).json({
        error: outcomes[0].reason || 'All uploaded files failed validation or extraction.',
        outcomes,
        snapshot,
      });
      return;
    }

    res.json({
      outcomes,
      snapshot,
    });
  };

  app.post('/api/upload', uploadMiddleware, handleUpload);
  app.post('/api/documents/upload', uploadMiddleware, handleUpload);

  app.delete('/api/documents/:id', (req: Request, res: Response) => {
    const workspaceId = getWorkspaceIdFromReq(req);
    const targetId = String(req.params.id || '');
    const currentDocs = loadWorkspaceDocuments(workspaceId);
    const filtered = currentDocs.filter((d) => d.id !== targetId);

    if (filtered.length === currentDocs.length) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    saveWorkspaceDocuments(workspaceId, filtered);
    res.json(buildWorkspaceSnapshot(workspaceId));
  });

  app.delete('/api/documents', (req: Request, res: Response) => {
    const workspaceId = getWorkspaceIdFromReq(req);
    saveWorkspaceDocuments(workspaceId, []);
    res.json(buildWorkspaceSnapshot(workspaceId));
  });

  app.get('/api/report/pdf', async (req: Request, res: Response) => {
    const workspaceId = getWorkspaceIdFromReq(req);
    const snapshot = buildWorkspaceSnapshot(workspaceId);

    if (!snapshot.analysis.hasData) {
      res.status(400).json({
        error: 'Cannot generate a PDF report before uploading and analyzing at least one document.',
      });
      return;
    }

    try {
      const pdfBuffer = await generateAnalysisPdfBuffer(
        snapshot.documents,
        snapshot.analysis
      );
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="year-in-review-report-${stamp}.pdf"`
      );
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.send(pdfBuffer);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate PDF report.';
      res.status(500).json({ error: message });
    }
  });

  // Ensure all unknown /api routes and API errors strictly return JSON
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api')) {
      const message = err instanceof Error ? err.message : 'Internal server error.';
      res.status(500).json({ error: message });
      return;
    }
    next(err);
  });

  // Mount Vite in dev, or serve static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Year-in-Review Analyst server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
