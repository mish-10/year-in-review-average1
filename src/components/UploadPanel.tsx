import { Fragment, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Trash2,
  Upload,
} from 'lucide-react';
import type { UploadFileOutcome, UploadedDocumentSummary } from '../../shared/types.ts';

interface UploadPanelProps {
  documents: UploadedDocumentSummary[];
  isUploading: boolean;
  uploadError: string | null;
  outcomes: UploadFileOutcome[];
  onUploadFiles: (files: File[]) => void;
  onDeleteDocument: (id: string) => void;
  onClearAll: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadPanel({
  documents,
  isUploading,
  uploadError,
  outcomes,
  onUploadFiles,
  onDeleteDocument,
  onClearAll,
}: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const handleFileSelection = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onUploadFiles(Array.from(fileList));
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  return (
    <section id="upload" className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Document Upload &amp; Queue
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Accepted formats: PDF, TXT, CSV, XLSX, DOCX · Maximum 10 MB per file · Up to 20 files per batch
            </p>
          </div>
          {documents.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <Trash2 className="w-3.5 h-3.5 text-slate-500" />
              Clear Workspace
            </button>
          )}
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFileSelection(e.dataTransfer.files);
          }}
          className={`mt-5 border border-dashed rounded-lg px-6 py-8 text-center transition-colors ${
            isDragging
              ? 'border-blue-600 bg-blue-50/40'
              : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.txt,.csv,.xlsx,.docx"
            onChange={(e) => handleFileSelection(e.target.files)}
            className="sr-only"
            id="document-upload-input"
          />
          <div className="mx-auto w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 mb-3">
            <Upload className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-900">
            {isUploading
              ? 'Extracting content and running rule-based analysis...'
              : 'Drop annual logs, expense sheets, or reports here'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Files are parsed directly on the server without external APIs or synthetic data.
          </p>
          <div className="mt-4">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isUploading ? 'Processing Files...' : 'Select Documents'}
            </button>
          </div>
        </div>

        {/* Error & per-file upload outcomes */}
        {uploadError && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-md border border-rose-200 bg-rose-50 text-xs text-rose-800"
          >
            <span className="font-semibold">Upload rejected: </span>
            {uploadError}
          </div>
        )}

        {outcomes.length > 0 && (
          <div className="mt-4 divide-y divide-slate-100 border border-slate-200 rounded-md">
            {outcomes.map((outcome, idx) => (
              <div
                key={`${outcome.fileName}-${idx}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-medium text-slate-900 truncate">
                    {outcome.fileName}
                  </span>
                </div>
                {outcome.status === 'processed' && outcome.document ? (
                  <span className="text-emerald-700 font-medium tabular-nums whitespace-nowrap">
                    Processed · {outcome.document.entryCount} entries · {outcome.document.wordCount} words
                  </span>
                ) : (
                  <span className="text-rose-700 font-medium">
                    Rejected · {outcome.reason || 'Validation failed'}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Uploaded Document Table */}
        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Uploaded Documents ({documents.length})
            </h3>
          </div>

          {documents.length === 0 ? (
            <div className="py-8 text-center border border-slate-100 rounded-md bg-slate-50/40">
              <p className="text-sm text-slate-600">No documents uploaded yet.</p>
              <p className="text-xs text-slate-500 mt-1">
                Upload PDF, TXT, CSV, XLSX, or DOCX files above to populate your dashboard.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                    <th className="py-2.5 px-3">File Name</th>
                    <th className="py-2.5 px-3">Format</th>
                    <th className="py-2.5 px-3 text-right">Size</th>
                    <th className="py-2.5 px-3 text-right">Entries</th>
                    <th className="py-2.5 px-3 text-right">Dated</th>
                    <th className="py-2.5 px-3 text-right">Expenses</th>
                    <th className="py-2.5 px-3 text-right">Words</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {documents.map((doc) => {
                    const isExpanded = expandedId === doc.id;
                    const Icon =
                      doc.format === 'csv' || doc.format === 'xlsx'
                        ? FileSpreadsheet
                        : FileText;
                    return (
                      <Fragment key={doc.id}>
                        <tr className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3 font-medium text-slate-900">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedId(isExpanded ? null : doc.id)
                              }
                              className="inline-flex items-center gap-2 text-left hover:text-blue-700 cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                              <Icon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span className="truncate max-w-xs">{doc.fileName}</span>
                            </button>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 uppercase">
                            {doc.format}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {formatBytes(doc.sizeBytes)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                            {doc.entryCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {doc.datedEntryCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {doc.expenseEntryCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {doc.wordCount.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteDocument(doc.id)}
                              aria-label={`Remove ${doc.fileName}`}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-700 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr key={`${doc.id}-preview`} className="bg-slate-50/70">
                            <td colSpan={8} className="px-4 py-3 text-xs text-slate-600">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-1.5 text-slate-500">
                                <span>
                                  Uploaded {new Date(doc.uploadedAt).toLocaleString()}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Years detected:{' '}
                                  {doc.detectedYears.length > 0
                                    ? doc.detectedYears.join(', ')
                                    : 'None'}
                                </span>
                              </div>
                              <p className="font-mono text-[11px] text-slate-700 whitespace-pre-wrap break-words">
                                {doc.previewExcerpt || 'No text excerpt available.'}
                              </p>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
