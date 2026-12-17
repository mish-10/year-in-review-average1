import crypto from 'node:crypto';
import path from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { ParsedEntry, SupportedFormat, UploadedDocumentRecord } from '../shared/types.ts';

const ALLOWED_EXTENSIONS = new Set<SupportedFormat>(['pdf', 'txt', 'csv', 'xlsx', 'docx']);

const MONTH_PATTERNS: Array<{ index: number; full: string; regex: RegExp }> = [
  { index: 0, full: 'January', regex: /\b(?:january|jan)\b/i },
  { index: 1, full: 'February', regex: /\b(?:february|feb)\b/i },
  { index: 2, full: 'March', regex: /\b(?:march|mar)\b/i },
  { index: 3, full: 'April', regex: /\b(?:april|apr)\b/i },
  { index: 4, full: 'May', regex: /\bmay\b/i },
  { index: 5, full: 'June', regex: /\b(?:june|jun)\b/i },
  { index: 6, full: 'July', regex: /\b(?:july|jul)\b/i },
  { index: 7, full: 'August', regex: /\b(?:august|aug)\b/i },
  { index: 8, full: 'September', regex: /\b(?:september|sept|sep)\b/i },
  { index: 9, full: 'October', regex: /\b(?:october|oct)\b/i },
  { index: 10, full: 'November', regex: /\b(?:november|nov)\b/i },
  { index: 11, full: 'December', regex: /\b(?:december|dec)\b/i },
];

const ACHIEVEMENT_POSITIVE_RE =
  /\b(achiev(?:ed|ement)|complet(?:ed|ion)|launch(?:ed)?|shipp(?:ed|ing)|won|award(?:ed)?|promot(?:ed|ion)|certifi(?:ed|cation)|finish(?:ed)?|deliver(?:ed|y)|exceed(?:ed)?|graduat(?:ed|ion)|publish(?:ed)?|resolv(?:ed)?|accomplish(?:ed|ment)|succeed(?:ed)?|success(?:ful|fully)?|pass(?:ed)?|approv(?:ed)?|sign(?:ed)?|closed\s+deal|hit\s+target|reached\s+goal|milestone\s+reached|100%|record\s+high)\b/i;

const ACHIEVEMENT_NEGATION_RE =
  /\b(not\s+complet(?:ed)?|never\s+launch(?:ed)?|failed\s+to|unable\s+to|missed\s+target|did\s+not\s+(?:achieve|complete|finish|deliver|pass))\b/i;

const MILESTONE_RE =
  /\b(milestone|launch(?:ed)?|releas(?:ed|e)|conference|summit|anniversary|kickoff|kick-off|onboard(?:ed|ing)|relocat(?:ed|ion)|hired|promot(?:ed|ion)|keynote|audit|migrat(?:ed|ion)|deploy(?:ed|ment)|annual\s+review|hackathon|ceremony|incorporat(?:ed|ion)|contract\s+signed|go-live|phase\s+\d+)\b/i;

const CHALLENGE_RE =
  /\b(challenge|blocker|blocked|delay(?:ed|s)?|overdue|missed|fail(?:ed|ure)|issue|problem|bug|outage|downtime|shortfall|over\s*budget|overspend|deficit|burnout|bottleneck|conflict|cancel(?:led|ed)|postpon(?:ed)?|risk|struggl(?:ed|ing)|difficult(?:y)?|error|reject(?:ed)?|escalation|incident|slippage|late)\b/i;

const EXPENSE_HEADER_RE =
  /^(?:amount|expense|expenses|cost|price|spend|spending|total|value|payment|debit|fee|budget|usd|eur|gbp|inr|charge)$/i;

const DATE_HEADER_RE =
  /^(?:date|month|timestamp|created_at|created|day|period|time|year_month|when|logged_at|entry_date)$/i;

const TEXT_HEADER_RE =
  /^(?:activity|title|event|task|description|summary|note|notes|item|name|milestone|achievement|project|entry|subject|detail|details|merchant|vendor|memo)$/i;

const CATEGORY_HEADER_RE =
  /^(?:category|type|status|outcome|tag|department|area|priority|kind|direction|classification)$/i;

const INCOME_INDICATOR_RE = /\b(?:income|salary|revenue|deposit|credit|refund|reimbursement|inflow|dividend|payout)\b/i;

export function detectFormat(fileName: string): SupportedFormat | null {
  const ext = path.extname(fileName).toLowerCase().replace('.', '');
  if (ALLOWED_EXTENSIONS.has(ext as SupportedFormat)) {
    return ext as SupportedFormat;
  }
  return null;
}

export function validateFileBufferSignature(format: SupportedFormat, buffer: Buffer): string | null {
  if (!buffer || buffer.length === 0) {
    return 'File is empty.';
  }

  if (format === 'pdf') {
    const header = buffer.subarray(0, 16).toString('latin1');
    if (!header.includes('%PDF-')) {
      return 'Invalid PDF file signature.';
    }
  } else if (format === 'xlsx' || format === 'docx') {
    const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
    if (!isZip) {
      return `Invalid ${format.toUpperCase()} archive structure.`;
    }
  } else if (format === 'txt' || format === 'csv') {
    const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
    if (sample.includes(0x00)) {
      return `File does not appear to be valid ${format.toUpperCase()} text.`;
    }
  }

  return null;
}

interface DateDetection {
  monthIndex: number | null;
  year: number | null;
  dateLabel: string | null;
}

function normalizeYear(rawYear: number): number | null {
  if (rawYear >= 1990 && rawYear <= 2099) return rawYear;
  if (rawYear >= 0 && rawYear <= 99) return 2000 + rawYear;
  return null;
}

export function detectDateInfo(input: string): DateDetection {
  const trimmed = input.trim();
  if (!trimmed) {
    return { monthIndex: null, year: null, dateLabel: null };
  }

  // 1. ISO YYYY-MM-DD or YYYY/MM/DD or YYYY-MM
  const isoFull = trimmed.match(/\b(20\d{2}|19\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
  if (isoFull) {
    const year = Number(isoFull[1]);
    const monthIndex = Number(isoFull[2]) - 1;
    const day = Number(isoFull[3]);
    return {
      monthIndex,
      year,
      dateLabel: `${MONTH_PATTERNS[monthIndex].full.slice(0, 3)} ${day}, ${year}`,
    };
  }

  const isoYearMonth = trimmed.match(/\b(20\d{2}|19\d{2})[-/](0?[1-9]|1[0-2])\b/);
  if (isoYearMonth) {
    const year = Number(isoYearMonth[1]);
    const monthIndex = Number(isoYearMonth[2]) - 1;
    return {
      monthIndex,
      year,
      dateLabel: `${MONTH_PATTERNS[monthIndex].full.slice(0, 3)} ${year}`,
    };
  }

  // 2. Numeric MM/DD/YYYY or DD/MM/YYYY (disambiguate when > 12)
  const slashDate = trimmed.match(/\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|[12]\d|3[01])[/-]((?:19|20)\d{2}|\d{2})\b/);
  if (slashDate) {
    const a = Number(slashDate[1]);
    const b = Number(slashDate[2]);
    const year = normalizeYear(Number(slashDate[3]));
    let monthNum: number | null = null;
    let dayNum: number | null = null;
    if (a > 12 && b <= 12) {
      dayNum = a;
      monthNum = b;
    } else if (b > 12 && a <= 12) {
      monthNum = a;
      dayNum = b;
    } else if (a <= 12 && b <= 12) {
      monthNum = a;
      dayNum = b;
    }
    if (monthNum !== null && monthNum >= 1 && monthNum <= 12) {
      const monthIndex = monthNum - 1;
      const short = MONTH_PATTERNS[monthIndex].full.slice(0, 3);
      return {
        monthIndex,
        year,
        dateLabel: year ? `${short} ${dayNum}, ${year}` : `${short} ${dayNum}`,
      };
    }
  }

  // 3. Named month (avoid matching lowercase "may" as a modal verb unless capitalized or paired with day/year)
  for (const m of MONTH_PATTERNS) {
    if (m.index === 4) {
      const strictMay = trimmed.match(/\bMay(?:\s+\d{1,2}(?:st|nd|rd|th)?)?(?:,?\s+(?:19|20)\d{2})?\b|\b\d{1,2}\s+May(?:\s+(?:19|20)\d{2})?\b|\bMay\s*[:\-–]/);
      if (!strictMay) continue;
      const yrMatch = trimmed.match(/\b(20\d{2}|19\d{2})\b/);
      const year = yrMatch ? Number(yrMatch[1]) : null;
      return {
        monthIndex: 4,
        year,
        dateLabel: year ? `May ${year}` : 'May',
      };
    }

    if (m.regex.test(trimmed)) {
      const yrMatch = trimmed.match(/\b(20\d{2}|19\d{2})\b/);
      const year = yrMatch ? Number(yrMatch[1]) : null;
      const dayMatch = trimmed.match(new RegExp(`(?:${m.regex.source})\\s+(\\d{1,2})(?:st|nd|rd|th)?`, 'i'));
      const short = m.full.slice(0, 3);
      let dateLabel = short;
      if (dayMatch && year) {
        dateLabel = `${short} ${Number(dayMatch[1])}, ${year}`;
      } else if (dayMatch) {
        dateLabel = `${short} ${Number(dayMatch[1])}`;
      } else if (year) {
        dateLabel = `${short} ${year}`;
      }
      return {
        monthIndex: m.index,
        year,
        dateLabel,
      };
    }
  }

  // 4. Standalone year
  const yearOnly = trimmed.match(/\b(20\d{2})\b/);
  if (yearOnly) {
    return {
      monthIndex: null,
      year: Number(yearOnly[1]),
      dateLabel: null,
    };
  }

  return { monthIndex: null, year: null, dateLabel: null };
}

function isMonthHeadingLine(line: string): DateDetection | null {
  const clean = line.replace(/^[#*\-•>\s]+/, '').replace(/[:\-–\s]+$/, '').trim();
  if (clean.length === 0 || clean.length > 36) return null;

  for (const m of MONTH_PATTERNS) {
    const headingRe = new RegExp(`^(?:${m.regex.source})(?:\\s+(?:20\\d{2}|19\\d{2}))?$`, 'i');
    if (headingRe.test(clean)) {
      if (m.index === 4 && !/^May\b/.test(clean)) continue;
      const yr = clean.match(/\b(20\d{2}|19\d{2})\b/);
      const year = yr ? Number(yr[1]) : null;
      return {
        monthIndex: m.index,
        year,
        dateLabel: year ? `${m.full.slice(0, 3)} ${year}` : m.full.slice(0, 3),
      };
    }
  }

  const ymHeading = clean.match(/^(20\d{2})[-/](0?[1-9]|1[0-2])$/);
  if (ymHeading) {
    const year = Number(ymHeading[1]);
    const monthIndex = Number(ymHeading[2]) - 1;
    return {
      monthIndex,
      year,
      dateLabel: `${MONTH_PATTERNS[monthIndex].full.slice(0, 3)} ${year}`,
    };
  }

  return null;
}

interface ExpenseDetection {
  amount: number | null;
  currencySymbol: string | null;
}

function parseNumericAmount(raw: unknown): { amount: number | null; currencySymbol: string | null } {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { amount: null, currencySymbol: null };
    return { amount: Math.abs(raw), currencySymbol: null };
  }
  if (typeof raw !== 'string') return { amount: null, currencySymbol: null };

  const text = raw.trim();
  if (!text) return { amount: null, currencySymbol: null };

  let currencySymbol: string | null = null;
  if (text.includes('$')) currencySymbol = '$';
  else if (text.includes('€')) currencySymbol = '€';
  else if (text.includes('£')) currencySymbol = '£';
  else if (text.includes('₹')) currencySymbol = '₹';

  const normalized = text.replace(/[$€£₹,\s]/g, '').replace(/^(?:USD|EUR|GBP|INR)/i, '');
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return { amount: null, currencySymbol: null };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num === 0) {
    return { amount: null, currencySymbol: null };
  }
  return { amount: Math.abs(num), currencySymbol };
}

function detectExpenseInProse(line: string): ExpenseDetection {
  if (INCOME_INDICATOR_RE.test(line) && !/\b(?:expense|cost|spent|spend|paid|fee|bill)\b/i.test(line)) {
    return { amount: null, currencySymbol: null };
  }

  // Match currency symbol followed by number e.g. $120.50, €45, £1,200.00, ₹500
  const symbolMatch = line.match(/([$€£₹])\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/);
  if (symbolMatch) {
    const val = Number(symbolMatch[2].replace(/,/g, ''));
    if (Number.isFinite(val) && val > 0 && val < 10_000_000) {
      return { amount: val, currencySymbol: symbolMatch[1] };
    }
  }

  // Match currency code e.g. USD 120.50 or 120.50 USD
  const codeMatch = line.match(/\b(USD|EUR|GBP|INR)\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\b/i);
  if (codeMatch) {
    const val = Number(codeMatch[2].replace(/,/g, ''));
    const code = codeMatch[1].toUpperCase();
    const symbol = code === 'EUR' ? '€' : code === 'GBP' ? '£' : code === 'INR' ? '₹' : '$';
    if (Number.isFinite(val) && val > 0 && val < 10_000_000) {
      return { amount: val, currencySymbol: symbol };
    }
  }

  // Match explicit expense keyword + number e.g. "spent: 45.00", "cost 120", "expense = 85"
  const kwMatch = line.match(/\b(?:expense|cost|spent|spend|paid|fee|bill|budget)\s*[:=\-]?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\b/i);
  if (kwMatch) {
    const val = Number(kwMatch[1].replace(/,/g, ''));
    if (Number.isFinite(val) && val > 0 && val < 10_000_000) {
      return { amount: val, currencySymbol: '$' };
    }
  }

  return { amount: null, currencySymbol: null };
}

function classifyEntry(text: string, category: string | null): {
  isAchievement: boolean;
  isMilestone: boolean;
  isChallenge: boolean;
} {
  const combined = category ? `${category} ${text}` : text;
  const isChallenge = CHALLENGE_RE.test(combined);
  const isAchievement =
    !ACHIEVEMENT_NEGATION_RE.test(combined) &&
    (ACHIEVEMENT_POSITIVE_RE.test(combined) ||
      (category ? /\b(?:achievement|win|completed|done|success)\b/i.test(category) : false));
  const isMilestone =
    MILESTONE_RE.test(combined) ||
    (category ? /\b(?:milestone|event|launch)\b/i.test(category) : false);

  return { isAchievement, isMilestone, isChallenge };
}

function countWords(text: string): number {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  return tokens.length;
}

function parseProseLines(
  rawText: string,
  documentId: string,
  fileName: string
): { entries: ParsedEntry[]; wordCount: number; detectedYears: number[]; previewExcerpt: string } {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  const entries: ParsedEntry[] = [];
  const yearsSet = new Set<number>();

  let contextMonthIndex: number | null = null;
  let contextYear: number | null = null;

  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i].trim();
    if (!rawLine) continue;
    // Skip pure page markers or separator lines
    if (/^(?:page\s+\d+(?:\s+of\s+\d+)?|[-=_*]{3,})$/i.test(rawLine)) continue;

    // Check if this line is a month section heading
    const monthHeading = isMonthHeadingLine(rawLine);
    if (monthHeading) {
      contextMonthIndex = monthHeading.monthIndex;
      if (monthHeading.year) {
        contextYear = monthHeading.year;
        yearsSet.add(monthHeading.year);
      }
      continue;
    }

    // Check if line is a year heading like "2026" or "Year 2026"
    const yearHeading = rawLine.match(/^(?:year\s+)?(20\d{2}|19\d{2})[:\s]*$/i);
    if (yearHeading) {
      contextYear = Number(yearHeading[1]);
      yearsSet.add(contextYear);
      continue;
    }

    // Clean bullet / list prefixes
    const cleanText = rawLine.replace(/^(?:[-*•▪◦]+|\d+[.)])\s+/, '').trim();
    if (cleanText.length < 3) continue;

    // If a single long paragraph has multiple sentences with distinct dates or bullets, keep manageable entries
    const dateInfo = detectDateInfo(cleanText);
    const monthIndex = dateInfo.monthIndex !== null ? dateInfo.monthIndex : contextMonthIndex;
    const year = dateInfo.year !== null ? dateInfo.year : contextYear;
    if (year) yearsSet.add(year);

    const dateLabel =
      dateInfo.dateLabel ??
      (monthIndex !== null
        ? year
          ? `${MONTH_PATTERNS[monthIndex].full.slice(0, 3)} ${year}`
          : MONTH_PATTERNS[monthIndex].full.slice(0, 3)
        : null);

    const expense = detectExpenseInProse(cleanText);
    const flags = classifyEntry(cleanText, null);

    entries.push({
      id: `${documentId}-e-${i + 1}`,
      documentId,
      documentName: fileName,
      text: cleanText,
      monthIndex,
      year,
      dateLabel,
      category: null,
      expenseAmount: expense.amount,
      currencySymbol: expense.currencySymbol,
      isAchievement: flags.isAchievement,
      isMilestone: flags.isMilestone,
      isChallenge: flags.isChallenge,
      lineOrRow: i + 1,
    });
  }

  const wordCount = countWords(normalized);
  const previewExcerpt = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 4)
    .join(' ')
    .slice(0, 260);

  return {
    entries,
    wordCount,
    detectedYears: Array.from(yearsSet).sort((a, b) => a - b),
    previewExcerpt,
  };
}

function parseTabularRows(
  headers: string[],
  rows: Array<Array<unknown>>,
  documentId: string,
  fileName: string
): { entries: ParsedEntry[]; wordCount: number; detectedYears: number[]; previewExcerpt: string } {
  const entries: ParsedEntry[] = [];
  const yearsSet = new Set<number>();
  let totalWords = 0;

  const cleanHeaders = headers.map((h) => String(h ?? '').trim());
  const dateColIdx = cleanHeaders.findIndex((h) => DATE_HEADER_RE.test(h));
  const amountColIdx = cleanHeaders.findIndex((h) => EXPENSE_HEADER_RE.test(h));
  const textColIdx = cleanHeaders.findIndex((h) => TEXT_HEADER_RE.test(h));
  const categoryColIdx = cleanHeaders.findIndex((h) => CATEGORY_HEADER_RE.test(h));

  const previewLines: string[] = [];
  if (cleanHeaders.some(Boolean)) {
    previewLines.push(cleanHeaders.filter(Boolean).join(' | '));
  }

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((cell) => cell === null || cell === undefined || String(cell).trim() === '')) {
      continue;
    }

    const rowStrings = row.map((cell) => {
      if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
        return cell.toISOString().slice(0, 10);
      }
      return String(cell ?? '').trim();
    });

    const rowJoined = rowStrings.filter(Boolean).join(' — ');
    totalWords += countWords(rowJoined);
    if (previewLines.length < 4) {
      previewLines.push(rowStrings.filter(Boolean).join(' | '));
    }

    // Extract date
    let dateInfo: DateDetection = { monthIndex: null, year: null, dateLabel: null };
    if (dateColIdx >= 0 && row[dateColIdx] !== undefined && row[dateColIdx] !== null) {
      const rawDateCell = row[dateColIdx];
      if (rawDateCell instanceof Date && !Number.isNaN(rawDateCell.getTime())) {
        const mIdx = rawDateCell.getUTCMonth();
        const yr = rawDateCell.getUTCFullYear();
        const day = rawDateCell.getUTCDate();
        dateInfo = {
          monthIndex: mIdx,
          year: yr,
          dateLabel: `${MONTH_PATTERNS[mIdx].full.slice(0, 3)} ${day}, ${yr}`,
        };
      } else {
        dateInfo = detectDateInfo(String(rawDateCell));
      }
    }
    if (dateInfo.monthIndex === null) {
      dateInfo = detectDateInfo(rowJoined);
    }
    if (dateInfo.year) yearsSet.add(dateInfo.year);

    // Extract category
    const category =
      categoryColIdx >= 0 && rowStrings[categoryColIdx] ? rowStrings[categoryColIdx] : null;

    // Extract text description
    let entryText = textColIdx >= 0 && rowStrings[textColIdx] ? rowStrings[textColIdx] : '';
    if (!entryText) {
      const descriptiveParts = rowStrings.filter((val, idx) => {
        if (!val) return false;
        if (idx === dateColIdx || idx === amountColIdx) return false;
        return true;
      });
      entryText = descriptiveParts.join(' — ') || rowJoined;
    }

    // Extract expense
    let expenseAmount: number | null = null;
    let currencySymbol: string | null = null;

    const isIncomeRow =
      (category && INCOME_INDICATOR_RE.test(category)) ||
      (amountColIdx >= 0 &&
        typeof row[amountColIdx] === 'string' &&
        row[amountColIdx].trim().startsWith('+') &&
        category !== null &&
        INCOME_INDICATOR_RE.test(category));

    if (!isIncomeRow) {
      if (amountColIdx >= 0 && row[amountColIdx] !== undefined && row[amountColIdx] !== null) {
        const parsed = parseNumericAmount(row[amountColIdx]);
        if (parsed.amount !== null) {
          expenseAmount = parsed.amount;
          currencySymbol = parsed.currencySymbol ?? '$';
        }
      }
      if (expenseAmount === null) {
        const proseExp = detectExpenseInProse(rowJoined);
        expenseAmount = proseExp.amount;
        currencySymbol = proseExp.currencySymbol;
      }
    }

    const flags = classifyEntry(entryText, category);

    entries.push({
      id: `${documentId}-r-${r + 1}`,
      documentId,
      documentName: fileName,
      text: entryText,
      monthIndex: dateInfo.monthIndex,
      year: dateInfo.year,
      dateLabel: dateInfo.dateLabel,
      category,
      expenseAmount,
      currencySymbol,
      isAchievement: flags.isAchievement,
      isMilestone: flags.isMilestone,
      isChallenge: flags.isChallenge,
      lineOrRow: r + 1,
    });
  }

  return {
    entries,
    wordCount: totalWords,
    detectedYears: Array.from(yearsSet).sort((a, b) => a - b),
    previewExcerpt: previewLines.join('\n').slice(0, 260),
  };
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  const data = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data,
    useWorkerFetch: false,
    useSystemFonts: true,
    verbosity: 0,
  });
  const pdfDoc = await loadingTask.promise;
  const pageTexts: string[] = [];

  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    let currentLine = '';
    const lines: string[] = [];

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const textItem = item as { str: string; transform?: number[] };
      const y = Array.isArray(textItem.transform) ? Math.round(textItem.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = textItem.str;
      } else {
        currentLine += (currentLine && textItem.str && !currentLine.endsWith(' ') && !textItem.str.startsWith(' ') ? ' ' : '') + textItem.str;
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pageTexts.push(lines.join('\n'));
  }

  await loadingTask.destroy();
  return pageTexts.join('\n');
}

function unwrapExcelCell(value: ExcelJS.CellValue): unknown {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value;
  if (typeof value === 'object') {
    if ('result' in value && value.result !== undefined) {
      return unwrapExcelCell(value.result as ExcelJS.CellValue);
    }
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join('');
    }
    if ('text' in value && typeof value.text === 'string') {
      return value.text;
    }
    if ('error' in value) {
      return '';
    }
  }
  return value;
}

export async function processUploadedFile(
  fileName: string,
  sizeBytes: number,
  buffer: Buffer
): Promise<UploadedDocumentRecord> {
  const format = detectFormat(fileName);
  if (!format) {
    throw new Error('Unsupported file format. Allowed formats: PDF, TXT, CSV, XLSX, DOCX.');
  }

  const sigError = validateFileBufferSignature(format, buffer);
  if (sigError) {
    throw new Error(sigError);
  }

  const documentId = crypto.randomUUID();
  let parsed: {
    entries: ParsedEntry[];
    wordCount: number;
    detectedYears: number[];
    previewExcerpt: string;
  };

  if (format === 'txt') {
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    if (!text.trim()) {
      throw new Error('The TXT file contains no readable text.');
    }
    parsed = parseProseLines(text, documentId, fileName);
  } else if (format === 'pdf') {
    const text = await extractPdfText(buffer);
    if (!text.trim()) {
      throw new Error('No extractable text found in PDF (scanned image-only PDFs without embedded text cannot be read without OCR).');
    }
    parsed = parseProseLines(text, documentId, fileName);
  } else if (format === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value || '';
    if (!text.trim()) {
      throw new Error('The DOCX document contains no readable text.');
    }
    parsed = parseProseLines(text, documentId, fileName);
  } else if (format === 'csv') {
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    if (!text.trim()) {
      throw new Error('The CSV file is empty.');
    }
    const records = parseCsv(text, {
      relax_column_count: true,
      skip_empty_lines: true,
      trim: true,
    }) as string[][];

    if (!records || records.length === 0) {
      throw new Error('The CSV file contains no rows.');
    }

    const firstRow = records[0];
    const looksLikeHeader = firstRow.some(
      (cell) =>
        DATE_HEADER_RE.test(cell) ||
        EXPENSE_HEADER_RE.test(cell) ||
        TEXT_HEADER_RE.test(cell) ||
        CATEGORY_HEADER_RE.test(cell)
    );

    const headers = looksLikeHeader ? firstRow : [];
    const dataRows = looksLikeHeader ? records.slice(1) : records;
    parsed = parseTabularRows(headers, dataRows, documentId, fileName);
  } else {
    // xlsx
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    if (workbook.worksheets.length === 0) {
      throw new Error('The XLSX workbook contains no worksheets.');
    }

    const allEntries: ParsedEntry[] = [];
    let totalWords = 0;
    const yearsSet = new Set<number>();
    const excerpts: string[] = [];

    for (const sheet of workbook.worksheets) {
      const sheetRows: unknown[][] = [];
      sheet.eachRow({ includeEmpty: false }, (row) => {
        const vals = (row.values as ExcelJS.CellValue[]).slice(1).map(unwrapExcelCell);
        sheetRows.push(vals);
      });
      if (sheetRows.length === 0) continue;

      const firstRow = sheetRows[0].map((v) => String(v ?? '').trim());
      const looksLikeHeader = firstRow.some(
        (cell) =>
          DATE_HEADER_RE.test(cell) ||
          EXPENSE_HEADER_RE.test(cell) ||
          TEXT_HEADER_RE.test(cell) ||
          CATEGORY_HEADER_RE.test(cell)
      );

      const headers = looksLikeHeader ? firstRow : [];
      const dataRows = looksLikeHeader ? sheetRows.slice(1) : sheetRows;
      const sheetParsed = parseTabularRows(
        headers,
        dataRows,
        `${documentId}-${sheet.id}`,
        fileName
      );
      allEntries.push(...sheetParsed.entries);
      totalWords += sheetParsed.wordCount;
      sheetParsed.detectedYears.forEach((y) => yearsSet.add(y));
      if (sheetParsed.previewExcerpt && excerpts.length < 2) {
        excerpts.push(sheetParsed.previewExcerpt);
      }
    }

    if (allEntries.length === 0) {
      throw new Error('No readable rows were found inside the XLSX workbook.');
    }

    parsed = {
      entries: allEntries,
      wordCount: totalWords,
      detectedYears: Array.from(yearsSet).sort((a, b) => a - b),
      previewExcerpt: excerpts.join(' | ').slice(0, 260),
    };
  }

  return {
    id: documentId,
    fileName,
    format,
    sizeBytes,
    uploadedAt: new Date().toISOString(),
    entryCount: parsed.entries.length,
    datedEntryCount: parsed.entries.filter((e) => e.monthIndex !== null).length,
    expenseEntryCount: parsed.entries.filter((e) => e.expenseAmount !== null).length,
    wordCount: parsed.wordCount,
    detectedYears: parsed.detectedYears,
    previewExcerpt: parsed.previewExcerpt,
    entries: parsed.entries,
  };
}
