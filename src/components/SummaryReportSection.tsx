import { Download } from 'lucide-react';
import type { StructuredSummaryReport } from '../../shared/types.ts';

interface SummaryReportSectionProps {
  report: StructuredSummaryReport;
  hasData: boolean;
  isDownloadingPdf: boolean;
  pdfError: string | null;
  onDownloadPdf: () => void;
}

export function SummaryReportSection({
  report,
  hasData,
  isDownloadingPdf,
  pdfError,
  onDownloadPdf,
}: SummaryReportSectionProps) {
  const sections = [
    { index: '01', title: 'Yearly Overview', body: report.yearlyOverview },
    { index: '02', title: 'Achievements', body: report.achievementsSummary },
    { index: '03', title: 'Monthly Activity Analysis', body: report.monthlyActivityAnalysis },
    { index: '04', title: 'Productivity Trends', body: report.productivityTrends },
    { index: '05', title: 'Expense Overview', body: report.expenseOverview },
    { index: '06', title: 'Challenges Identified', body: report.challengesIdentified },
  ];

  return (
    <section id="report" className="bg-white border border-slate-200 rounded-lg p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Structured Yearly Summary Report
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {report.methodologyNote}
          </p>
        </div>

        <button
          type="button"
          disabled={!hasData || isDownloadingPdf}
          onClick={onDownloadPdf}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          {isDownloadingPdf ? 'Generating PDF...' : 'Download PDF Report'}
        </button>
      </div>

      {pdfError && (
        <div
          role="alert"
          className="mt-4 p-3.5 rounded-md border border-rose-200 bg-rose-50 text-xs text-rose-800"
        >
          {pdfError}
        </div>
      )}

      <div className="divide-y divide-slate-100 mt-2">
        {sections.map((section) => {
          const isInsufficient = section.body.startsWith('Insufficient data');
          return (
            <div
              key={section.index}
              className="py-5 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6"
            >
              <div className="md:col-span-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  {section.index}. {section.title}
                </h3>
              </div>
              <div className="md:col-span-8">
                <p
                  className={`text-sm leading-relaxed ${
                    isInsufficient ? 'text-amber-800 font-medium' : 'text-slate-700'
                  }`}
                >
                  {section.body}
                </p>
              </div>
            </div>
          );
        })}

        <div className="py-5 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6">
          <div className="md:col-span-4">
            <h3 className="text-sm font-semibold text-slate-900">
              07. Areas for Improvement
            </h3>
          </div>
          <div className="md:col-span-8">
            <ul className="space-y-2.5 text-sm text-slate-700">
              {report.areasForImprovement.map((item, idx) => {
                const isInsufficient = item.startsWith('Insufficient data');
                return (
                  <li
                    key={idx}
                    className={`leading-relaxed ${
                      isInsufficient ? 'text-amber-800 font-medium' : ''
                    }`}
                  >
                    {item}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
