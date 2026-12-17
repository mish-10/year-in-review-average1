import type {
  ExpenseOverview,
  HighlightItem,
  KeywordCount,
  MonthlyBucket,
  ParsedEntry,
  StructuredSummaryReport,
  UploadedDocumentRecord,
  YearAnalysisResult,
} from '../shared/types.ts';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'onto', 'upon', 'your', 'our',
  'their', 'his', 'her', 'its', 'was', 'were', 'are', 'been', 'being', 'have', 'has', 'had',
  'will', 'would', 'could', 'should', 'can', 'may', 'might', 'must', 'shall', 'did', 'does',
  'done', 'not', 'but', 'yet', 'nor', 'than', 'then', 'when', 'where', 'while', 'which',
  'who', 'whom', 'what', 'whose', 'how', 'why', 'all', 'any', 'both', 'each', 'few', 'more',
  'most', 'other', 'some', 'such', 'only', 'own', 'same', 'too', 'very', 'just', 'also',
  'about', 'above', 'across', 'after', 'again', 'against', 'almost', 'alone', 'along',
  'already', 'among', 'around', 'away', 'back', 'because', 'before', 'behind', 'below',
  'between', 'beyond', 'during', 'even', 'ever', 'every', 'first', 'found', 'getting',
  'given', 'going', 'good', 'great', 'here', 'high', 'however', 'including', 'inside',
  'keep', 'last', 'later', 'less', 'like', 'likely', 'made', 'make', 'making', 'many',
  'much', 'near', 'need', 'needed', 'never', 'new', 'next', 'none', 'nothing', 'now',
  'often', 'once', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'over', 'part', 'per', 'put', 'quite', 'rather', 'really', 'right', 'said', 'say',
  'see', 'seen', 'several', 'she', 'since', 'still', 'take', 'taken', 'taking', 'tell',
  'there', 'these', 'they', 'thing', 'things', 'think', 'those', 'though', 'through',
  'thus', 'time', 'today', 'together', 'toward', 'towards', 'under', 'until', 'used',
  'using', 'various', 'want', 'way', 'well', 'went', 'within', 'without', 'work', 'worked',
  'working', 'year', 'years', 'month', 'months', 'week', 'weeks', 'day', 'days', 'date',
  'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october',
  'november', 'december', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept',
  'oct', 'nov', 'dec', 'usd', 'eur', 'gbp', 'inr', 'total', 'item', 'items', 'note', 'notes',
  'status', 'completed', 'pending', 'category', 'amount', 'expense', 'activity',
]);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatMoney(amount: number, symbol: string): string {
  return `${symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function extractKeywordsAndTopics(entries: ParsedEntry[]): {
  keywords: KeywordCount[];
  topics: KeywordCount[];
} {
  const tokenFreq = new Map<string, { count: number; docs: Set<string> }>();
  const bigramFreq = new Map<string, { count: number; docs: Set<string> }>();

  for (const entry of entries) {
    const clean = entry.text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .replace(/\b\d+\b/g, ' ');

    const tokens = clean
      .split(/\s+/)
      .map((t) => t.replace(/^-+|-+$/g, ''))
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

    const seenInEntry = new Set<string>();
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (!seenInEntry.has(token)) {
        seenInEntry.add(token);
        const existing = tokenFreq.get(token) ?? { count: 0, docs: new Set<string>() };
        existing.count += 1;
        existing.docs.add(entry.documentId);
        tokenFreq.set(token, existing);
      }

      if (i < tokens.length - 1) {
        const next = tokens[i + 1];
        if (token !== next) {
          const phrase = `${token} ${next}`;
          const existingBg = bigramFreq.get(phrase) ?? { count: 0, docs: new Set<string>() };
          existingBg.count += 1;
          existingBg.docs.add(entry.documentId);
          bigramFreq.set(phrase, existingBg);
        }
      }
    }
  }

  const keywords: KeywordCount[] = Array.from(tokenFreq.entries())
    .filter(([, meta]) => meta.count >= 2)
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, 14)
    .map(([term, meta]) => ({
      term,
      count: meta.count,
      documentCount: meta.docs.size,
      kind: 'keyword',
    }));

  const topics: KeywordCount[] = Array.from(bigramFreq.entries())
    .filter(([, meta]) => meta.count >= 2)
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([term, meta]) => ({
      term,
      count: meta.count,
      documentCount: meta.docs.size,
      kind: 'topic',
    }));

  return { keywords, topics };
}

function toHighlightItem(entry: ParsedEntry): HighlightItem {
  return {
    id: entry.id,
    text: entry.text,
    monthName: entry.monthIndex !== null ? MONTH_NAMES[entry.monthIndex] : null,
    dateLabel: entry.dateLabel,
    documentName: entry.documentName,
    amount: entry.expenseAmount,
    currencySymbol: entry.currencySymbol,
  };
}

function buildExpenseOverview(
  entries: ParsedEntry[],
  monthlyBreakdown: MonthlyBucket[]
): ExpenseOverview {
  const expenseEntries = entries.filter(
    (e): e is ParsedEntry & { expenseAmount: number } =>
      e.expenseAmount !== null && Number.isFinite(e.expenseAmount) && e.expenseAmount > 0
  );

  if (expenseEntries.length === 0) {
    return {
      hasExpenseData: false,
      currencySymbol: '$',
      totalExpense: 0,
      transactionCount: 0,
      averagePerTransaction: 0,
      monthlyAverageExpense: 0,
      activeExpenseMonths: 0,
      highestExpenseMonth: null,
      lowestExpenseMonth: null,
      largestExpenses: [],
    };
  }

  // Pick most frequent currency symbol
  const symbolCounts = new Map<string, number>();
  for (const e of expenseEntries) {
    const sym = e.currencySymbol ?? '$';
    symbolCounts.set(sym, (symbolCounts.get(sym) ?? 0) + 1);
  }
  const currencySymbol =
    Array.from(symbolCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '$';

  const totalExpense = round2(
    expenseEntries.reduce((sum, e) => sum + e.expenseAmount, 0)
  );
  const transactionCount = expenseEntries.length;
  const averagePerTransaction = round2(totalExpense / transactionCount);

  const monthsWithExpenses = monthlyBreakdown.filter((m) => m.expenseTotal > 0);
  const activeExpenseMonths = monthsWithExpenses.length;
  const monthlyAverageExpense =
    activeExpenseMonths > 0
      ? round2(
          monthsWithExpenses.reduce((sum, m) => sum + m.expenseTotal, 0) / activeExpenseMonths
        )
      : 0;

  let highestExpenseMonth: { monthName: string; amount: number } | null = null;
  let lowestExpenseMonth: { monthName: string; amount: number } | null = null;
  if (monthsWithExpenses.length > 0) {
    const sorted = [...monthsWithExpenses].sort((a, b) => b.expenseTotal - a.expenseTotal);
    highestExpenseMonth = {
      monthName: sorted[0].monthName,
      amount: round2(sorted[0].expenseTotal),
    };
    lowestExpenseMonth = {
      monthName: sorted[sorted.length - 1].monthName,
      amount: round2(sorted[sorted.length - 1].expenseTotal),
    };
  }

  const largestExpenses = [...expenseEntries]
    .sort((a, b) => b.expenseAmount - a.expenseAmount)
    .slice(0, 6)
    .map(toHighlightItem);

  return {
    hasExpenseData: true,
    currencySymbol,
    totalExpense,
    transactionCount,
    averagePerTransaction,
    monthlyAverageExpense,
    activeExpenseMonths,
    highestExpenseMonth,
    lowestExpenseMonth,
    largestExpenses,
  };
}

function generateRuleBasedReport(params: {
  documents: UploadedDocumentRecord[];
  totalActivities: number;
  datedActivities: number;
  undatedActivities: number;
  detectedYears: number[];
  monthlyBreakdown: MonthlyBucket[];
  mostActiveMonths: Array<{ monthName: string; activityCount: number }>;
  leastActiveMonths: Array<{ monthName: string; activityCount: number }>;
  inactiveMonths: string[];
  quarterlyTotals: Array<{ quarter: string; activityCount: number; expenseTotal: number }>;
  h1Total: number;
  h2Total: number;
  trendDirection: 'upward' | 'downward' | 'steady' | 'insufficient';
  trendPercentDelta: number | null;
  consistencyLabel: 'high' | 'moderate' | 'variable' | 'insufficient';
  expenseOverview: ExpenseOverview;
  recurringKeywords: KeywordCount[];
  recurringTopics: KeywordCount[];
  achievements: HighlightItem[];
  milestones: HighlightItem[];
  challenges: HighlightItem[];
}): StructuredSummaryReport {
  const {
    documents,
    totalActivities,
    datedActivities,
    undatedActivities,
    detectedYears,
    mostActiveMonths,
    leastActiveMonths,
    inactiveMonths,
    quarterlyTotals,
    h1Total,
    h2Total,
    trendDirection,
    trendPercentDelta,
    consistencyLabel,
    expenseOverview,
    recurringKeywords,
    recurringTopics,
    achievements,
    milestones,
    challenges,
  } = params;

  const generatedAt = new Date().toISOString();
  const methodologyNote =
    'Generated deterministically using rule-based text extraction, tabular column mapping, keyword pattern matching, and statistical aggregation over uploaded files. No generative AI or synthetic extrapolation was used.';

  if (documents.length === 0 || totalActivities === 0) {
    return {
      generatedAt,
      methodologyNote,
      yearlyOverview: 'Insufficient data — upload at least one PDF, TXT, CSV, XLSX, or DOCX document containing activity records.',
      achievementsSummary: 'Insufficient data — no documents have been processed.',
      monthlyActivityAnalysis: 'Insufficient data — no dated monthly entries are available.',
      productivityTrends: 'Insufficient data — at least two active months of dated records are required to compute trend direction.',
      expenseOverview: 'Insufficient data — no expense or currency records detected.',
      challengesIdentified: 'Insufficient data — no challenge or blocker entries have been analyzed.',
      areasForImprovement: ['Insufficient data — upload annual records to generate rule-based recommendations.'],
    };
  }

  const formatList = Array.from(new Set(documents.map((d) => d.format.toUpperCase()))).join(', ');
  const yearLabel =
    detectedYears.length === 0
      ? 'unspecified year(s)'
      : detectedYears.length === 1
      ? String(detectedYears[0])
      : `${detectedYears[0]}–${detectedYears[detectedYears.length - 1]}`;
  const topTerms = (recurringTopics.length > 0 ? recurringTopics : recurringKeywords)
    .slice(0, 4)
    .map((k) => `"${k.term}" (${k.count})`)
    .join(', ');

  // 1. Yearly Overview
  const yearlyOverview = [
    `Analyzed ${documents.length} uploaded ${documents.length === 1 ? 'document' : 'documents'} (${formatList}) covering ${yearLabel}.`,
    `Extracted ${totalActivities} total recorded ${totalActivities === 1 ? 'activity' : 'activities'} (${datedActivities} attributed to specific months${undatedActivities > 0 ? `, ${undatedActivities} undated` : ''}).`,
    topTerms
      ? `Most recurring themes in the source records: ${topTerms}.`
      : 'No single topic or keyword repeated frequently enough to establish a recurring theme.',
  ].join(' ');

  // 2. Achievements Summary
  const achievementsSummary =
    achievements.length > 0
      ? `Identified ${achievements.length} recorded ${achievements.length === 1 ? 'achievement' : 'achievements'} and ${milestones.length} ${milestones.length === 1 ? 'milestone or key event' : 'milestones and key events'} across the uploaded records. Notable entries include ${achievements
          .slice(0, 3)
          .map((a) => `"${a.text.slice(0, 90)}${a.text.length > 90 ? '...' : ''}"${a.monthName ? ` (${a.monthName})` : ''}`)
          .join('; ')}.`
      : milestones.length > 0
      ? `No explicit achievement verbs were detected, though ${milestones.length} milestone/event ${milestones.length === 1 ? 'entry was' : 'entries were'} recorded.`
      : 'Insufficient data — no explicit achievement or completion indicators were found in the uploaded documents.';

  // 3. Monthly Activity Analysis
  let monthlyActivityAnalysis: string;
  if (datedActivities === 0 || mostActiveMonths.length === 0) {
    monthlyActivityAnalysis =
      'Insufficient data — uploaded entries did not contain recognizable dates or month headers to build a monthly breakdown.';
  } else {
    const peakText = mostActiveMonths
      .map((m) => `${m.monthName} (${m.activityCount} ${m.activityCount === 1 ? 'activity' : 'activities'})`)
      .join(', ');
    const lowText = leastActiveMonths
      .map((m) => `${m.monthName} (${m.activityCount})`)
      .join(', ');
    const topQuarter = [...quarterlyTotals].sort((a, b) => b.activityCount - a.activityCount)[0];
    const inactiveClause =
      inactiveMonths.length > 0
        ? ` No activity was recorded in ${inactiveMonths.length} ${inactiveMonths.length === 1 ? 'month' : 'months'} (${inactiveMonths.join(', ')}).`
        : ' Activity was recorded across all 12 calendar months.';

    monthlyActivityAnalysis = `Peak activity occurred in ${peakText}. Lowest non-zero activity occurred in ${lowText}. Across quarters, ${topQuarter.quarter} recorded the highest volume with ${topQuarter.activityCount} activities.${inactiveClause}`;
  }

  // 4. Productivity Trends
  let productivityTrends: string;
  if (trendDirection === 'insufficient') {
    productivityTrends =
      'Insufficient data — at least two distinct months with dated activity records are needed to evaluate half-year progression and cadence consistency.';
  } else {
    const deltaLabel =
      trendPercentDelta !== null
        ? `${trendPercentDelta > 0 ? '+' : ''}${trendPercentDelta}%`
        : 'N/A';
    const directionPhrase =
      trendDirection === 'upward'
        ? `an upward second-half trajectory (${deltaLabel} from H1's ${h1Total} activities to H2's ${h2Total})`
        : trendDirection === 'downward'
        ? `a downward second-half trajectory (${deltaLabel} from H1's ${h1Total} activities to H2's ${h2Total})`
        : `a steady cadence across halves (H1: ${h1Total} activities vs. H2: ${h2Total}, ${deltaLabel} variance)`;

    const consistencyPhrase =
      consistencyLabel === 'high'
        ? 'Monthly output showed high consistency with low month-to-month variance.'
        : consistencyLabel === 'moderate'
        ? 'Monthly output showed moderate month-to-month variation.'
        : 'Monthly output showed high variability with pronounced peaks and quiet intervals.';

    const ratioPhrase =
      achievements.length + challenges.length > 0
        ? ` Outcome-tagged records reflect ${achievements.length} positive completion/achievement signals against ${challenges.length} challenge/blocker signals.`
        : '';

    productivityTrends = `Recorded data shows ${directionPhrase}. ${consistencyPhrase}${ratioPhrase}`;
  }

  // 5. Expense Overview
  let expenseOverviewText: string;
  if (!expenseOverview.hasExpenseData) {
    expenseOverviewText =
      'Insufficient data — no currency amounts or expense columns were detected in the uploaded files.';
  } else {
    const sym = expenseOverview.currencySymbol;
    const peakExp = expenseOverview.highestExpenseMonth
      ? ` Highest spending occurred in ${expenseOverview.highestExpenseMonth.monthName} (${formatMoney(expenseOverview.highestExpenseMonth.amount, sym)}).`
      : '';
    const lowExp =
      expenseOverview.lowestExpenseMonth && expenseOverview.activeExpenseMonths > 1
        ? ` Lowest active spending month was ${expenseOverview.lowestExpenseMonth.monthName} (${formatMoney(expenseOverview.lowestExpenseMonth.amount, sym)}).`
        : '';

    expenseOverviewText = `Detected ${expenseOverview.transactionCount} expense ${expenseOverview.transactionCount === 1 ? 'record' : 'records'} totaling ${formatMoney(expenseOverview.totalExpense, sym)}, averaging ${formatMoney(expenseOverview.averagePerTransaction, sym)} per entry${expenseOverview.activeExpenseMonths > 0 ? ` and ${formatMoney(expenseOverview.monthlyAverageExpense, sym)} per active spending month` : ''}.${peakExp}${lowExp}`;
  }

  // 6. Challenges Identified
  const challengesIdentified =
    challenges.length > 0
      ? `Detected ${challenges.length} recorded ${challenges.length === 1 ? 'entry' : 'entries'} referencing delays, blockers, issues, or budget pressures. Key items include ${challenges
          .slice(0, 3)
          .map((c) => `"${c.text.slice(0, 90)}${c.text.length > 90 ? '...' : ''}"${c.monthName ? ` (${c.monthName})` : ''}`)
          .join('; ')}.`
      : 'Insufficient data — no explicit delays, blockers, failures, or operational challenges were detected in the uploaded records.';

  // 7. Areas for Improvement (strictly rule-triggered)
  const areasForImprovement: string[] = [];

  if (datedActivities > 0 && inactiveMonths.length >= 3) {
    areasForImprovement.push(
      `Logging continuity: ${inactiveMonths.length} months (${inactiveMonths.slice(0, 6).join(', ')}${inactiveMonths.length > 6 ? ', ...' : ''}) had zero recorded entries. Standardizing monthly record-keeping will eliminate blind spots.`
    );
  }

  if (undatedActivities > datedActivities && totalActivities >= 3) {
    areasForImprovement.push(
      `Date attribution: ${undatedActivities} of ${totalActivities} entries (${Math.round((undatedActivities / totalActivities) * 100)}%) lacked recognizable dates or month headers, limiting time-series trend precision.`
    );
  }

  if (trendDirection === 'downward' && trendPercentDelta !== null) {
    areasForImprovement.push(
      `Second-half pacing: Activity volume declined by ${Math.abs(trendPercentDelta)}% between H1 (${h1Total}) and H2 (${h2Total}). Reviewing Q3–Q4 workload capacity or reporting cadence is advised.`
    );
  }

  if (consistencyLabel === 'variable' && datedActivities >= 4) {
    areasForImprovement.push(
      `Workload smoothing: Activity volume fluctuated sharply across active months. Distributing deliverables more evenly can reduce peak-month congestion.`
    );
  }

  if (challenges.length >= 2) {
    const challengeMonths = Array.from(
      new Set(challenges.map((c) => c.monthName).filter((m): m is string => Boolean(m)))
    );
    areasForImprovement.push(
      `Blocker resolution: ${challenges.length} challenge/delay entries were logged${challengeMonths.length > 0 ? ` (notably in ${challengeMonths.slice(0, 4).join(', ')})` : ''}. Conducting root-cause reviews on recurring issues can reduce repeat disruptions.`
    );
  }

  if (
    expenseOverview.hasExpenseData &&
    expenseOverview.highestExpenseMonth &&
    expenseOverview.monthlyAverageExpense > 0 &&
    expenseOverview.highestExpenseMonth.amount > expenseOverview.monthlyAverageExpense * 1.45
  ) {
    const sym = expenseOverview.currencySymbol;
    areasForImprovement.push(
      `Spend concentration: ${expenseOverview.highestExpenseMonth.monthName} expenditures (${formatMoney(expenseOverview.highestExpenseMonth.amount, sym)}) exceeded the active monthly average (${formatMoney(expenseOverview.monthlyAverageExpense, sym)}) by more than 45%. Forecasting seasonal costs earlier may improve budget stability.`
    );
  }

  if (areasForImprovement.length === 0) {
    areasForImprovement.push(
      totalActivities < 4
        ? 'Insufficient data — too few records are present to trigger specific operational improvement rules.'
        : 'No negative variance rules were triggered across the uploaded records (activity cadence and recorded outcomes remained within steady thresholds).'
    );
  }

  return {
    generatedAt,
    methodologyNote,
    yearlyOverview,
    achievementsSummary,
    monthlyActivityAnalysis,
    productivityTrends,
    expenseOverview: expenseOverviewText,
    challengesIdentified,
    areasForImprovement,
  };
}

export function analyzeDocuments(documents: UploadedDocumentRecord[]): YearAnalysisResult {
  const allEntries: ParsedEntry[] = documents.flatMap((d) => d.entries);
  const totalActivities = allEntries.length;
  const totalWords = documents.reduce((sum, d) => sum + d.wordCount, 0);

  const yearsSet = new Set<number>();
  for (const doc of documents) {
    doc.detectedYears.forEach((y) => yearsSet.add(y));
  }
  for (const entry of allEntries) {
    if (entry.year) yearsSet.add(entry.year);
  }
  const detectedYears = Array.from(yearsSet).sort((a, b) => a - b);

  const monthlyBreakdown: MonthlyBucket[] = MONTH_NAMES.map((monthName, idx) => ({
    monthIndex: idx,
    monthName,
    shortName: SHORT_MONTHS[idx],
    activityCount: 0,
    expenseTotal: 0,
    expenseCount: 0,
    achievementCount: 0,
    milestoneCount: 0,
    challengeCount: 0,
  }));

  let datedActivities = 0;
  let undatedActivities = 0;

  for (const entry of allEntries) {
    if (entry.monthIndex !== null && entry.monthIndex >= 0 && entry.monthIndex <= 11) {
      datedActivities += 1;
      const bucket = monthlyBreakdown[entry.monthIndex];
      bucket.activityCount += 1;
      if (entry.expenseAmount !== null && entry.expenseAmount > 0) {
        bucket.expenseTotal = round2(bucket.expenseTotal + entry.expenseAmount);
        bucket.expenseCount += 1;
      }
      if (entry.isAchievement) bucket.achievementCount += 1;
      if (entry.isMilestone) bucket.milestoneCount += 1;
      if (entry.isChallenge) bucket.challengeCount += 1;
    } else {
      undatedActivities += 1;
    }
  }

  const activeBuckets = monthlyBreakdown.filter((m) => m.activityCount > 0);
  const activeMonthCount = activeBuckets.length;
  const inactiveMonths = monthlyBreakdown
    .filter((m) => m.activityCount === 0)
    .map((m) => m.monthName);

  let mostActiveMonths: Array<{ monthName: string; activityCount: number }> = [];
  let leastActiveMonths: Array<{ monthName: string; activityCount: number }> = [];

  if (activeBuckets.length > 0) {
    const maxCount = Math.max(...activeBuckets.map((m) => m.activityCount));
    const minCount = Math.min(...activeBuckets.map((m) => m.activityCount));
    mostActiveMonths = activeBuckets
      .filter((m) => m.activityCount === maxCount)
      .map((m) => ({ monthName: m.monthName, activityCount: m.activityCount }));
    leastActiveMonths = activeBuckets
      .filter((m) => m.activityCount === minCount)
      .map((m) => ({ monthName: m.monthName, activityCount: m.activityCount }));
  }

  const quarterlyTotals = [0, 1, 2, 3].map((q) => {
    const slice = monthlyBreakdown.slice(q * 3, q * 3 + 3);
    return {
      quarter: `Q${q + 1}`,
      activityCount: slice.reduce((sum, m) => sum + m.activityCount, 0),
      expenseTotal: round2(slice.reduce((sum, m) => sum + m.expenseTotal, 0)),
    };
  });

  const h1Total = monthlyBreakdown.slice(0, 6).reduce((s, m) => s + m.activityCount, 0);
  const h2Total = monthlyBreakdown.slice(6, 12).reduce((s, m) => s + m.activityCount, 0);

  let trendDirection: 'upward' | 'downward' | 'steady' | 'insufficient' = 'insufficient';
  let trendPercentDelta: number | null = null;
  let consistencyLabel: 'high' | 'moderate' | 'variable' | 'insufficient' = 'insufficient';

  if (activeMonthCount >= 2) {
    if (h1Total > 0 && h2Total > 0) {
      trendPercentDelta = Math.round(((h2Total - h1Total) / h1Total) * 100);
      if (trendPercentDelta >= 15) trendDirection = 'upward';
      else if (trendPercentDelta <= -15) trendDirection = 'downward';
      else trendDirection = 'steady';
    } else if (h1Total === 0 && h2Total > 0) {
      trendDirection = 'upward';
      trendPercentDelta = 100;
    } else if (h2Total === 0 && h1Total > 0) {
      trendDirection = 'downward';
      trendPercentDelta = -100;
    }

    const counts = activeBuckets.map((m) => m.activityCount);
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    const variance =
      counts.reduce((sum, c) => sum + Math.pow(c - mean, 2), 0) / counts.length;
    const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;
    if (cv <= 0.25) consistencyLabel = 'high';
    else if (cv <= 0.55) consistencyLabel = 'moderate';
    else consistencyLabel = 'variable';
  }

  const expenseOverview = buildExpenseOverview(allEntries, monthlyBreakdown);
  const { keywords: recurringKeywords, topics: recurringTopics } =
    extractKeywordsAndTopics(allEntries);

  const achievements = allEntries.filter((e) => e.isAchievement).map(toHighlightItem);
  const milestones = allEntries.filter((e) => e.isMilestone).map(toHighlightItem);
  const challenges = allEntries.filter((e) => e.isChallenge).map(toHighlightItem);

  const report = generateRuleBasedReport({
    documents,
    totalActivities,
    datedActivities,
    undatedActivities,
    detectedYears,
    monthlyBreakdown,
    mostActiveMonths,
    leastActiveMonths,
    inactiveMonths,
    quarterlyTotals,
    h1Total,
    h2Total,
    trendDirection,
    trendPercentDelta,
    consistencyLabel,
    expenseOverview,
    recurringKeywords,
    recurringTopics,
    achievements,
    milestones,
    challenges,
  });

  return {
    hasData: documents.length > 0,
    documentCount: documents.length,
    totalActivities,
    datedActivities,
    undatedActivities,
    totalWords,
    detectedYears,
    activeMonthCount,
    monthlyBreakdown,
    mostActiveMonths,
    leastActiveMonths,
    inactiveMonths,
    quarterlyTotals,
    h1Total,
    h2Total,
    trendDirection,
    trendPercentDelta,
    consistencyLabel,
    expenseOverview,
    recurringKeywords,
    recurringTopics,
    achievements,
    milestones,
    challenges,
    report,
  };
}
