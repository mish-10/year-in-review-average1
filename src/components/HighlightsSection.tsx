import { useState } from 'react';
import { Search } from 'lucide-react';
import type { HighlightItem } from '../../shared/types.ts';

type HighlightTab = 'achievements' | 'milestones' | 'challenges' | 'expenses';

interface HighlightsSectionProps {
  achievements: HighlightItem[];
  milestones: HighlightItem[];
  challenges: HighlightItem[];
  largestExpenses: HighlightItem[];
  currencySymbol: string;
  hasData: boolean;
}

function formatMoney(amount: number, symbol: string): string {
  return `${symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function HighlightsSection({
  achievements,
  milestones,
  challenges,
  largestExpenses,
  currencySymbol,
  hasData,
}: HighlightsSectionProps) {
  const [activeTab, setActiveTab] = useState<HighlightTab>('achievements');
  const [query, setQuery] = useState('');

  const itemsMap: Record<HighlightTab, HighlightItem[]> = {
    achievements,
    milestones,
    challenges,
    expenses: largestExpenses,
  };

  const currentItems = itemsMap[activeTab];
  const normalizedQuery = query.trim().toLowerCase();
  const filteredItems = normalizedQuery
    ? currentItems.filter(
        (item) =>
          item.text.toLowerCase().includes(normalizedQuery) ||
          item.documentName.toLowerCase().includes(normalizedQuery) ||
          (item.monthName && item.monthName.toLowerCase().includes(normalizedQuery))
      )
    : currentItems;

  return (
    <section id="records" className="bg-white border border-slate-200 rounded-lg p-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Extracted Records &amp; Signals
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Verbatim entries matched by deterministic rules from uploaded files
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="tablist"
            aria-label="Extracted signal categories"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'achievements'}
              onClick={() => setActiveTab('achievements')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'achievements'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Achievements ({achievements.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'milestones'}
              onClick={() => setActiveTab('milestones')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'milestones'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Events &amp; Milestones ({milestones.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'challenges'}
              onClick={() => setActiveTab('challenges')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'challenges'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Challenges ({challenges.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'expenses'}
              onClick={() => setActiveTab('expenses')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'expenses'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Top Expenses ({largestExpenses.length})
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter entries..."
              aria-label="Filter extracted entries"
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 w-full sm:w-48"
            />
          </div>
        </div>
      </div>

      {!hasData ? (
        <div className="py-12 text-center">
          <p className="text-sm font-medium text-slate-700">Insufficient data</p>
          <p className="text-xs text-slate-500 mt-1">
            Upload documents to extract achievements, events, milestones, challenges, and expenses.
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            {normalizedQuery
              ? 'No matching entries for current filter'
              : 'Insufficient data in this category'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {normalizedQuery
              ? 'Try clearing or broadening your search term.'
              : 'No uploaded records matched the deterministic rules for this signal category.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 mt-2">
          {filteredItems.slice(0, 25).map((item) => (
            <div
              key={item.id}
              className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm text-slate-900 leading-relaxed break-words">
                  {item.text}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{item.documentName}</span>
                  {(item.dateLabel || item.monthName) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{item.dateLabel ?? item.monthName}</span>
                    </>
                  )}
                </div>
              </div>
              {item.amount !== null && (
                <div className="font-mono tabular-nums text-sm font-medium text-slate-900 shrink-0">
                  {formatMoney(item.amount, item.currencySymbol ?? currencySymbol)}
                </div>
              )}
            </div>
          ))}
          {filteredItems.length > 25 && (
            <p className="pt-3 text-xs text-slate-500">
              Showing 25 of {filteredItems.length} matching records.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
