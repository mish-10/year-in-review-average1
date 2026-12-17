import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import type { UploadFileOutcome, WorkspaceSnapshot } from '../shared/types.ts';
import { HighlightsSection } from './components/HighlightsSection.tsx';
import { MonthlyChart } from './components/MonthlyChart.tsx';
import { SummaryReportSection } from './components/SummaryReportSection.tsx';
import { UploadPanel } from './components/UploadPanel.tsx';
import {
  clearAllDocuments,
  downloadPdfReport,
  fetchAnalysis,
  removeDocument,
  uploadDocuments,
} from './lib/workspaceClient.ts';

function formatMoney(amount: number, symbol: string): string {
  return `${symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function App() {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<UploadFileOutcome[]>([]);

  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchAnalysis()
      .then((data) => {
        if (active) {
          setSnapshot(data);
          setLoadError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load workspace.');
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUploadFiles = async (files: File[]) => {
    setIsUploading(true);
    setUploadError(null);
    setOutcomes([]);
    setPdfError(null);
    try {
      const result = await uploadDocuments(files);
      setOutcomes(result.outcomes);
      setSnapshot(result.snapshot);
      if (result.outcomes.every((o) => o.status === 'rejected')) {
        setUploadError(result.outcomes[0]?.reason || 'All uploaded files were rejected.');
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteDocument = async (id: string) => {
    try {
      const next = await removeDocument(id);
      setSnapshot(next);
      setOutcomes([]);
      setUploadError(null);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to remove document.');
    }
  };

  const handleClearAll = async () => {
    try {
      const next = await clearAllDocuments();
      setSnapshot(next);
      setOutcomes([]);
      setUploadError(null);
      setPdfError(null);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to clear workspace.');
    }
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    setPdfError(null);
    try {
      await downloadPdfReport();
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Unable to download PDF report.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const analysis = snapshot?.analysis;
  const documents = snapshot?.documents ?? [];
  const hasData = Boolean(analysis?.hasData);

  const peakMonthDisplay =
    analysis && analysis.mostActiveMonths.length > 0
      ? analysis.mostActiveMonths.map((m) => m.monthName.slice(0, 3)).join(', ')
      : 'Insufficient data';

  const peakMonthSub =
    analysis && analysis.mostActiveMonths.length > 0
      ? `${analysis.mostActiveMonths[0].activityCount} activities · ${analysis.activeMonthCount}/12 active months`
      : hasData
      ? 'No dated entries detected'
      : 'Awaiting documents';

  const expenseMainDisplay =
    analysis && analysis.expenseOverview.hasExpenseData
      ? formatMoney(
          analysis.expenseOverview.totalExpense,
          analysis.expenseOverview.currencySymbol
        )
      : 'Insufficient data';

  const expenseSubDisplay =
    analysis && analysis.expenseOverview.hasExpenseData
      ? `Avg ${formatMoney(
          analysis.expenseOverview.averagePerTransaction,
          analysis.expenseOverview.currencySymbol
        )}/entry · ${analysis.expenseOverview.transactionCount} entries`
      : hasData
      ? 'No expense figures found'
      : 'Awaiting documents';

  const maxKeywordCount =
    analysis && analysis.recurringKeywords.length > 0
      ? analysis.recurringKeywords[0].count
      : 1;

  const maxTopicCount =
    analysis && analysis.recurringTopics.length > 0
      ? analysis.recurringTopics[0].count
      : 1;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar: strict 3-zone contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Year-in-Review Analyst
          </a>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
            aria-label="Primary navigation"
          >
            <a
              href="#upload"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Upload
            </a>
            <a
              href="#analytics"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Analytics
            </a>
            <a
              href="#records"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Records
            </a>
            <a
              href="#report"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Summary Report
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              disabled={!hasData || isDownloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {isDownloadingPdf ? 'Preparing PDF...' : 'Download PDF Report'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Workspace Header */}
        <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-slate-200">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-medium text-slate-500">
              Standard Edition · Deterministic Rule-Based Engine
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Year-in-Review Analyst
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Upload real PDF, TXT, CSV, XLSX, or DOCX records to compute monthly activity distributions, expense totals, recurring topics, milestones, challenges, and a structured annual PDF report.
            </p>
          </div>

          {analysis && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
              <span>{analysis.documentCount} files</span>
              <span aria-hidden="true">·</span>
              <span>{analysis.totalWords.toLocaleString()} words parsed</span>
              <span aria-hidden="true">·</span>
              <span>
                Years:{' '}
                {analysis.detectedYears.length > 0
                  ? analysis.detectedYears.join(', ')
                  : 'Unspecified'}
              </span>
            </div>
          )}
        </section>

        {loadError && (
          <div
            role="alert"
            className="p-4 rounded-lg border border-rose-200 bg-rose-50 text-sm text-rose-800"
          >
            {loadError}
          </div>
        )}

        {/* 4-Column Statistics Cards */}
        <section aria-label="Key analytical statistics">
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="bg-white border border-slate-200 rounded-lg p-5 h-28 animate-pulse"
                >
                  <div className="h-3 w-24 bg-slate-200 rounded" />
                  <div className="h-6 w-20 bg-slate-200 rounded mt-3" />
                  <div className="h-3 w-32 bg-slate-100 rounded mt-3" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs font-medium text-slate-500">Total Activities</p>
                <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {hasData ? analysis?.totalActivities.toLocaleString() : 'Insufficient data'}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {hasData
                    ? `${analysis?.datedActivities} dated · ${analysis?.undatedActivities} undated`
                    : 'Upload records to calculate'}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs font-medium text-slate-500">Most Active Month</p>
                <p className="mt-2 text-2xl font-bold text-slate-900 truncate">
                  {peakMonthDisplay}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {peakMonthSub}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs font-medium text-slate-500">Expense Total</p>
                <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums truncate">
                  {expenseMainDisplay}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums truncate">
                  {expenseSubDisplay}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs font-medium text-slate-500">Recorded Signals</p>
                <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {hasData
                    ? `${analysis?.achievements.length ?? 0} / ${analysis?.challenges.length ?? 0}`
                    : 'Insufficient data'}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {hasData
                    ? `${analysis?.achievements.length ?? 0} achievements · ${analysis?.challenges.length ?? 0} challenges`
                    : 'Achievements vs. challenges'}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Upload & Document Queue */}
        <UploadPanel
          documents={documents}
          isUploading={isUploading}
          uploadError={uploadError}
          outcomes={outcomes}
          onUploadFiles={handleUploadFiles}
          onDeleteDocument={handleDeleteDocument}
          onClearAll={handleClearAll}
        />

        {/* Monthly Charts & Analytical Breakdown */}
        <section id="analytics" className="space-y-6">
          <MonthlyChart
            buckets={analysis?.monthlyBreakdown ?? []}
            hasDatedActivities={Boolean(analysis && analysis.datedActivities > 0)}
            hasExpenseData={Boolean(analysis?.expenseOverview.hasExpenseData)}
            currencySymbol={analysis?.expenseOverview.currencySymbol ?? '$'}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Activity Extremes, Quarters, and Expense Metrics */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
              <div className="pb-4 border-b border-slate-100">
                <h2 className="text-lg font-semibold text-slate-900">
                  Cadence, Extremes &amp; Expenses
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Quarter-by-quarter volume and monthly activity rankings
                </p>
              </div>

              {!hasData || !analysis || analysis.datedActivities === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-sm font-medium text-slate-700">Insufficient data</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Dated monthly entries are required to compute active extremes, quarterly distribution, and half-year trend direction.
                  </p>
                </div>
              ) : (
                <>
                  {/* Quarterly breakdown grid */}
                  <div className="grid grid-cols-4 gap-3">
                    {analysis.quarterlyTotals.map((q) => (
                      <div
                        key={q.quarter}
                        className="border border-slate-200 rounded-md p-3 bg-slate-50/50"
                      >
                        <p className="text-xs font-medium text-slate-500">{q.quarter}</p>
                        <p className="mt-1 text-lg font-bold text-slate-900 font-mono tabular-nums">
                          {q.activityCount}
                        </p>
                        {analysis.expenseOverview.hasExpenseData && (
                          <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 truncate">
                            {formatMoney(
                              q.expenseTotal,
                              analysis.expenseOverview.currencySymbol
                            )}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Most/Least active & Trend table */}
                  <dl className="divide-y divide-slate-100 text-xs">
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-slate-500">Most active month(s)</dt>
                      <dd className="font-medium text-slate-900 font-mono tabular-nums text-right">
                        {analysis.mostActiveMonths.length > 0
                          ? analysis.mostActiveMonths
                              .map((m) => `${m.monthName} (${m.activityCount})`)
                              .join(', ')
                          : 'Insufficient data'}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-slate-500">Least active month(s)</dt>
                      <dd className="font-medium text-slate-900 font-mono tabular-nums text-right">
                        {analysis.leastActiveMonths.length > 0
                          ? analysis.leastActiveMonths
                              .map((m) => `${m.monthName} (${m.activityCount})`)
                              .join(', ')
                          : 'Insufficient data'}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-slate-500">H1 vs. H2 trend</dt>
                      <dd className="font-medium text-slate-900 font-mono tabular-nums text-right">
                        {analysis.trendDirection === 'insufficient'
                          ? 'Insufficient data'
                          : `${analysis.trendDirection} (${analysis.h1Total} → ${analysis.h2Total}${
                              analysis.trendPercentDelta !== null
                                ? `, ${analysis.trendPercentDelta > 0 ? '+' : ''}${
                                    analysis.trendPercentDelta
                                  }%`
                                : ''
                            })`}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-slate-500">Monthly expense average</dt>
                      <dd className="font-medium text-slate-900 font-mono tabular-nums text-right">
                        {analysis.expenseOverview.hasExpenseData
                          ? formatMoney(
                              analysis.expenseOverview.monthlyAverageExpense,
                              analysis.expenseOverview.currencySymbol
                            )
                          : 'Insufficient data'}
                      </dd>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <dt className="text-slate-500">Peak spending month</dt>
                      <dd className="font-medium text-slate-900 font-mono tabular-nums text-right">
                        {analysis.expenseOverview.highestExpenseMonth
                          ? `${analysis.expenseOverview.highestExpenseMonth.monthName} (${formatMoney(
                              analysis.expenseOverview.highestExpenseMonth.amount,
                              analysis.expenseOverview.currencySymbol
                            )})`
                          : 'Insufficient data'}
                      </dd>
                    </div>
                  </dl>
                </>
              )}
            </div>

            {/* Right: Recurring Keywords & Topics */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
              <div className="pb-4 border-b border-slate-100">
                <h2 className="text-lg font-semibold text-slate-900">
                  Recurring Keywords &amp; Topics
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Terms and two-word topics appearing multiple times across extracted entries
                </p>
              </div>

              {!hasData ||
              !analysis ||
              (analysis.recurringKeywords.length === 0 &&
                analysis.recurringTopics.length === 0) ? (
                <div className="py-8 text-center">
                  <p className="text-sm font-medium text-slate-700">Insufficient data</p>
                  <p className="text-xs text-slate-500 mt-1">
                    No non-stopword terms or multi-word topics repeated at least twice in the uploaded records.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500 mb-3">
                      Top Keywords
                    </h3>
                    {analysis.recurringKeywords.length === 0 ? (
                      <p className="text-xs text-slate-500">Insufficient data</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {analysis.recurringKeywords.slice(0, 8).map((kw) => {
                          const widthPct = Math.max(
                            8,
                            Math.round((kw.count / maxKeywordCount) * 100)
                          );
                          return (
                            <li key={kw.term} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-800 truncate pr-2">
                                  {kw.term}
                                </span>
                                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                                  {kw.count}
                                </span>
                              </div>
                              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-blue-700 rounded-full"
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-slate-500 mb-3">
                      Recurring Topics
                    </h3>
                    {analysis.recurringTopics.length === 0 ? (
                      <p className="text-xs text-slate-500">Insufficient data</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {analysis.recurringTopics.slice(0, 8).map((topic) => {
                          const widthPct = Math.max(
                            8,
                            Math.round((topic.count / maxTopicCount) * 100)
                          );
                          return (
                            <li key={topic.term} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-800 truncate pr-2">
                                  {topic.term}
                                </span>
                                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                                  {topic.count}
                                </span>
                              </div>
                              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-slate-700 rounded-full"
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Extracted Highlights */}
        <HighlightsSection
          achievements={analysis?.achievements ?? []}
          milestones={analysis?.milestones ?? []}
          challenges={analysis?.challenges ?? []}
          largestExpenses={analysis?.expenseOverview.largestExpenses ?? []}
          currencySymbol={analysis?.expenseOverview.currencySymbol ?? '$'}
          hasData={hasData}
        />

        {/* Structured Yearly Summary Report */}
        <SummaryReportSection
          report={
            analysis?.report ?? {
              generatedAt: new Date().toISOString(),
              methodologyNote:
                'Deterministic rule-based reporting over uploaded files. No GenAI or mock data.',
              yearlyOverview: 'Insufficient data — upload documents to generate summary.',
              achievementsSummary: 'Insufficient data.',
              monthlyActivityAnalysis: 'Insufficient data.',
              productivityTrends: 'Insufficient data.',
              expenseOverview: 'Insufficient data.',
              challengesIdentified: 'Insufficient data.',
              areasForImprovement: ['Insufficient data.'],
            }
          }
          hasData={hasData}
          isDownloadingPdf={isDownloadingPdf}
          pdfError={pdfError}
          onDownloadPdf={handleDownloadPdf}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Year-in-Review Analyst – Standard Edition</span>
          <span>Deterministic document processing · PDF, TXT, CSV, XLSX, DOCX</span>
        </div>
      </footer>
    </div>
  );
}
