import { useState } from 'react';
import type { MonthlyBucket } from '../../shared/types.ts';

type ChartMode = 'activities' | 'expenses' | 'outcomes';

interface MonthlyChartProps {
  buckets: MonthlyBucket[];
  hasDatedActivities: boolean;
  hasExpenseData: boolean;
  currencySymbol: string;
}

function formatCurrency(val: number, symbol: string): string {
  return `${symbol}${val.toLocaleString('en-US', {
    minimumFractionDigits: val % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function MonthlyChart({
  buckets,
  hasDatedActivities,
  hasExpenseData,
  currencySymbol,
}: MonthlyChartProps) {
  const [mode, setMode] = useState<ChartMode>('activities');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeMode: ChartMode =
    mode === 'expenses' && !hasExpenseData ? 'activities' : mode;

  const maxActivity = Math.max(1, ...buckets.map((b) => b.activityCount));
  const maxExpense = Math.max(1, ...buckets.map((b) => b.expenseTotal));
  const maxOutcome = Math.max(
    1,
    ...buckets.map((b) => b.achievementCount + b.challengeCount)
  );

  const hoveredBucket = hoveredIdx !== null ? buckets[hoveredIdx] : null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Monthly Breakdown
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {activeMode === 'activities'
              ? 'Recorded activity entries distributed by calendar month'
              : activeMode === 'expenses'
              ? 'Extracted monthly expense totals'
              : 'Achievements vs. challenges logged per month'}
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto"
          role="tablist"
          aria-label="Chart metric view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'activities'}
            onClick={() => setMode('activities')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeMode === 'activities'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Activity Volume
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'expenses'}
            disabled={!hasExpenseData}
            onClick={() => setMode('expenses')}
            title={hasExpenseData ? 'View monthly expenses' : 'No expense data detected'}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              !hasExpenseData
                ? 'text-slate-400 cursor-not-allowed'
                : activeMode === 'expenses'
                ? 'bg-white text-slate-900 shadow-xs cursor-pointer'
                : 'text-slate-600 hover:text-slate-900 cursor-pointer'
            }`}
          >
            Expenses
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'outcomes'}
            onClick={() => setMode('outcomes')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeMode === 'outcomes'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Outcomes
          </button>
        </div>
      </div>

      {!hasDatedActivities ? (
        <div className="py-16 text-center">
          <p className="text-sm font-medium text-slate-700">
            Insufficient data for monthly charting
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Uploaded entries did not include recognizable dates or month headers. Add dated rows or monthly headings to visualize monthly distribution.
          </p>
        </div>
      ) : (
        <div className="pt-6">
          {/* Interactive inspect bar */}
          <div className="min-h-7 mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            {hoveredBucket ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
                <span className="font-semibold text-slate-900 font-sans">
                  {hoveredBucket.monthName}
                </span>
                <span>Activities: {hoveredBucket.activityCount}</span>
                {hasExpenseData && (
                  <span>
                    Expenses: {formatCurrency(hoveredBucket.expenseTotal, currencySymbol)}
                  </span>
                )}
                <span className="text-emerald-700">
                  Achievements: {hoveredBucket.achievementCount}
                </span>
                <span className="text-rose-700">
                  Challenges: {hoveredBucket.challengeCount}
                </span>
              </div>
            ) : (
              <span className="text-slate-500">
                Hover or focus any month column to inspect exact figures.
              </span>
            )}

            {activeMode === 'outcomes' && (
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                  Achievements
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 inline-block" />
                  Challenges
                </span>
              </div>
            )}
          </div>

          {/* 12-month vertical bar grid */}
          <div className="relative">
            {/* Horizontal reference lines */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 bottom-8 flex flex-col justify-between"
              aria-hidden="true"
            >
              {[0, 1, 2, 3].map((line) => (
                <div key={line} className="border-b border-dashed border-slate-100 w-full" />
              ))}
            </div>

            <div className="relative grid grid-cols-12 gap-2 sm:gap-3 items-end h-56 pt-4">
              {buckets.map((bucket, idx) => {
                const isHovered = hoveredIdx === idx;
                let primaryPct = 0;
                let displayValue = '';

                if (activeMode === 'activities') {
                  primaryPct =
                    bucket.activityCount > 0
                      ? Math.max(4, Math.round((bucket.activityCount / maxActivity) * 100))
                      : 0;
                  displayValue = bucket.activityCount > 0 ? String(bucket.activityCount) : '';
                } else if (activeMode === 'expenses') {
                  primaryPct =
                    bucket.expenseTotal > 0
                      ? Math.max(4, Math.round((bucket.expenseTotal / maxExpense) * 100))
                      : 0;
                  displayValue =
                    bucket.expenseTotal > 0
                      ? formatCurrency(bucket.expenseTotal, currencySymbol)
                      : '';
                } else {
                  const totalOut = bucket.achievementCount + bucket.challengeCount;
                  primaryPct =
                    totalOut > 0 ? Math.max(4, Math.round((totalOut / maxOutcome) * 100)) : 0;
                  displayValue = totalOut > 0 ? String(totalOut) : '';
                }

                const achShare =
                  bucket.achievementCount + bucket.challengeCount > 0
                    ? Math.round(
                        (bucket.achievementCount /
                          (bucket.achievementCount + bucket.challengeCount)) *
                          100
                      )
                    : 0;

                return (
                  <button
                    key={bucket.monthName}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                    aria-label={`${bucket.monthName}: ${bucket.activityCount} activities, ${bucket.expenseTotal} expenses`}
                    className={`group flex flex-col items-center justify-end h-full focus:outline-none rounded-md px-0.5 transition-colors cursor-pointer ${
                      isHovered ? 'bg-slate-50' : ''
                    }`}
                  >
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 mb-1.5 h-4 truncate max-w-full">
                      {displayValue}
                    </span>

                    <div className="w-full max-w-9 h-36 flex items-end justify-center">
                      {primaryPct > 0 ? (
                        activeMode === 'outcomes' ? (
                          <div
                            className="w-full rounded-t-sm overflow-hidden flex flex-col justify-end transition-all duration-150"
                            style={{ height: `${primaryPct}%` }}
                          >
                            {bucket.challengeCount > 0 && (
                              <div
                                className="w-full bg-rose-600"
                                style={{ height: `${100 - achShare}%` }}
                              />
                            )}
                            {bucket.achievementCount > 0 && (
                              <div
                                className="w-full bg-emerald-600"
                                style={{ height: `${achShare}%` }}
                              />
                            )}
                          </div>
                        ) : (
                          <div
                            className={`w-full rounded-t-sm transition-all duration-150 ${
                              activeMode === 'expenses'
                                ? isHovered
                                  ? 'bg-slate-800'
                                  : 'bg-slate-700'
                                : isHovered
                                ? 'bg-blue-800'
                                : 'bg-blue-700'
                            }`}
                            style={{ height: `${primaryPct}%` }}
                          />
                        )
                      ) : (
                        <div className="w-full h-0.5 bg-slate-200 rounded-full" />
                      )}
                    </div>

                    <span
                      className={`mt-2 text-xs font-medium tabular-nums ${
                        isHovered ? 'text-slate-900' : 'text-slate-500'
                      }`}
                    >
                      {bucket.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
