import type { UploadResponsePayload, WorkspaceSnapshot } from '../../shared/types.ts';

const WORKSPACE_STORAGE_KEY = 'yira_workspace_id';

export function getWorkspaceId(): string {
  if (typeof window === 'undefined') return 'default_workspace';
  let existing = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
  if (!existing || !/^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : Math.random().toString(36).slice(2, 18);
    existing = `ws_${rand}`;
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, existing);
  }
  return existing;
}

export async function fetchAnalysis(): Promise<WorkspaceSnapshot> {
  const res = await fetch('/api/analysis', {
    headers: {
      'X-Workspace-Id': getWorkspaceId(),
    },
  });
  if (!res.ok) {
    throw new Error('Failed to load workspace analysis.');
  }
  return (await res.json()) as WorkspaceSnapshot;
}

export async function uploadDocuments(files: File[]): Promise<UploadResponsePayload> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }

  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      'X-Workspace-Id': getWorkspaceId(),
    },
    body: formData,
  });

  const payload = await res.json();
  if (!res.ok && !payload.outcomes) {
    throw new Error(payload.error || 'Failed to upload documents.');
  }
  return payload as UploadResponsePayload;
}

export async function removeDocument(documentId: string): Promise<WorkspaceSnapshot> {
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
    headers: {
      'X-Workspace-Id': getWorkspaceId(),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete document.');
  }
  return (await res.json()) as WorkspaceSnapshot;
}

export async function clearAllDocuments(): Promise<WorkspaceSnapshot> {
  const res = await fetch('/api/documents', {
    method: 'DELETE',
    headers: {
      'X-Workspace-Id': getWorkspaceId(),
    },
  });
  if (!res.ok) {
    throw new Error('Failed to clear workspace documents.');
  }
  return (await res.json()) as WorkspaceSnapshot;
}

export async function downloadPdfReport(): Promise<void> {
  const res = await fetch('/api/report/pdf', {
    method: 'GET',
    headers: {
      'X-Workspace-Id': getWorkspaceId(),
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Unable to generate PDF report.');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `year-in-review-report-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
