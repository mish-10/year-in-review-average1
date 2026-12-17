import fs from 'node:fs';
import path from 'node:path';
import type { UploadedDocumentRecord, UploadedDocumentSummary, WorkspaceSnapshot } from '../shared/types.ts';
import { analyzeDocuments } from './analyzer.ts';

const CACHE_DIR = path.resolve(process.cwd(), '.analyst-cache');
const VALID_WORKSPACE_ID = /^[a-zA-Z0-9_-]{8,64}$/;

const memoryWorkspaces = new Map<string, UploadedDocumentRecord[]>();

function ensureCacheDir(): void {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

function getWorkspaceFilePath(workspaceId: string): string {
  if (!VALID_WORKSPACE_ID.test(workspaceId)) {
    throw new Error('Invalid workspace identifier.');
  }
  const resolved = path.resolve(CACHE_DIR, `${workspaceId}.json`);
  if (!resolved.startsWith(CACHE_DIR + path.sep)) {
    throw new Error('Invalid workspace path.');
  }
  return resolved;
}

export function sanitizeWorkspaceId(raw: unknown): string {
  if (typeof raw === 'string' && VALID_WORKSPACE_ID.test(raw.trim())) {
    return raw.trim();
  }
  return 'default_workspace';
}

export function loadWorkspaceDocuments(workspaceId: string): UploadedDocumentRecord[] {
  const safeId = sanitizeWorkspaceId(workspaceId);
  const cached = memoryWorkspaces.get(safeId);
  if (cached) return cached;

  try {
    ensureCacheDir();
    const filePath = getWorkspaceFilePath(safeId);
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryWorkspaces.set(safeId, parsed);
        return parsed;
      }
    }
  } catch {
    // Fallback to empty workspace if cache file is unreadable
  }

  const empty: UploadedDocumentRecord[] = [];
  memoryWorkspaces.set(safeId, empty);
  return empty;
}

export function saveWorkspaceDocuments(
  workspaceId: string,
  docs: UploadedDocumentRecord[]
): void {
  const safeId = sanitizeWorkspaceId(workspaceId);
  memoryWorkspaces.set(safeId, docs);
  try {
    ensureCacheDir();
    const filePath = getWorkspaceFilePath(safeId);
    fs.writeFileSync(filePath, JSON.stringify(docs), 'utf8');
  } catch {
    // Non-fatal disk cache failure; in-memory state remains authoritative
  }
}

export function toDocumentSummary(doc: UploadedDocumentRecord): UploadedDocumentSummary {
  return {
    id: doc.id,
    fileName: doc.fileName,
    format: doc.format,
    sizeBytes: doc.sizeBytes,
    uploadedAt: doc.uploadedAt,
    entryCount: doc.entryCount,
    datedEntryCount: doc.datedEntryCount,
    expenseEntryCount: doc.expenseEntryCount,
    wordCount: doc.wordCount,
    detectedYears: doc.detectedYears,
    previewExcerpt: doc.previewExcerpt,
  };
}

export function buildWorkspaceSnapshot(workspaceId: string): WorkspaceSnapshot {
  const docs = loadWorkspaceDocuments(workspaceId);
  return {
    documents: docs.map(toDocumentSummary),
    analysis: analyzeDocuments(docs),
  };
}
