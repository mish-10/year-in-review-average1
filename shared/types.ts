export type SupportedFormat = 'pdf' | 'txt' | 'csv' | 'xlsx' | 'docx';

export interface ParsedEntry {
  id: string;
  documentId: string;
  documentName: string;
  text: string;
  monthIndex: number | null; // 0 = Jan, 11 = Dec, null = undated
  year: number | null;
  dateLabel: string | null;
  category: string | null;
  expenseAmount: number | null;
  currencySymbol: string | null;
  isAchievement: boolean;
  isMilestone: boolean;
  isChallenge: boolean;
  lineOrRow: number;
}

export interface UploadedDocumentRecord {
  id: string;
  fileName: string;
  format: SupportedFormat;
  sizeBytes: number;
  uploadedAt: string;
  entryCount: number;
  datedEntryCount: number;
  expenseEntryCount: number;
  wordCount: number;
  detectedYears: number[];
  previewExcerpt: string;
  entries: ParsedEntry[];
}

export interface UploadedDocumentSummary {
  id: string;
  fileName: string;
  format: SupportedFormat;
  sizeBytes: number;
  uploadedAt: string;
  entryCount: number;
  datedEntryCount: number;
  expenseEntryCount: number;
  wordCount: number;
  detectedYears: number[];
  previewExcerpt: string;
}

export interface MonthlyBucket {
  monthIndex: number;
  monthName: string;
  shortName: string;
  activityCount: number;
  expenseTotal: number;
  expenseCount: number;
  achievementCount: number;
  milestoneCount: number;
  challengeCount: number;
}

export interface KeywordCount {
  term: string;
  count: number;
  documentCount: number;
  kind: 'keyword' | 'topic';
}

export interface HighlightItem {
  id: string;
  text: string;
  monthName: string | null;
  dateLabel: string | null;
  documentName: string;
  amount: number | null;
  currencySymbol: string | null;
}

export interface ExpenseOverview {
  hasExpenseData: boolean;
  currencySymbol: string;
  totalExpense: number;
  transactionCount: number;
  averagePerTransaction: number;
  monthlyAverageExpense: number;
  activeExpenseMonths: number;
  highestExpenseMonth: { monthName: string; amount: number } | null;
  lowestExpenseMonth: { monthName: string; amount: number } | null;
  largestExpenses: HighlightItem[];
}

export interface StructuredSummaryReport {
  generatedAt: string;
  methodologyNote: string;
  yearlyOverview: string;
  achievementsSummary: string;
  monthlyActivityAnalysis: string;
  productivityTrends: string;
  expenseOverview: string;
  challengesIdentified: string;
  areasForImprovement: string[];
}

export interface YearAnalysisResult {
  hasData: boolean;
  documentCount: number;
  totalActivities: number;
  datedActivities: number;
  undatedActivities: number;
  totalWords: number;
  detectedYears: number[];
  activeMonthCount: number;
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
  report: StructuredSummaryReport;
}

export interface WorkspaceSnapshot {
  documents: UploadedDocumentSummary[];
  analysis: YearAnalysisResult;
}

export interface UploadFileOutcome {
  fileName: string;
  status: 'processed' | 'rejected';
  reason?: string;
  document?: UploadedDocumentSummary;
}

export interface UploadResponsePayload {
  outcomes: UploadFileOutcome[];
  snapshot: WorkspaceSnapshot;
}
