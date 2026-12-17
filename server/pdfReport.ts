import PDFDocument from 'pdfkit';
import type { UploadedDocumentSummary, YearAnalysisResult } from '../shared/types.ts';

function formatMoney(amount: number, symbol: string): string {
  return `${symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number): void {
  if (doc.y + neededHeight > doc.page.height - 60) {
    doc.addPage();
  }
}

function drawSectionHeading(doc: PDFKit.PDFDocument, title: string): void {
  ensureSpace(doc, 46);
  doc.moveDown(0.7);
  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor('#0F172A')
    .text(title);
  const lineY = doc.y + 3;
  doc
    .moveTo(50, lineY)
    .lineTo(doc.page.width - 50, lineY)
    .lineWidth(0.75)
    .strokeColor('#CBD5E1')
    .stroke();
  doc.moveDown(0.5);
}

function drawBodyParagraph(doc: PDFKit.PDFDocument, text: string): void {
  ensureSpace(doc, 32);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#334155')
    .text(text, { lineGap: 3, align: 'left' });
}

export async function generateAnalysisPdfBuffer(
  documents: UploadedDocumentSummary[],
  analysis: YearAnalysisResult
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margin: 50,
      info: {
        Title: 'Year-in-Review Analyst – Standard Edition Report',
        Author: 'Year-in-Review Analyst – Standard Edition',
        Subject: 'Deterministic Rule-Based Annual Document Analysis',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err: Error) => reject(err));

    const pageWidth = doc.page.width - 100;

    // Header banner
    doc
      .font('Helvetica-Bold')
      .fontSize(18)
      .fillColor('#0F172A')
      .text('Year-in-Review Analyst – Standard Edition');
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#475569')
      .text(
        `Rule-Based Annual Summary Report  ·  Generated ${new Date(analysis.report.generatedAt).toLocaleString('en-US', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })}`
      );

    doc.moveDown(0.5);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#64748B')
      .text(analysis.report.methodologyNote, { lineGap: 2 });

    doc.moveDown(0.8);

    // Key Statistics Strip
    const statBoxY = doc.y;
    const stats = [
      { label: 'Documents', value: String(analysis.documentCount) },
      { label: 'Total Activities', value: String(analysis.totalActivities) },
      { label: 'Active Months', value: `${analysis.activeMonthCount}/12` },
      {
        label: 'Total Expenses',
        value: analysis.expenseOverview.hasExpenseData
          ? formatMoney(analysis.expenseOverview.totalExpense, analysis.expenseOverview.currencySymbol)
          : 'Insufficient data',
      },
    ];

    const colWidth = pageWidth / stats.length;
    doc
      .rect(50, statBoxY, pageWidth, 48)
      .fillAndStroke('#F8FAFC', '#CBD5E1');

    stats.forEach((stat, idx) => {
      const x = 50 + idx * colWidth + 10;
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748B')
        .text(stat.label, x, statBoxY + 9, { width: colWidth - 16 });
      doc
        .font('Helvetica-Bold')
        .fontSize(12)
        .fillColor('#0F172A')
        .text(stat.value, x, statBoxY + 23, { width: colWidth - 16 });
    });

    doc.y = statBoxY + 58;

    // Structured Report Sections
    drawSectionHeading(doc, '1. Yearly Overview');
    drawBodyParagraph(doc, analysis.report.yearlyOverview);

    drawSectionHeading(doc, '2. Achievements & Milestones');
    drawBodyParagraph(doc, analysis.report.achievementsSummary);
    if (analysis.achievements.length > 0) {
      doc.moveDown(0.35);
      for (const item of analysis.achievements.slice(0, 8)) {
        ensureSpace(doc, 20);
        const prefix = item.dateLabel || item.monthName ? `[${item.dateLabel ?? item.monthName}] ` : '';
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor('#1E293B')
          .text(`• ${prefix}${item.text} (${item.documentName})`, { indent: 8, lineGap: 2 });
      }
    }

    drawSectionHeading(doc, '3. Monthly Activity Analysis');
    drawBodyParagraph(doc, analysis.report.monthlyActivityAnalysis);

    // Monthly Table + Inline Bar Visual
    if (analysis.datedActivities > 0) {
      ensureSpace(doc, 220);
      doc.moveDown(0.5);
      const tableTop = doc.y;
      const maxActivities = Math.max(
        1,
        ...analysis.monthlyBreakdown.map((m) => m.activityCount)
      );

      // Header row
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor('#475569')
        .text('Month', 54, tableTop, { width: 85 })
        .text('Activities', 140, tableTop, { width: 65, align: 'right' })
        .text('Distribution', 220, tableTop, { width: 170 })
        .text('Expenses', 400, tableTop, { width: 105, align: 'right' });

      let rowY = tableTop + 15;
      doc
        .moveTo(50, rowY - 3)
        .lineTo(doc.page.width - 50, rowY - 3)
        .lineWidth(0.5)
        .strokeColor('#CBD5E1')
        .stroke();

      for (const m of analysis.monthlyBreakdown) {
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#0F172A')
          .text(m.monthName, 54, rowY, { width: 85 })
          .text(String(m.activityCount), 140, rowY, { width: 65, align: 'right' });

        // Bar
        const barMaxW = 160;
        const barW = Math.round((m.activityCount / maxActivities) * barMaxW);
        doc.rect(220, rowY + 2, barMaxW, 6).fill('#E2E8F0');
        if (barW > 0) {
          doc.rect(220, rowY + 2, barW, 6).fill('#1D4ED8');
        }

        const expText =
          analysis.expenseOverview.hasExpenseData
            ? m.expenseTotal > 0
              ? formatMoney(m.expenseTotal, analysis.expenseOverview.currencySymbol)
              : '—'
            : 'N/A';

        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#334155')
          .text(expText, 400, rowY, { width: 105, align: 'right' });

        rowY += 15;
      }
      doc.y = rowY + 6;
    }

    drawSectionHeading(doc, '4. Productivity Trends');
    drawBodyParagraph(doc, analysis.report.productivityTrends);

    drawSectionHeading(doc, '5. Expense Overview');
    drawBodyParagraph(doc, analysis.report.expenseOverview);
    if (analysis.expenseOverview.hasExpenseData && analysis.expenseOverview.largestExpenses.length > 0) {
      doc.moveDown(0.35);
      for (const exp of analysis.expenseOverview.largestExpenses.slice(0, 5)) {
        ensureSpace(doc, 18);
        const amt = exp.amount !== null ? formatMoney(exp.amount, exp.currencySymbol ?? analysis.expenseOverview.currencySymbol) : '';
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor('#1E293B')
          .text(`• ${amt} — ${exp.text}${exp.dateLabel ? ` (${exp.dateLabel})` : ''}`, {
            indent: 8,
            lineGap: 2,
          });
      }
    }

    drawSectionHeading(doc, '6. Challenges Identified');
    drawBodyParagraph(doc, analysis.report.challengesIdentified);
    if (analysis.challenges.length > 0) {
      doc.moveDown(0.35);
      for (const ch of analysis.challenges.slice(0, 8)) {
        ensureSpace(doc, 18);
        const prefix = ch.dateLabel || ch.monthName ? `[${ch.dateLabel ?? ch.monthName}] ` : '';
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor('#1E293B')
          .text(`• ${prefix}${ch.text} (${ch.documentName})`, { indent: 8, lineGap: 2 });
      }
    }

    drawSectionHeading(doc, '7. Areas for Improvement');
    for (const rec of analysis.report.areasForImprovement) {
      ensureSpace(doc, 24);
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#334155')
        .text(`• ${rec}`, { indent: 8, lineGap: 3 });
      doc.moveDown(0.2);
    }

    // Keywords & Source Documents
    if (analysis.recurringKeywords.length > 0) {
      drawSectionHeading(doc, '8. Recurring Keywords & Source Files');
      const kwList = analysis.recurringKeywords
        .slice(0, 12)
        .map((k) => `${k.term} (${k.count})`)
        .join(', ');
      drawBodyParagraph(doc, `Top recurring keywords: ${kwList}`);
    }

    if (documents.length > 0) {
      ensureSpace(doc, 40);
      doc.moveDown(0.5);
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#0F172A')
        .text('Processed Source Documents:');
      for (const file of documents) {
        ensureSpace(doc, 16);
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#475569')
          .text(
            `• ${file.fileName} (${file.format.toUpperCase()}, ${file.entryCount} entries, ${file.wordCount} words)`,
            { indent: 8 }
          );
      }
    }

    doc.end();
  });
}
